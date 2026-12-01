import React, { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { BlueprintSvg3C } from '../components/BlueprintSvg3C';
import { getBlueprintForLayout } from '../data/apartmentLayoutsBlueprint';
import { useApartmentStore } from '../store/useApartmentStore';
import {
  detectWebGLSupport,
  getHardwareProfile,
  useViewportCanvasActive,
} from '../utils/deviceTier';

const LazyApartmentCanvasStage = lazy(() =>
  import('./ApartmentCanvasStage').then((m) => ({ default: m.ApartmentCanvasStage })),
);

const KEY_PIN_ROOM_IDS = new Set([
  'master_bedroom',
  'living_dining',
  'dining_room',
  'lounge',
  'kitchen',
  'bedroom_2',
  'bedroom_3',
  'bedroom_4',
  'balcony_main',
  'master_closet',
  'servant_room',
]);

export function ApartmentCanvas() {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const pinContainerRef = useRef<HTMLDivElement | null>(null);
  const webglOk = React.useMemo(() => detectWebGLSupport(), []);
  const [contextLost, setContextLost] = useState(false);

  const hw = useMemo(() => getHardwareProfile(), []);
  const active = useViewportCanvasActive(shellRef, hw.offscreenRootMargin, false);

  const activeLayoutId = useApartmentStore((s) => s.activeLayoutId);
  const blueprintData = useMemo(() => getBlueprintForLayout(activeLayoutId), [activeLayoutId]);
  const selectedRoomId = useApartmentStore((s) => s.selectedRoomId);
  const hoveredRoomId = useApartmentStore((s) => s.hoveredRoomId);
  const buildProgress = useApartmentStore((s) => s.buildProgress);
  const emptyMode = useApartmentStore((s) => s.emptyMode);
  const setSelectedRoomId = useApartmentStore((s) => s.setSelectedRoomId);
  const setHoveredRoomId = useApartmentStore((s) => s.setHoveredRoomId);

  if (!webglOk || contextLost) {
    return (
      <div className="apt3c-fallback-wrap" data-testid="apt3c-fallback">
        {contextLost && (
          <div className="canvas-lost-banner">
            <span>3D memory reduced on this device — interactive CAD blueprint remains active.</span>
            <button type="button" onClick={() => setContextLost(false)}>
              Reload 3D View
            </button>
          </div>
        )}
        <BlueprintSvg3C
          data={blueprintData}
          selectedRoomId={selectedRoomId}
          hoveredRoomId={hoveredRoomId}
          onSelectRoom={(id) => setSelectedRoomId(selectedRoomId === id ? null : id, false)}
          onHoverRoom={setHoveredRoomId}
          lineDrawProgress={Math.min(1, Math.max(0.25, buildProgress * 4))}
          labelsOpacity={1}
          emptyMode={emptyMode}
        />
      </div>
    );
  }

  return (
    <div ref={shellRef} className="apt3c-canvas-shell">
      {active ? (
        <Suspense fallback={<div className="canvas-boot-veil">Loading Residence 3D Studio…</div>}>
          <LazyApartmentCanvasStage
            pinContainerRef={pinContainerRef}
            onContextLost={() => setContextLost(true)}
          />
        </Suspense>
      ) : null}

      {/* Screen-space projected Room Name & Verified Dimension Pins (Zero Drei Html Portals) */}
      <div id="apt-room-pins" ref={pinContainerRef} className="apt-room-pins-layer" aria-hidden="true">
        {blueprintData.rooms
          .filter((r) => KEY_PIN_ROOM_IDS.has(r.id) || r.id === selectedRoomId)
          .map((rm) => {
            const isSel = selectedRoomId === rm.id;
            return (
              <button
                key={rm.id}
                type="button"
                data-room-pin={rm.id}
                data-x={rm.centerXZ[0]}
                data-z={rm.centerXZ[1]}
                data-selected={isSel ? '1' : '0'}
                className={isSel ? 'apt-room-pin is-selected' : 'apt-room-pin'}
                onClick={() => setSelectedRoomId(isSel ? null : rm.id, true)}
              >
                <span className="apt-pin-name">{rm.name}</span>
                <span className="apt-pin-dim">{rm.imperial}</span>
              </button>
            );
          })}
      </div>
    </div>
  );
}
