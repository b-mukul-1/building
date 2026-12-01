import { useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { useElevateStore } from '../store/useElevateStore';
import { getHardwareProfile } from '../utils/deviceTier';
import { CameraRig } from './CameraRig';
import { FloorUnitOverlays } from './FloorUnitOverlays';
import { GeoEnvironmentScene } from './GeoEnvironmentScene';
import { LightingRig, MasterPlanScene } from './MasterPlanScene';
import { CanvasContextLossGuard, StudioEnvironment } from './StudioEnvironment';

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

export function ElevateCanvasStage({ onContextLost }: { onContextLost: () => void }) {
  const lightingMode = useElevateStore((s) => s.lightingMode);
  const hw = useMemo(() => getHardwareProfile(), []);

  return (
    <Canvas
      aria-label="Multiscale interactive 3D journey from Gurugram to Conscient Hines Elevate"
      style={{ overflow: 'visible', touchAction: 'pan-y' }}
      frameloop="demand"
      dpr={hw.dpr}
      camera={{ fov: 38, near: 1.5, far: 18000, position: [-1120, 680, 1720] }}
      gl={{
        antialias: hw.antialias,
        powerPreference: hw.isLowSpec ? 'default' : 'high-performance',
      }}
    >
      <CanvasContextLossGuard onContextLost={onContextLost} />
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
  );
}
