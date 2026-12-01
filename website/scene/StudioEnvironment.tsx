import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { attachWebGLContextLossHandler, getHardwareProfile } from '../utils/deviceTier';

type EnvMood =
  | 'daylight'
  | 'dusk'
  | 'evening'
  | 'nighttime'
  | 'morning'
  | 'afternoon'
  | 'sunset';

const ENV_TEXTURE_BY_MOOD: Record<EnvMood, string> = {
  daylight: '/assets/textures/env/daylight.webp',
  morning: '/assets/textures/env/daylight.webp',
  afternoon: '/assets/textures/env/daylight.webp',
  sunset: '/assets/textures/env/sunset.webp',
  evening: '/assets/textures/env/sunset.webp',
  dusk: '/assets/textures/env/twilight.webp',
  nighttime: '/assets/textures/env/twilight.webp',
};

const equirectTextureCache = new Map<string, THREE.Texture>();
const pmremCacheByRenderer = new WeakMap<THREE.WebGLRenderer, Map<string, THREE.WebGLRenderTarget>>();

function getRendererPmremMap(gl: THREE.WebGLRenderer): Map<string, THREE.WebGLRenderTarget> {
  let map = pmremCacheByRenderer.get(gl);
  if (!map) {
    map = new Map<string, THREE.WebGLRenderTarget>();
    pmremCacheByRenderer.set(gl, map);
  }
  return map;
}

function loadEquirectSkyTexture(
  url: string,
  onReady: (tex: THREE.Texture) => void,
): () => void {
  const cached = equirectTextureCache.get(url);
  if (cached) {
    onReady(cached);
    return () => {};
  }

  let cancelled = false;
  const loader = new THREE.TextureLoader();
  loader.load(
    url,
    (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      equirectTextureCache.set(url, tex);
      if (!cancelled) {
        onReady(tex);
      }
    },
    undefined,
    () => {
      // Keep procedural studio IBL cleanly when offline or headless without asset
    },
  );
  return () => {
    cancelled = true;
  };
}

/**
 * Dual-stage Image-Based Lighting (IBL) & Poly Haven Equirectangular Sky Environment rig.
 * Mounts an instant zero-network PMREM studio box for immediate frame-0 reflections,
 * then seamlessly upgrades `scene.environment` (and optionally `scene.background`) with
 * local Poly Haven CC0 sky panoramas on GPU without external CDN calls.
 */
export function StudioEnvironment({
  mood = 'daylight',
  intensity = 0.78,
  applyBackground = false,
}: {
  mood?: EnvMood;
  intensity?: number;
  applyBackground?: boolean;
}) {
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure =
      mood === 'nighttime'
        ? 0.86
        : mood === 'dusk'
          ? 0.96
          : mood === 'sunset' || mood === 'evening'
            ? 1.04
            : 1.06;
  }, [gl, mood]);

  useEffect(() => {
    const url = ENV_TEXTURE_BY_MOOD[mood];
    const pmremMap = getRendererPmremMap(gl);
    const cachedEnvRT = pmremMap.get(url);
    const cachedSky = equirectTextureCache.get(url);
    const prevEnv = scene.environment;
    const prevBg = scene.background;

    const applyBgTexture = (skyTex: THREE.Texture) => {
      if (!applyBackground) return;
      scene.background = skyTex;
      if ('backgroundIntensity' in scene) {
        (scene as THREE.Scene & { backgroundIntensity: number }).backgroundIntensity =
          mood === 'nighttime' ? 0.35 : mood === 'dusk' ? 0.65 : 0.94;
      }
    };

    if (cachedEnvRT && cachedSky) {
      scene.environment = cachedEnvRT.texture;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = intensity;
      }
      applyBgTexture(cachedSky);
      invalidate();
      return () => {
        if (scene.environment === cachedEnvRT.texture) {
          scene.environment = prevEnv;
        }
        if (applyBackground) {
          scene.background = prevBg;
        }
      };
    }

    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const isDark = mood === 'nighttime' || mood === 'dusk';
    const isWarm = mood === 'sunset' || mood === 'evening';

    envScene.background = new THREE.Color(
      isDark ? '#101828' : isWarm ? '#402d24' : '#96acc2',
    );

    const topMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#2a3a58' : isWarm ? '#f5cfa0' : '#f4f8fc',
      side: THREE.DoubleSide,
    });
    const topPanel = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), topMat);
    topPanel.position.set(0, 8, 0);
    topPanel.rotation.x = Math.PI * 0.5;
    envScene.add(topPanel);

    const sideMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#544637' : isWarm ? '#ffae6e' : '#fff0d8',
      side: THREE.DoubleSide,
    });
    const sidePanel = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), sideMat);
    sidePanel.position.set(8, 2.5, -8);
    sidePanel.lookAt(0, 0, 0);
    envScene.add(sidePanel);

    const coolMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#1a273d' : '#bed4e8',
      side: THREE.DoubleSide,
    });
    const coolPanel = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), coolMat);
    coolPanel.position.set(-9, 3.0, 9);
    coolPanel.lookAt(0, 0, 0);
    envScene.add(coolPanel);

    const groundMat = new THREE.MeshBasicMaterial({
      color: isDark ? '#141210' : '#4a4339',
      side: THREE.DoubleSide,
    });
    const groundPanel = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), groundMat);
    groundPanel.position.set(0, -6, 0);
    groundPanel.rotation.x = -Math.PI * 0.5;
    envScene.add(groundPanel);

    let fallbackRT: THREE.WebGLRenderTarget | null = pmrem.fromScene(envScene, 0.045);
    let activeTex = fallbackRT.texture;
    scene.environment = activeTex;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = intensity;
    }
    if (applyBackground) {
      scene.background = new THREE.Color(isDark ? '#141a28' : isWarm ? '#6e584a' : '#c6d4e0');
    }

    const cancelSkyLoad =
      getHardwareProfile().skipEquirectPmrem && !applyBackground
        ? () => {}
        : loadEquirectSkyTexture(url, (skyTex) => {
            let targetRT = pmremMap.get(url);
            if (!targetRT) {
              targetRT = pmrem.fromEquirectangular(skyTex);
              pmremMap.set(url, targetRT);
            }
            activeTex = targetRT.texture;
            scene.environment = activeTex;
            applyBgTexture(skyTex);
            if (fallbackRT) {
              fallbackRT.dispose();
              fallbackRT = null;
            }
            invalidate();
          });

    return () => {
      cancelSkyLoad();
      if (scene.environment === activeTex) {
        scene.environment = prevEnv;
      }
      if (applyBackground) {
        scene.background = prevBg;
      }
      topPanel.geometry.dispose();
      topMat.dispose();
      sidePanel.geometry.dispose();
      sideMat.dispose();
      coolPanel.geometry.dispose();
      coolMat.dispose();
      groundPanel.geometry.dispose();
      groundMat.dispose();
      if (fallbackRT) fallbackRT.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, invalidate, mood, intensity, applyBackground]);

  return null;
}

/**
 * Lives INSIDE R3F's `<Canvas>` tree so React unmounts and detaches the `webglcontextlost`
 * listener BEFORE R3F tears down the WebGLRenderer and calls `gl.forceContextLoss()`.
 */
export function CanvasContextLossGuard({ onContextLost }: { onContextLost: () => void }) {
  const { gl } = useThree();

  useEffect(() => {
    return attachWebGLContextLossHandler(gl, onContextLost);
  }, [gl, onContextLost]);

  return null;
}
