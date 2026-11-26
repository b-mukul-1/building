import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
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

function ElevateDemandInvalidator() {
  const { invalidate } = useThree();
  const sig = useElevateStore(
    (s) =>
      `${s.tower}|${s.floor}|${s.spread.toFixed(4)}|${s.slotIndex ?? ''}|${s.hoveredUnitIndex ?? ''}|${s.cameraMode}|${s.lightingMode}|${s.modelLod}|${s.journeyProgress.toFixed(4)}|${s.activeStage}|${s.resetCounter}|${s.floorExtracted ? 1 : 0}|${s.cityLoaded ? 1 : 0}|${s.sector59Loaded ? 1 : 0}|${s.modelSource}`,
  );

  useEffect(() => {
    invalidate();
  }, [sig, invalidate]);

  return null;
}

export function ElevateCanvas() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const webglAvailable = useElevateStore((s) => s.webglAvailable);
  const setWebglAvailable = useElevateStore((s) => s.setWebglAvailable);

  const lightingMode = useElevateStore((s) => s.lightingMode);

  useEffect(() => {
    setWebglAvailable(detectWebGLSupport());
  }, [setWebglAvailable]);

  if (!webglAvailable) {
    return <WebGLFallback />;
  }

  return (
    <div ref={wrapRef} style={{ width: '100%', height: '100%' }}>
      <Canvas
        aria-label="Multiscale interactive 3D journey from Gurugram to Conscient Hines Elevate"
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ fov: 38, near: 1.5, far: 18000, position: [-1120, 680, 1720] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <ElevateDemandInvalidator />
        <StudioEnvironment
          mood={lightingMode === 'dusk' ? 'dusk' : 'daylight'}
          intensity={lightingMode === 'dusk' ? 0.65 : 0.85}
          applyBackground
        />
        <LightingRig />
        <GeoEnvironmentScene />
        <MasterPlanScene />
        <FloorUnitOverlays />
        <CameraRig />
      </Canvas>
    </div>
  );
}
