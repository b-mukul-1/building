import { Suspense, useMemo } from 'react';
import type { RefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import { useApartmentStore } from '../store/useApartmentStore';
import { getHardwareProfile } from '../utils/deviceTier';
import { ApartmentInteriorScene } from './ApartmentInteriorScene';
import { CanvasContextLossGuard, StudioEnvironment } from './StudioEnvironment';

export function ApartmentCanvasStage({
  pinContainerRef,
  onContextLost,
}: {
  pinContainerRef: RefObject<HTMLDivElement | null>;
  onContextLost: () => void;
}) {
  const lightingPreset = useApartmentStore((s) => s.lightingPreset);
  const hw = useMemo(() => getHardwareProfile(), []);

  return (
    <Canvas
      aria-label="Interactive 3D blueprint-to-reality apartment showcase"
      style={{ overflow: 'visible', touchAction: 'pan-y' }}
      frameloop="demand"
      dpr={hw.dpr}
      shadows={hw.shadows}
      camera={{ fov: 36, near: 0.25, far: 160, position: [-11.5, 11.2, 12.6] }}
      gl={{
        antialias: hw.antialias,
        powerPreference: hw.isLowSpec ? 'default' : 'high-performance',
        localClippingEnabled: true,
      }}
    >
      <CanvasContextLossGuard onContextLost={onContextLost} />
      <Suspense fallback={null}>
        <StudioEnvironment
          mood={lightingPreset === 'evening' ? 'evening' : 'daylight'}
          intensity={lightingPreset === 'evening' ? 0.62 : 0.82}
        />
        <ApartmentInteriorScene pinContainerRef={pinContainerRef} />
      </Suspense>
    </Canvas>
  );
}
