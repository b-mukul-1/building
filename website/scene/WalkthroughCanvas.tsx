import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import blueprintRaw from '../data/apartment-3c-blueprint.json';
import type { ApartmentBlueprintData } from '../data/types';
import { BlueprintSvg3C } from '../components/BlueprintSvg3C';
import { useWalkthroughStore } from '../store/useWalkthroughStore';
import { detectWebGLSupport } from './ElevateCanvas';
import { StudioEnvironment } from './StudioEnvironment';
import { WalkthroughScene } from './WalkthroughScene';

const BLUEPRINT_DATA = blueprintRaw as unknown as ApartmentBlueprintData;

interface WalkthroughCanvasProps {
  minimapFovRef: React.RefObject<SVGGElement | null>;
}

export function WalkthroughCanvas({ minimapFovRef }: WalkthroughCanvasProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const webglOk = React.useMemo(() => detectWebGLSupport(), []);
  const [nearViewport, setNearViewport] = useState(false);

  const currentRoomId = useWalkthroughStore((s) => s.currentRoomId);
  const timeOfDay = useWalkthroughStore((s) => s.timeOfDay);
  const navigateToRoom = useWalkthroughStore((s) => s.navigateToRoom);

  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setNearViewport(entries[0].isIntersecting);
      },
      { rootMargin: '120px 0px' },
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
      <Canvas
        aria-label="Photorealistic Type 3C interior walkthrough and floor-specific balcony horizon"
        frameloop={nearViewport ? 'always' : 'demand'}
        dpr={[1, 1.5]}
        shadows
        camera={{ fov: 56, near: 0.08, far: 3000, position: [-9.4, 12.2, 10.0] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Suspense fallback={null}>
          <StudioEnvironment mood={timeOfDay} intensity={timeOfDay === 'nighttime' ? 0.45 : 0.72} />
          <WalkthroughScene minimapFovRef={minimapFovRef} />
        </Suspense>
      </Canvas>
    </div>
  );
}
