import React, { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { BlueprintSvg3C } from '../components/BlueprintSvg3C';
import blueprintRaw from '../data/apartment-3c-blueprint.json';
import type { ApartmentBlueprintData } from '../data/types';
import { useWalkthroughStore } from '../store/useWalkthroughStore';
import {
  detectWebGLSupport,
  getHardwareProfile,
  useViewportCanvasActive,
} from '../utils/deviceTier';

const BLUEPRINT_DATA = blueprintRaw as unknown as ApartmentBlueprintData;

const LazyWalkthroughCanvasStage = lazy(() =>
  import('./WalkthroughCanvasStage').then((m) => ({ default: m.WalkthroughCanvasStage })),
);

interface WalkthroughCanvasProps {
  minimapFovRef: React.RefObject<SVGGElement | null>;
}

export function WalkthroughCanvas({ minimapFovRef }: WalkthroughCanvasProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const webglOk = React.useMemo(() => detectWebGLSupport(), []);
  const [contextLost, setContextLost] = useState(false);

  const hw = useMemo(() => getHardwareProfile(), []);
  const active = useViewportCanvasActive(shellRef, hw.offscreenRootMargin, false);

  const currentRoomId = useWalkthroughStore((s) => s.currentRoomId);
  const navigateToRoom = useWalkthroughStore((s) => s.navigateToRoom);

  if (!webglOk || contextLost) {
    return (
      <div className="apt3c-fallback-wrap" data-testid="wt-fallback">
        {contextLost && (
          <div className="canvas-lost-banner">
            <span>Walkthrough WebGL paused due to device graphics memory — use plan navigation below.</span>
            <button type="button" onClick={() => setContextLost(false)}>
              Reload 3D View
            </button>
          </div>
        )}
        <BlueprintSvg3C
          data={BLUEPRINT_DATA}
          selectedRoomId={currentRoomId}
          hoveredRoomId={null}
          onSelectRoom={navigateToRoom}
          onHoverRoom={() => {}}
        />
      </div>
    );
  }

  return (
    <div ref={shellRef} className="wt-canvas-shell">
      {active ? (
        <Suspense fallback={<div className="canvas-boot-veil">Loading Walkthrough…</div>}>
          <LazyWalkthroughCanvasStage
            minimapFovRef={minimapFovRef}
            onContextLost={() => setContextLost(true)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
