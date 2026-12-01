import { Suspense, useEffect, useMemo } from 'react';
import type { RefObject } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { useInteriorCustomizerStore } from '../store/useInteriorCustomizerStore';
import { useWalkthroughStore } from '../store/useWalkthroughStore';
import { getHardwareProfile } from '../utils/deviceTier';
import { CanvasContextLossGuard, StudioEnvironment } from './StudioEnvironment';
import { WalkthroughScene } from './WalkthroughScene';

function WalkthroughDemandInvalidator() {
  const { invalidate } = useThree();
  const sig = useWalkthroughStore(
    (s) =>
      `${s.mode}|${s.playing ? 1 : 0}|${s.walkProgress.toFixed(4)}|${s.timeOfDay}|${s.currentRoomId ?? ''}|${s.targetRoomId ?? ''}|${s.navNonce}|${s.balconyTower}|${s.balconyFloor}|${s.balconyWing}|${s.cutawayOverride}`,
  );
  const finishesSig = useInteriorCustomizerStore((s) => JSON.stringify(s.finishes));

  useEffect(() => {
    invalidate();
  }, [sig, finishesSig, invalidate]);

  return null;
}

export function WalkthroughCanvasStage({
  minimapFovRef,
  onContextLost,
}: {
  minimapFovRef: RefObject<SVGGElement | null>;
  onContextLost: () => void;
}) {
  const timeOfDay = useWalkthroughStore((s) => s.timeOfDay);
  const hw = useMemo(() => getHardwareProfile(), []);

  return (
    <Canvas
      aria-label="Photorealistic Type 3C interior walkthrough and floor-specific balcony horizon"
      style={{ overflow: 'visible', touchAction: 'pan-y' }}
      frameloop="demand"
      dpr={hw.dpr}
      shadows={hw.shadows}
      camera={{ fov: 56, near: 0.08, far: 3000, position: [-9.4, 12.2, 10.0] }}
      gl={{
        antialias: hw.antialias,
        powerPreference: hw.isLowSpec ? 'default' : 'high-performance',
      }}
    >
      <CanvasContextLossGuard onContextLost={onContextLost} />
      <WalkthroughDemandInvalidator />
      <Suspense fallback={null}>
        <StudioEnvironment
          mood={timeOfDay}
          intensity={timeOfDay === 'nighttime' ? 0.56 : 0.84}
        />
        <WalkthroughScene minimapFovRef={minimapFovRef} />
      </Suspense>
    </Canvas>
  );
}
