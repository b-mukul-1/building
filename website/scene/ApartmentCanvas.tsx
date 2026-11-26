import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import blueprintRaw from '../data/apartment-3c-blueprint.json';
import type { ApartmentBlueprintData } from '../data/types';
import { useApartmentStore } from '../store/useApartmentStore';
import { ApartmentInteriorScene } from './ApartmentInteriorScene';
import { detectWebGLSupport } from './ElevateCanvas';
import { StudioEnvironment } from './StudioEnvironment';
import { BlueprintSvg3C } from '../components/BlueprintSvg3C';

const BLUEPRINT_DATA = blueprintRaw as unknown as ApartmentBlueprintData;

const KEY_PIN_ROOM_IDS = new Set([
  'master_bedroom',
  'living_dining',
  'lounge',
  'kitchen',
  'bedroom_2',
  'bedroom_3',
  'balcony_main',
  'master_closet',
]);

export function ApartmentCanvas() {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const pinContainerRef = useRef<HTMLDivElement | null>(null);
  const webglOk = React.useMemo(() => detectWebGLSupport(), []);
  const [hasMountedOnce, setHasMountedOnce] = useState(false);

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

  const selectedRoomId = useApartmentStore((s) => s.selectedRoomId);
  const hoveredRoomId = useApartmentStore((s) => s.hoveredRoomId);
  const buildProgress = useApartmentStore((s) => s.buildProgress);
  const emptyMode = useApartmentStore((s) => s.emptyMode);
  const lightingPreset = useApartmentStore((s) => s.lightingPreset);
  const setSelectedRoomId = useApartmentStore((s) => s.setSelectedRoomId);
  const setHoveredRoomId = useApartmentStore((s) => s.setHoveredRoomId);

  if (!webglOk) {
    return (
      <div className="apt3c-fallback-wrap" data-testid="apt3c-fallback">
        <BlueprintSvg3C
          data={BLUEPRINT_DATA}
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
      {hasMountedOnce ? (
        <Canvas
          aria-label="Interactive 3D Type 3C blueprint-to-reality apartment showcase"
          frameloop="demand"
          dpr={[1, 1.5]}
          shadows
          camera={{ fov: 36, near: 0.25, far: 160, position: [-11.5, 11.2, 12.6] }}
          gl={{ antialias: true, powerPreference: 'high-performance', localClippingEnabled: true }}
        >
          <Suspense fallback={null}>
            <StudioEnvironment
              mood={lightingPreset === 'evening' ? 'evening' : 'daylight'}
              intensity={lightingPreset === 'evening' ? 0.55 : 0.72}
            />
            <ApartmentInteriorScene pinContainerRef={pinContainerRef} />
          </Suspense>
        </Canvas>
      ) : null}

      {/* Screen-space projected Room Name & Verified Dimension Pins (Zero Drei Html Portals) */}
      <div id="apt-room-pins" ref={pinContainerRef} className="apt-room-pins-layer" aria-hidden="true">
        {BLUEPRINT_DATA.rooms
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
