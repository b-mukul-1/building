import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { useElevateStore } from '../store/useElevateStore';
import { WebGLFallback } from '../components/WebGLFallback';
import { CameraRig } from './CameraRig';
import { FloorUnitOverlays } from './FloorUnitOverlays';
import { GeoEnvironmentScene } from './GeoEnvironmentScene';
import { LightingRig, MasterPlanScene } from './MasterPlanScene';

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
  const webglAvailable = useElevateStore((s) => s.webglAvailable);
  const setWebglAvailable = useElevateStore((s) => s.setWebglAvailable);

  useEffect(() => {
    setWebglAvailable(detectWebGLSupport());
  }, [setWebglAvailable]);

  if (!webglAvailable) {
    return <WebGLFallback />;
  }

  return (
    <Canvas
      aria-label="Multiscale interactive 3D journey from Gurugram to Conscient Hines Elevate"
      dpr={[1, 1.8]}
      camera={{ fov: 38, near: 1.5, far: 18000, position: [-1120, 680, 1720] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <LightingRig />
      <GeoEnvironmentScene />
      <MasterPlanScene />
      <FloorUnitOverlays />
      <CameraRig />
    </Canvas>
  );
}
