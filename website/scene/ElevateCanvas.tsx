import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useElevateStore } from '../store/useElevateStore';
import { WebGLFallback } from '../components/WebGLFallback';
import { CameraRig } from './CameraRig';
import { FloorUnitOverlays } from './FloorUnitOverlays';
import { GeoEnvironmentScene } from './GeoEnvironmentScene';
import { LightingRig, MasterPlanScene } from './MasterPlanScene';
import { StudioEnvironment } from './StudioEnvironment';

export function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get('webgl') === '0') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

export function ElevateCanvas() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const webglAvailable = useElevateStore((s) => s.webglAvailable);
  const setWebglAvailable = useElevateStore((s) => s.setWebglAvailable);

  const lightingMode = useElevateStore((s) => s.lightingMode);

  useEffect(() => {
    setWebglAvailable(detectWebGLSupport());
  }, [setWebglAvailable]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { rootMargin: '120px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  if (!webglAvailable) {
    return <WebGLFallback />;
  }

  return (
    <div ref={wrapRef} style={{ width: '100%', height: '100%' }}>
      <Canvas
        aria-label="Multiscale interactive 3D journey from Gurugram to Conscient Hines Elevate"
        frameloop={inView ? 'always' : 'demand'}
        dpr={[1, 1.6]}
        camera={{ fov: 38, near: 1.5, far: 18000, position: [-1120, 680, 1720] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <StudioEnvironment mood={lightingMode === 'dusk' ? 'dusk' : 'daylight'} intensity={0.78} />
        <LightingRig />
        <GeoEnvironmentScene />
        <MasterPlanScene />
        <FloorUnitOverlays />
        <CameraRig />
      </Canvas>
    </div>
  );
}
