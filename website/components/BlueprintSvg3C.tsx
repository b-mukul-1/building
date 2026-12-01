import React, { useMemo } from 'react';
import type {
  ApartmentBlueprintData,
  BlueprintFurnitureItem,
  BlueprintRoom,
  BlueprintWall,
} from '../data/types';

interface BlueprintSvg3CProps {
  data: ApartmentBlueprintData;
  selectedRoomId: string | null;
  hoveredRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  onHoverRoom: (roomId: string | null) => void;
  lineDrawProgress?: number; // 0..1 progressive CAD draw (Stage 2)
  labelsOpacity?: number; // 0..1 room labels & dimensions (Stage 3)
  showFurnitureGhost?: boolean;
  emptyMode?: boolean;
  compact?: boolean;
  minimapFovRef?: React.RefObject<SVGGElement | null>;
}

const ROOM_CATEGORY_FILL: Record<BlueprintRoom['category'], string> = {
  living: 'rgba(216, 189, 138, 0.08)',
  bedroom: 'rgba(180, 152, 110, 0.09)',
  bath: 'rgba(130, 168, 178, 0.11)',
  service: 'rgba(164, 170, 160, 0.09)',
  circulation: 'rgba(232, 224, 210, 0.05)',
  balcony: 'rgba(132, 176, 146, 0.11)',
};

function wallSegmentsAroundOpenings(wall: BlueprintWall): Array<{
  p1: [number, number];
  p2: [number, number];
  len: number;
}> {
  const [x1, z1] = wall.p1;
  const [x2, z2] = wall.p2;
  const wlen = Math.hypot(x2 - x1, z2 - z1);
  if (wlen < 0.02) return [];
  const ux = (x2 - x1) / wlen;
  const uz = (z2 - z1) / wlen;

  if (wall.kind === 'parapet' || !wall.openings.length) {
    return [{ p1: wall.p1, p2: wall.p2, len: wlen }];
  }

  const segs: Array<{ p1: [number, number]; p2: [number, number]; len: number }> = [];
  const sorted = [...wall.openings].sort((a, b) => a.u0 - b.u0);
  let cursor = 0;

  for (const op of sorted) {
    const u0 = Math.max(cursor, op.u0);
    const u1 = Math.min(wlen, op.u1);
    // Keep thin sill indicator only if tall sill (> 0.6m), otherwise open masonry cut
    if (u0 > cursor + 0.02) {
      segs.push({
        p1: [x1 + ux * cursor, z1 + uz * cursor],
        p2: [x1 + ux * u0, z1 + uz * u0],
        len: u0 - cursor,
      });
    }
    cursor = u1;
  }

  if (wlen > cursor + 0.02) {
    segs.push({
      p1: [x1 + ux * cursor, z1 + uz * cursor],
      p2: [x2, z2],
      len: wlen - cursor,
    });
  }
  return segs;
}

function renderDoorOrWindowSymbol(wall: BlueprintWall) {
  const [x1, z1] = wall.p1;
  const [x2, z2] = wall.p2;
  const wlen = Math.hypot(x2 - x1, z2 - z1);
  if (wlen < 0.02) return null;
  const ux = (x2 - x1) / wlen;
  const uz = (z2 - z1) / wlen;
  // Normal orthogonal into apartment/offset for door swing arc
  const nx = -uz;
  const nz = ux;

  return wall.openings.map((op) => {
    const u0 = Math.max(0, op.u0);
    const u1 = Math.min(wlen, op.u1);
    const len = Math.max(0.1, u1 - u0);
    const ax = x1 + ux * u0;
    const az = z1 + uz * u0;
    const bx = x1 + ux * u1;
    const bz = z1 + uz * u1;

    if (op.type === 'door') {
      const leafX = ax + nx * len * 0.86;
      const leafZ = az + nz * len * 0.86;
      const arcPath = `M ${ax.toFixed(3)} ${az.toFixed(3)} L ${leafX.toFixed(3)} ${leafZ.toFixed(3)} A ${len.toFixed(3)} ${len.toFixed(3)} 0 0 1 ${bx.toFixed(3)} ${bz.toFixed(3)}`;
      return (
        <path
          key={op.id}
          d={arcPath}
          fill="none"
          stroke="rgba(216, 189, 138, 0.72)"
          strokeWidth={0.045}
          strokeDasharray="0.10 0.08"
        />
      );
    }

    if (op.type === 'slider' || op.type === 'window') {
      const off = wall.thicknessM * 0.25;
      return (
        <g key={op.id}>
          <line
            x1={ax}
            y1={az}
            x2={bx}
            y2={bz}
            stroke="#8bb8c8"
            strokeWidth={0.06}
            strokeOpacity={0.85}
          />
          <line
            x1={ax + nx * off}
            y1={az + nz * off}
            x2={bx + nx * off}
            y2={bz + nz * off}
            stroke="rgba(244, 240, 234, 0.45)"
            strokeWidth={0.025}
          />
        </g>
      );
    }

    return (
      <line
        key={op.id}
        x1={ax}
        y1={az}
        x2={bx}
        y2={bz}
        stroke="rgba(216, 189, 138, 0.45)"
        strokeWidth={0.04}
        strokeDasharray="0.14 0.12"
      />
    );
  });
}

