import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import * as THREE from 'three';
import {
  computeFloorLateralExtraction,
  computeFloorVerticalPosition,
  getFloorUnitSlots,
} from '../data/towerSlots';
import { getTowerRecord, useElevateStore } from '../store/useElevateStore';

export function FloorUnitOverlays() {
  const groupRef = useRef<THREE.Group | null>(null);
  const pointerDownPos = useRef<[number, number] | null>(null);
  const { camera, size } = useThree();

  const tower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const spread = useElevateStore((s) => s.spread);
  const slotIndex = useElevateStore((s) => s.slotIndex);
  const hoveredUnitIndex = useElevateStore((s) => s.hoveredUnitIndex);
  const setSlotIndex = useElevateStore((s) => s.setSlotIndex);
  const setHoveredUnitIndex = useElevateStore((s) => s.setHoveredUnitIndex);

  const slots = useMemo(() => getFloorUnitSlots(tower, floor), [tower, floor]);
  const revealFactor = floor > 0 ? Math.max(0, Math.min(1, (spread - 0.35) / 0.45)) : 0;
  const isVisible = revealFactor > 0.04 && slots.length > 0;

  const towerRecord = getTowerRecord(tower);
  const scratchWorld = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const grp = groupRef.current;
    const state = useElevateStore.getState();

    const targetY = computeFloorVerticalPosition(
      state.floor,
      state.floor,
      true,
      state.spread,
    );
    const [extX, extZ] = computeFloorLateralExtraction(
      state.tower,
      state.floor,
      state.floor,
      true,
      state.spread,
    );

    const worldX = towerRecord.schematicPosition[0] + extX;
    const worldZ = towerRecord.schematicPosition[1] + extZ;

    if (grp) {
      if (state.reducedMotion) {
        grp.position.set(worldX, targetY, worldZ);
      } else {
        grp.position.x = THREE.MathUtils.damp(grp.position.x, worldX, 9, dt);
        grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 9, dt);
        grp.position.z = THREE.MathUtils.damp(grp.position.z, worldZ, 9, dt);
      }
    }

    // Update zero-portal DOM floating unit pins on extracted floor plate
    const pinLayer = document.getElementById('unit-pin-layer');
    if (!pinLayer) return;

    const showPins = state.floor > 0 && state.spread >= 0.55 && state.journeyProgress >= 0.93;
    for (const slot of slots) {
      const el = pinLayer.querySelector<HTMLElement>(`[data-unit-slot="${slot.slotIndex}"]`);
      if (!el) continue;

      if (!showPins) {
        el.style.opacity = '0';
        continue;
      }

      const tx = grp ? grp.position.x : worldX;
      const ty = grp ? grp.position.y : targetY;
      const tz = grp ? grp.position.z : worldZ;
      scratchWorld
        .set(tx + slot.localOffset[0], ty + slot.localOffset[1] + 2.2, tz + slot.localOffset[2])
        .project(camera);

      const xPx = (scratchWorld.x * 0.5 + 0.5) * size.width;
      const yPx = (-scratchWorld.y * 0.5 + 0.5) * size.height;
      const offscreen =
        scratchWorld.z > 1 ||
        xPx < 36 ||
        xPx > size.width - 36 ||
        yPx < 36 ||
        yPx > size.height - 52;

      if (offscreen) {
        el.style.opacity = '0';
      } else {
        el.style.opacity = '1';
        el.style.transform = `translate3d(${Math.round(xPx)}px, ${Math.round(yPx)}px, 0) translate(-50%, -100%)`;
      }
    }
  });

  if (!isVisible) return null;

  return (
    <group ref={groupRef} name="FloorUnitOverlaysGroup">
      {slots.map((slot) => {
        const isSelected = slotIndex === slot.slotIndex;
        const isHovered = hoveredUnitIndex === slot.slotIndex;
        const verifiedColor =
          slot.provenanceLevel === 'brochure_indicative' ? '#a6966b' : '#4f9c88';
        const fill = isSelected ? '#cbb68e' : isHovered ? '#dfd0ad' : verifiedColor;
        const yPop = isSelected ? 0.55 : isHovered ? 0.25 : 0;

        return (
          <mesh
            key={`${tower}-${floor}-${slot.slotIndex}`}
            position={[slot.localOffset[0], slot.localOffset[1] + yPop, slot.localOffset[2]]}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
              setHoveredUnitIndex(slot.slotIndex);
            }}
            onPointerOut={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              document.body.style.cursor = '';
              setHoveredUnitIndex(null);
            }}
            onPointerDown={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              pointerDownPos.current = [e.clientX, e.clientY];
            }}
            onPointerUp={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              if (!pointerDownPos.current) return;
              const dist = Math.hypot(
                e.clientX - pointerDownPos.current[0],
                e.clientY - pointerDownPos.current[1],
              );
              pointerDownPos.current = null;
              if (dist <= 7) {
                setSlotIndex(slot.slotIndex);
              }
            }}
          >
            <boxGeometry args={[slot.wingSize[0], 0.95, slot.wingSize[1]]} />
            <meshStandardMaterial
              color={fill}
              emissive={isSelected ? '#80642c' : isHovered ? '#473c22' : '#1b352e'}
              emissiveIntensity={isSelected ? 0.55 : isHovered ? 0.42 : 0.28}
              roughness={0.38}
              metalness={0.22}
              transparent
              opacity={(isSelected ? 0.88 : isHovered ? 0.78 : 0.58) * revealFactor}
            />
            <Edges color={isSelected ? '#ffffff' : '#e8e5d9'} threshold={15} />
          </mesh>
        );
      })}
    </group>
  );
}
