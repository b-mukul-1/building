import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import type * as THREE from 'three';

export type HardwareTier = 'low' | 'medium' | 'high';

export interface HardwareProfile {
  tier: HardwareTier;
  isLowSpec: boolean;
  isMobileViewport: boolean;
  hasTouch: boolean;
  dpr: number | [number, number];
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  skipEquirectPmrem: boolean;
  skipNormalRoughnessMaps: boolean;
  allowDetailedLod: boolean;
  allowHorizonInWalkthrough: boolean;
  offscreenRootMargin: string;
}

let cachedProfile: HardwareProfile | null = null;
let cachedWebGLSupport: boolean | null = null;

/**
 * Pure WebGL capability check decoupled from @react-three/fiber so wrapper components
 * avoid eagerly pulling Three/R3F chunks before the 3D viewport is actually needed.
 */
export function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get('webgl') === '0') return false;
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  try {
    const canvas = document.createElement('canvas');
    const gl = window.WebGLRenderingContext
      ? canvas.getContext('webgl2') || canvas.getContext('webgl')
      : null;
    cachedWebGLSupport = Boolean(gl);
    if (gl && 'getExtension' in gl) {
      const loseExt = (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context');
      loseExt?.loseContext();
    }
    return cachedWebGLSupport;
  } catch {
    cachedWebGLSupport = false;
    return false;
  }
}

function probeGpuRendererString(): string {
  if (typeof document === 'undefined') return '';
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return '';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    return renderer;
  } catch {
    return '';
  }
}

/**
 * Classifies client hardware into `low`, `medium`, or `high` rendering budgets so older
 * integrated-GPU laptops (4 GB RAM / low cores) and phones never crash WebGL contexts.
 */
export function getHardwareProfile(): HardwareProfile {
  if (cachedProfile) return cachedProfile;

  if (typeof window === 'undefined') {
    cachedProfile = {
      tier: 'high',
      isLowSpec: false,
      isMobileViewport: false,
      hasTouch: false,
      dpr: [1, 1.5],
      antialias: true,
      shadows: true,
      shadowMapSize: 512,
      skipEquirectPmrem: false,
      skipNormalRoughnessMaps: false,
      allowDetailedLod: true,
      allowHorizonInWalkthrough: true,
      offscreenRootMargin: '260px 0px',
    };
    return cachedProfile;
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };

  const memoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 8;
  const saveData = Boolean(nav.connection?.saveData);
  const netType = nav.connection?.effectiveType ?? '4g';
  const slowNet = netType === 'slow-2g' || netType === '2g' || netType === '3g';
  const hasTouch =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isMobileViewport = window.innerWidth <= 820;

  const rendererStr = probeGpuRendererString();
  const isSoftware = /swiftshader|llvmpipe|software|mesa offscreen/i.test(rendererStr);
  const isOlderLowGpu =
    /mali-4|mali-t|mali-g5|adreno \(tm\) [345]|powervr|intel\(r\) hd graphics [2345]|intel\(r\) uhd graphics 600|hd graphics/i.test(
      rendererStr,
    );

  // Exclude headless SwiftShader CI from 'low' so desktop QA captures full-fidelity materials
  // while keeping dedicated SwiftShader DPR/frame pacing in themeMaterialEngine.isSoftwareWebGL.
  let tier: HardwareTier = 'high';
  if (!isSoftware && (memoryGb <= 4 || cores <= 4 || saveData || slowNet || isOlderLowGpu)) {
    tier = 'low';
  } else if (isMobileViewport || hasTouch || memoryGb <= 6) {
    tier = 'medium';
  }

  const isLowSpec = tier === 'low';
  cachedProfile = {
    tier,
    isLowSpec,
    isMobileViewport,
    hasTouch,
    dpr: tier === 'low' ? 1 : tier === 'medium' ? [1, 1.25] : [1, 1.5],
    antialias: tier !== 'low',
    shadows: tier !== 'low',
    shadowMapSize: tier === 'high' ? 512 : 256,
    skipEquirectPmrem: tier === 'low',
    skipNormalRoughnessMaps: tier === 'low',
    allowDetailedLod: tier === 'high',
    allowHorizonInWalkthrough: tier !== 'low',
    offscreenRootMargin: tier === 'low' ? '24px 0px' : tier === 'medium' ? '60px 0px' : '80px 0px',
  };
  return cachedProfile;
}

/**
 * Bidirectional viewport activity hook that unmounts off-screen WebGL canvases so old laptops
 * and mobile Safari/Chrome never exceed active WebGL context limits or GPU VRAM budgets.
 */
export function useViewportCanvasActive(
  ref: RefObject<Element | null>,
  rootMargin: string,
  initialActive = false,
): boolean {
  const [active, setActive] = useState(initialActive);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setActive(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setActive(entry.isIntersecting);
      },
      { rootMargin, threshold: 0 },
    );

    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, rootMargin]);

  return active;
}

/**
 * Attaches graceful WebGL context-loss & restoration listeners so constrained GPUs fall back
 * cleanly to schematic/SVG inspection instead of displaying a black canvas.
 */
export function attachWebGLContextLossHandler(
  gl: THREE.WebGLRenderer,
  onLost: () => void,
  onRestored?: () => void,
): () => void {
  const canvas = gl.domElement;
  const handleLost = (ev: Event) => {
    ev.preventDefault();
    onLost();
  };
  const handleRestored = () => {
    onRestored?.();
  };
  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);
  return () => {
    canvas.removeEventListener('webglcontextlost', handleLost);
    canvas.removeEventListener('webglcontextrestored', handleRestored);
  };
}

/**
 * Forwards unmodified vertical wheel gestures anywhere over a WebGL canvas directly
 * to full-screen document scrolling (`window.scrollBy`), while reserving `Ctrl/⌘ + wheel`
 * (and trackpad pinch-zoom, which browsers emit with `ctrlKey: true`) for 3D Orbit zoom.
 */
export function attachFullScreenCanvasWheelScroll(dom: HTMLElement): () => void {
  const onWheel = (ev: WheelEvent) => {
    if (ev.ctrlKey || ev.metaKey || ev.defaultPrevented) return;
    const scale =
      ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? Math.max(400, window.innerHeight * 0.85) : 1;
    const dy = ev.deltaY * scale;
    if (Math.abs(dy) < 0.5) return;
    if (Math.abs(ev.deltaY) < Math.abs(ev.deltaX) * 0.5) return;

    ev.preventDefault();
    window.scrollBy({ top: dy, left: 0, behavior: 'auto' });
  };

  dom.addEventListener('wheel', onWheel, { capture: true, passive: false });
  return () => {
    dom.removeEventListener('wheel', onWheel, { capture: true });
  };
}
