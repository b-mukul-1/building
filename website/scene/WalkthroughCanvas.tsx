import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import blueprintRaw from '../data/apartment-3c-blueprint.json';
import type { ApartmentBlueprintData } from '../data/types';
import { BlueprintSvg3C } from '../components/BlueprintSvg3C';
import { useWalkthroughStore } from '../store/useWalkthroughStore';
import { useInteriorCustomizerStore } from '../store/useInteriorCustomizerStore';
import { detectWebGLSupport } from './ElevateCanvas';
import { StudioEnvironment } from './StudioEnvironment';
import { WalkthroughScene } from './WalkthroughScene';

const BLUEPRINT_DATA = blueprintRaw as unknown as ApartmentBlueprintData;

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

interface WalkthroughCanvasProps {
  minimapFovRef: React.RefObject<SVGGElement | null>;
}

export function WalkthroughCanvas({ minimapFovRef }: WalkthroughCanvasProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const webglOk = React.useMemo(() => detectWebGLSupport(), []);
  const [hasMountedOnce, setHasMountedOnce] = useState(false);

  const currentRoomId = useWalkthroughStore((s) => s.currentRoomId);
  const timeOfDay = useWalkthroughStore((s) => s.timeOfDay);
  const navigateToRoom = useWalkthroughStore((s) => s.navigateToRoom);

  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasMountedOnce(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setHasMountedOnce(true);
          obs.disconnect();
        }
      },
      { rootMargin: '40px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  if (!webglOk) {
    return (
      <div className="apt3c-fallback-wrap" data-testid="wt-fallback">
        <BlueprintSvg3C
          data={BLUEPRINT_DATA}
          selectedRoomId={currentRoomId}
          hoveredRoomId={null}
          onSelectRoom={navigateToRoom}
          onHoverRoom={() => {}}
          minimapFovRef={minimapFovRef}
        />
      </div>
    );
  }

  return (
    <div ref={shellRef} className="wt-canvas-shell">
      {hasMountedOnce ? (
        <Canvas
          aria-label="Photorealistic Type 3C interior walkthrough and floor-specific balcony horizon"
          frameloop="demand"
          dpr={[1, 1.5]}
          shadows
          camera={{ fov: 56, near: 0.08, far: 3000, position: [-9.4, 12.2, 10.0] }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <WalkthroughDemandInvalidator />
          <Suspense fallback={null}>
            <StudioEnvironment mood={timeOfDay} intensity={timeOfDay === 'nighttime' ? 0.45 : 0.72} />
            <WalkthroughScene minimapFovRef={minimapFovRef} />
          </Suspense>
        </Canvas>
      ) : null}
    </div>
  );
}