function renderFurnitureFootprint(item: BlueprintFurnitureItem) {
  const [cx, cz] = item.centerXZ;
  const [w, , d] = item.sizeM;
  if (item.kind === 'rug' || item.kind === 'curtain_drapes' || item.kind === 'chandelier') {
    return null;
  }
  return (
    <rect
      key={item.id}
      x={-w * 0.5}
      y={-d * 0.5}
      width={w}
      height={d}
      rx={item.kind.includes('table') || item.kind.includes('planter') ? 0.08 : 0.03}
      transform={`translate(${cx.toFixed(3)} ${cz.toFixed(3)}) rotate(${item.rotDeg})`}
      fill={item.stageGroup === 'fittings' ? 'rgba(139, 184, 200, 0.14)' : 'rgba(216, 189, 138, 0.12)'}
      stroke={item.stageGroup === 'fittings' ? 'rgba(139, 184, 200, 0.42)' : 'rgba(216, 189, 138, 0.36)'}
      strokeWidth={0.035}
    />
  );
}

export const BlueprintSvg3C: React.FC<BlueprintSvg3CProps> = ({
  data,
  selectedRoomId,
  hoveredRoomId,
  onSelectRoom,
  onHoverRoom,
  lineDrawProgress = 1,
  labelsOpacity = 1,
  showFurnitureGhost = true,
  emptyMode = false,
  compact = false,
  minimapFovRef,
}) => {
  const pad = 1.45;
  const { minX, maxX, minZ, maxZ } = data.meta.boundsM;
  const vbX = minX - pad;
  const vbY = minZ - pad;
  const vbW = maxX - minX + pad * 2;
  const vbH = maxZ - minZ + pad * 2;

  const wallLines = useMemo(() => {
    return data.walls.flatMap((w) =>
      wallSegmentsAroundOpenings(w).map((seg, idx) => ({
        key: `${w.id}_${idx}`,
        kind: w.kind,
        thickness: w.thicknessM,
        ...seg,
      })),
    );
  }, [data.walls]);

  const drawClamp = Math.max(0.02, Math.min(1, lineDrawProgress));
  const labelAlpha = Math.max(0, Math.min(1, labelsOpacity));

  return (
    <svg
      className="blueprint-cad-svg"
      viewBox={`${vbX.toFixed(2)} ${vbY.toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}`}
      role="img"
      aria-label={`Interactive Type ${data.meta.id} CAD blueprint floor plan with verified room dimensions`}
    >
      <defs>
        <pattern id="cad-grid-1m" width="1" height="1" patternUnits="userSpaceOnUse">
          <path
            d="M 1 0 L 0 0 0 1"
            fill="none"
            stroke="rgba(244, 240, 234, 0.05)"
            strokeWidth="0.025"
          />
        </pattern>
        <radialGradient id="wt-fov-grad" cx="50%" cy="100%" r="100%">
          <stop offset="0%" stopColor="rgba(216, 189, 138, 0.58)" />
          <stop offset="100%" stopColor="rgba(216, 189, 138, 0.0)" />
        </radialGradient>
      </defs>

      <rect x={vbX} y={vbY} width={vbW} height={vbH} fill="url(#cad-grid-1m)" />

      {/* Room interactive regions */}
      <g>
        {data.rooms.map((room) => {
          const isSelected = selectedRoomId === room.id;
          const isHovered = hoveredRoomId === room.id;
          const pts = room.polygonXZ.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' ');
          return (
            <polygon
              key={room.id}
              points={pts}
              fill={
                isSelected
                  ? 'rgba(216, 189, 138, 0.28)'
                  : isHovered
                    ? 'rgba(216, 189, 138, 0.16)'
                    : ROOM_CATEGORY_FILL[room.category]
              }
              stroke={isSelected ? '#d8bd8a' : isHovered ? 'rgba(216, 189, 138, 0.65)' : 'rgba(244, 240, 234, 0.14)'}
              strokeWidth={isSelected ? 0.09 : 0.03}
              style={{ cursor: 'pointer', transition: 'fill 160ms ease, stroke 160ms ease' }}
              onClick={() => onSelectRoom(room.id)}
              onMouseEnter={() => onHoverRoom(room.id)}
              onMouseLeave={() => onHoverRoom(null)}
            />
          );
        })}
      </g>

      {/* Ghost furniture & fixed fittings outlines synced with stage & Empty Mode */}
      {showFurnitureGhost && (
        <g pointerEvents="none" opacity={labelAlpha * 0.9}>
          {data.furniture
            .filter((item) => item.stageGroup === 'fittings' || !emptyMode)
            .map((item) => renderFurnitureFootprint(item))}
        </g>
      )}

      {/* Door swing arcs & window glazing lines */}
      <g pointerEvents="none" opacity={Math.min(1, drawClamp * 1.15)}>
        {data.walls.map((w) => renderDoorOrWindowSymbol(w))}
      </g>

      {/* Masonry walls progressively drawn from shared dataset */}
      <g pointerEvents="none">
        {wallLines.map((seg) => {
          const dashOffset = seg.len * (1 - drawClamp);
          const stroke =
            seg.kind === 'parapet'
              ? '#8bb8c8'
              : seg.kind === 'external'
                ? '#f4f0ea'
                : '#cfc7ba';
          return (
            <line
              key={seg.key}
              x1={seg.p1[0]}
              y1={seg.p1[1]}
              x2={seg.p2[0]}
              y2={seg.p2[1]}
              stroke={stroke}
              strokeWidth={seg.thickness}
              strokeLinecap="square"
              strokeDasharray={`${seg.len.toFixed(3)} ${seg.len.toFixed(3)}`}
              strokeDashoffset={dashOffset.toFixed(3)}
            />
          );
        })}
      </g>

      {/* Structural RC Columns */}
      <g pointerEvents="none" opacity={Math.min(1, drawClamp * 1.2)}>
        {data.columns.map((col) => (
          <rect
            key={col.id}
            x={col.centerXZ[0] - col.sizeM[0] * 0.5}
            y={col.centerXZ[1] - col.sizeM[2] * 0.5}
            width={col.sizeM[0]}
            height={col.sizeM[2]}
            fill="#d8bd8a"
            fillOpacity={0.85}
            stroke="#0b0e12"
            strokeWidth={0.03}
          />
        ))}
      </g>

      {/* Verified Dimension Annotations & Room Names (Stage 3) */}
      <g pointerEvents="none" opacity={labelAlpha}>
        {data.rooms.map((room) => {
          const [cx, cz] = room.centerXZ;
          const isNarrow = room.widthM < 2.05;
          const isSmall = room.widthM < 1.65 || room.depthM < 1.9;
          const isSelected = selectedRoomId === room.id;
          const titleSize = compact ? (isNarrow ? 0.16 : 0.25) : isNarrow ? 0.175 : 0.27;
          const shortTitle = isNarrow ? room.name.replace('Bedroom ', 'Bed ').replace('Master ', 'M. ') : room.name;
          return (
            <g key={`lbl_${room.id}`} transform={`translate(${cx.toFixed(3)} ${cz.toFixed(3)})`}>
              <text
                textAnchor="middle"
                y={isSmall ? 0 : -0.14}
                fill={isSelected ? '#ffffff' : '#f4f0ea'}
                fontSize={titleSize}
                fontWeight={600}
                letterSpacing="0.01em"
              >
                {shortTitle}
              </text>
              {!isSmall && (
                <>
                  <text
                    textAnchor="middle"
                    y={0.16}
                    fill="#d8bd8a"
                    fontSize={compact ? (isNarrow ? 0.14 : 0.19) : isNarrow ? 0.15 : 0.21}
                    fontWeight={500}
                  >
                    {room.imperial}
                  </text>
                  {!compact && !isNarrow && (
                    <text
                      textAnchor="middle"
                      y={0.41}
                      fill="rgba(244, 240, 234, 0.58)"
                      fontSize={0.165}
                    >
                      {room.metricMm} mm
                    </text>
                  )}
                </>
              )}
            </g>
          );
        })}

        {/* Primary Exterior Architectural Dimension Chain */}
        {!compact && (
          <g>
            <line
              x1={minX + 1.6}
              y1={minZ - 0.65}
              x2={maxX}
              y2={minZ - 0.65}
              stroke="rgba(216, 189, 138, 0.58)"
              strokeWidth={0.03}
            />
            <text
              x={(minX + 1.6 + maxX) * 0.5}
              y={minZ - 0.84}
              textAnchor="middle"
              fill="#d8bd8a"
              fontSize={0.28}
              fontWeight={600}
            >
              NORTH ELEVATION · 2,595 SQ FT SUPER · 1,432 SQ FT CARPET
            </text>
          </g>
        )}
      </g>

      {/* Live Walkthrough Camera Position & Viewing Direction Cone (Updated 60fps via ref) */}
      {minimapFovRef && (
        <g ref={minimapFovRef} id="wt-minimap-fov" pointerEvents="none" transform="translate(0 0)">
          <path
            d="M 0 0 L -1.55 -2.65 A 3.05 3.05 0 0 1 1.55 -2.65 Z"
            fill="url(#wt-fov-grad)"
          />
          <circle cx="0" cy="0" r="0.48" fill="rgba(216, 189, 138, 0.25)" />
          <circle cx="0" cy="0" r="0.24" fill="#ffffff" stroke="#d8bd8a" strokeWidth="0.09" />
        </g>
      )}
    </svg>
  );
};
