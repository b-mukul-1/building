import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { useElevateStore } from '../store/useElevateStore';
import { WebGLFallback } from '../components/WebGLFallback';
import { CameraRig } from './CameraRig';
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
      aria-label="Demonstration 3D development model calibrated to HRERA A-01"
      dpr={[1, 1.8]}
      camera={{ fov: 38, near: 0.5, far: 1400, position: [175, 155, 210] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <LightingRig />
      <MasterPlanScene />
      <CameraRig />
    </Canvas>
  );
}
