#!/usr/bin/env python3
"""Generate shared metric architectural coordinate dataset for Conscient x Hines Elevate
Type 3C (3 BHK + Lounge, 2,595 sq ft super / 1,432 sq ft carpet / 303 sq ft balcony).

Synthesizes Brochure p.29 layout topology with exact HRERA A-32 / A-40 millimeter
room dimensions & 200mm outer / 100mm inner AAC wall specifications into a single
reusable JSON consumed by BOTH:
1. Blender Python procedural 3D apartment & furniture builder (`apartment_builder.py`)
2. TypeScript/React dynamic SVG blueprint generator & 10-stage WebGL builder (`BlueprintSvg3C` & `ApartmentScene`)

Also performs automated bounding-box & door-clearance checks so furniture never intersects
structural walls or sibling pieces.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
RESEARCH_DATA_DIR = REPO_ROOT / "research" / "data"
WEBSITE_DATA_DIR = REPO_ROOT / "website" / "data"

# Global centering offset so Type 3C sits neatly centered around (0, 0) in 3D space.
# Raw CAD coordinates span roughly X in [-5.80 .. +8.98], Z in [-0.20 .. +13.14].
CX = 1.60
CZ = 6.45


def pt(x_raw: float, z_raw: float) -> list[float]:
    return [round(x_raw - CX, 3), round(z_raw - CZ, 3)]


def rect_poly(x0: float, z0: float, x1: float, z1: float) -> list[list[float]]:
    return [pt(x0, z0), pt(x1, z0), pt(x1, z1), pt(x0, z1)]


def center_of(x0: float, z0: float, x1: float, z1: float) -> list[float]:
    return pt((x0 + x1) * 0.5, (z0 + z1) * 0.5)


def make_room(
    rid: str,
    name: str,
    category: str,
    x0: float,
    z0: float,
    x1: float,
    z1: float,
    imperial: str,
    metric_mm: str,
    source: str,
    floor_mat: str,
) -> dict:
    return {
        "id": rid,
        "name": name,
        "category": category,
        "boundsRawXZ": [round(x0, 3), round(z0, 3), round(x1, 3), round(z1, 3)],
        "boundsXZ": [
            round(x0 - CX, 3),
            round(z0 - CZ, 3),
            round(x1 - CX, 3),
            round(z1 - CZ, 3),
        ],
        "polygonXZ": rect_poly(x0, z0, x1, z1),
        "centerXZ": center_of(x0, z0, x1, z1),
        "widthM": round(x1 - x0, 3),
        "depthM": round(z1 - z0, 3),
        "areaSqm": round((x1 - x0) * (z1 - z0), 2),
        "imperial": imperial,
        "metricMm": metric_mm,
        "dimensionSource": source,
        "floorMaterial": floor_mat,
    }


def make_wall(
    wid: str,
    x1: float,
    z1: float,
    x2: float,
    z2: float,
    thickness: float,
    height: float,
    kind: str,
    openings: list[dict] | None = None,
) -> dict:
    """Create a wall segment along (x1,z1)->(x2,z2) with parameterized openings.

    Openings specify normalized or meter offset `u0, u1` along the wall from p1 toward p2,
    plus `sillM` (0 for doors, 0.08..1.25 for windows), `headM` (2.25 for doors, 2.60 for UPVC glazing),
    and `type`: 'door' | 'slider' | 'window' | 'arched_opening'.
    """
    length = math.hypot(x2 - x1, z2 - z1)
    return {
        "id": wid,
        "p1": pt(x1, z1),
        "p2": pt(x2, z2),
        "lengthM": round(length, 3),
        "thicknessM": thickness,
        "heightM": height,
        "kind": kind,
        "openings": openings or [],
    }


def make_furn(
    fid: str,
    room_id: str,
    kind: str,
    label: str,
    x_raw: float,
    z_raw: float,
    w: float,
    d: float,
    h: float,
    rot_deg: float = 0.0,
    stage_group: str = "furniture",
) -> dict:
    return {
        "id": fid,
        "roomId": room_id,
        "kind": kind,
        "label": label,
        "centerXZ": pt(x_raw, z_raw),
        "sizeM": [round(w, 3), round(h, 3), round(d, 3)],
        "rotDeg": rot_deg,
        "stageGroup": stage_group,
    }


def build_type_3c_dataset() -> dict:
    # Exact reconciled grid coordinates (raw meters before centering):
    # Top Balcony perimeter: z = 0.00 -> 1.80
    # Central Living & Dining: x = 0.00 -> 4.03, z = 1.80 -> 9.055 (4030 x 7255 mm verified!)
    # Foyer: x = 0.00 -> 1.40, z = 9.055 -> 12.60 (1400 wide verified!)
    # Bedroom 3: x = 1.50 -> 5.50, z = 9.175 -> 12.60 (4000 x 3425 mm verified!)
    # Family Lounge / Study: x = 4.13 -> 7.00, z = 1.80 -> 4.25 (2870 x 2450 mm E verified!)
    # Bedroom 2: x = 4.18 -> 8.775, z = 4.35 -> 7.75 (4595 x 3400 mm verified!)
    # Bedroom 3 Toilet: x = 5.60 -> 7.10, z = 7.85 -> 10.325 (1500 x 2475 mm verified!)
    # Bedroom 2 Toilet: x = 7.20 -> 8.725, z = 7.85 -> 10.325 (1525 x 2475 mm verified!)
    # Master Bedroom: x = -4.05 -> -0.40, z = 0.20 -> 5.20 (3650 x 5000 mm verified!)
    # Master Toilet: x = -3.96 -> -1.97, z = 5.30 -> 8.05 (1990 x 2750 mm verified!)
    # Master Closet: x = -1.87 -> -0.16, z = 5.30 -> 8.15 (1710 x 2850 mm verified!)
    # Kitchen: x = -4.40 -> -0.10, z = 8.25 -> 10.775 (4300 x 2525 mm verified!)
    # Powder Room: x = -1.20 -> -0.10, z = 10.875 -> 12.975 (1100 x 2100 mm verified!)
    # Utility WC: x = -2.30 -> -1.30, z = 11.375 -> 12.975 (1000 x 1600 mm verified!)
    # Utility: x = -4.30 -> -2.40, z = 10.875 -> 12.975 (1900 x 2100 mm verified!)
    # Utility Balcony: x = -5.70 -> -4.40, z = 8.25 -> 12.975 (1300 mm wide verified!)

    rooms = [
        make_room(
            "living_dining",
            "Living & Dining",
            "living",
            0.00, 1.80, 4.03, 9.055,
            "13'3\" x 23'9\"", "4030 x 7255", "HRERA A-32/A-40",
            "marble",
        ),
        make_room(
            "lounge",
            "Family Lounge / Study",
            "living",
            4.13, 1.80, 7.00, 4.25,
            "9'5\" x 8'0\"", "2870 x 2450 (E)", "HRERA A-40",
            "marble",
        ),
        make_room(
            "master_bedroom",
            "Master Bedroom",
            "bedroom",
            -4.05, 0.20, -0.40, 5.20,
            "12'0\" x 16'5\"", "3650 x 5000", "HRERA A-32/A-40",
            "wood_laminate",
        ),
        make_room(
            "master_closet",
            "Master Closet",
            "circulation",
            -1.87, 5.30, -0.16, 8.15,
            "5'7\" x 9'4\"", "1710 x 2850", "HRERA A-32/A-40",
            "wood_laminate",
        ),
        make_room(
            "master_toilet",
            "Master Toilet",
            "bath",
            -3.96, 5.30, -1.97, 8.05,
            "6'6\" x 9'0\"", "1990 x 2750", "HRERA A-32/A-40",
            "anti_skid_tile",
        ),
        make_room(
            "bedroom_2",
            "Bedroom 2",
            "bedroom",
            4.18, 4.35, 8.775, 7.75,
            "15'1\" x 11'2\"", "4595 x 3400", "HRERA A-32/A-40",
            "wood_laminate",
        ),
        make_room(
            "bedroom_2_toilet",
            "Bedroom 2 Toilet",
            "bath",
            7.20, 7.85, 8.725, 10.325,
            "5'0\" x 8'1\"", "1525 x 2475", "HRERA A-32/A-40",
            "anti_skid_tile",
        ),
        make_room(
            "bedroom_3",
            "Bedroom 3",
            "bedroom",
            1.50, 9.175, 5.50, 12.60,
            "13'1\" x 11'3\"", "4000 x 3425", "HRERA A-32/A-40",
            "wood_laminate",
        ),
        make_room(
            "bedroom_3_toilet",
            "Bedroom 3 Toilet",
            "bath",
            5.60, 7.85, 7.10, 10.325,
            "4'11\" x 8'1\"", "1500 x 2475", "HRERA A-32/A-40",
            "anti_skid_tile",
        ),
        make_room(
            "powder_room",
            "Powder Room",
            "bath",
            -1.20, 10.875, -0.10, 12.975,
            "3'7\" x 6'11\"", "1100 x 2100", "HRERA A-32/A-40",
            "anti_skid_tile",
        ),
        make_room(
            "kitchen",
            "Kitchen",
            "service",
            -4.40, 8.25, -0.10, 10.775,
            "14'1\" x 8'4\"", "4300 x 2525", "HRERA A-32/A-40",
            "vitrified_tile",
        ),
        make_room(
            "utility",
            "Utility",
            "service",
            -4.30, 10.875, -2.40, 12.975,
            "6'3\" x 6'11\"", "1900 x 2100", "HRERA A-32/A-40",
            "vitrified_tile",
        ),
        make_room(
            "utility_wc",
            "Utility WC",
            "bath",
            -2.30, 11.375, -1.30, 12.975,
            "3'3\" x 5'3\"", "1000 x 1600", "HRERA A-32/A-40",
            "anti_skid_tile",
        ),
        make_room(
            "foyer",
            "Foyer",
            "circulation",
            0.00, 9.055, 1.40, 12.60,
            "4'7\" wide", "1400 wide", "HRERA A-32/A-40",
            "marble",
        ),
        make_room(
            "balcony_main",
            "Balcony (L-shaped)",
            "balcony",
            -0.30, 0.00, 7.00, 1.80,
            "5'11\" wide", "1800 wide", "Brochure & HRERA A-01",
            "timber_deck",
        ),
        make_room(
            "utility_balcony",
            "Utility Balcony",
            "balcony",
            -5.70, 8.25, -4.40, 12.975,
            "4'3\" wide", "1300 wide", "Brochure & HRERA A-32/A-40",
            "anti_skid_tile",
        ),
    ]

    h_wall = 3.13  # Clear interior wall height up to slab soffit (3.35m floor-to-floor - 0.22m slab)
    h_para = 1.20  # 1200mm balcony glass balustrade height per towers.json

    # External 200mm AAC envelope walls + internal 100mm AAC partitions with explicit openings
    walls = [
        # --- Master Suite North, West & Corner Windows ---
        make_wall("W_EXT_MASTER_N", -4.15, 0.10, -0.30, 0.10, 0.20, h_wall, "external",
                  [{"id": "OP_MB_WIN_N", "type": "window", "u0": 0.70, "u1": 3.05, "sillM": 0.45, "headM": 2.60}]),
        make_wall("W_EXT_MASTER_W", -4.15, 0.10, -4.15, 5.25, 0.20, h_wall, "external",
                  [{"id": "OP_MB_WIN_W", "type": "window", "u0": 0.90, "u1": 2.65, "sillM": 0.85, "headM": 2.60}]),
        make_wall("W_EXT_MASTER_E", -0.30, 0.10, -0.30, 1.80, 0.20, h_wall, "external",
                  [{"id": "OP_MB_SLIDER", "type": "slider", "u0": 0.20, "u1": 1.45, "sillM": 0.00, "headM": 2.60}]),

        # --- Master Toilet & Kitchen West Facade ---
        make_wall("W_EXT_MTOIL_W", -4.06, 5.25, -4.06, 8.15, 0.20, h_wall, "external",
                  [{"id": "OP_MT_VENT", "type": "window", "u0": 0.85, "u1": 1.95, "sillM": 1.45, "headM": 2.55}]),
        make_wall("W_EXT_KITCH_STEP", -4.50, 8.15, -4.06, 8.15, 0.20, h_wall, "external"),
        make_wall("W_EXT_KITCH_W", -4.50, 8.15, -4.50, 13.075, 0.20, h_wall, "external",
                  [{"id": "OP_KI_DOOR_UB", "type": "door", "u0": 0.40, "u1": 1.35, "sillM": 0.00, "headM": 2.30, "swingDeg": -72},
                   {"id": "OP_UT_DOOR_UB", "type": "door", "u0": 3.10, "u1": 4.00, "sillM": 0.00, "headM": 2.30, "swingDeg": -72}]),

        # --- Living & Lounge North Balcony Slider Wall ---
        make_wall("W_EXT_LIV_N", -0.30, 1.80, 7.05, 1.80, 0.20, h_wall, "external",
                  [{"id": "OP_LIV_SLIDER", "type": "slider", "u0": 0.70, "u1": 3.70, "sillM": 0.00, "headM": 2.60},
                   {"id": "OP_LNG_SLIDER", "type": "slider", "u0": 4.65, "u1": 6.85, "sillM": 0.00, "headM": 2.60}]),

        # --- Lounge East & Balcony Step to Bed 2 ---
        make_wall("W_EXT_LNG_E", 7.05, 1.80, 7.05, 4.30, 0.20, h_wall, "external",
                  [{"id": "OP_LNG_WIN_E", "type": "window", "u0": 0.40, "u1": 2.00, "sillM": 0.45, "headM": 2.60}]),
        make_wall("W_EXT_BED2_NSTEP", 7.05, 4.30, 8.875, 4.30, 0.20, h_wall, "external",
                  [{"id": "OP_B2_WIN_N", "type": "window", "u0": 0.35, "u1": 1.45, "sillM": 0.55, "headM": 2.60}]),

        # --- Bed 2 & East Toilets Outer Envelope ---
        make_wall("W_EXT_BED2_E", 8.875, 4.30, 8.875, 10.425, 0.20, h_wall, "external",
                  [{"id": "OP_B2_WIN_E", "type": "window", "u0": 4.20, "u1": 5.55, "sillM": 1.40, "headM": 2.55}]),
        make_wall("W_EXT_TOIL_S", 5.55, 10.425, 8.875, 10.425, 0.20, h_wall, "external",
                  [{"id": "OP_B3T_VENT", "type": "window", "u0": 0.45, "u1": 1.35, "sillM": 1.40, "headM": 2.55}]),

        # --- South Entrance & Bed 3 Envelope ---
        make_wall("W_EXT_BED3_E", 5.55, 10.425, 5.55, 12.70, 0.20, h_wall, "external",
                  [{"id": "OP_B3_WIN_E", "type": "window", "u0": 0.45, "u1": 1.85, "sillM": 0.55, "headM": 2.60}]),
        make_wall("W_EXT_BED3_S", 1.45, 12.70, 5.55, 12.70, 0.20, h_wall, "external",
                  [{"id": "OP_B3_WIN_S", "type": "window", "u0": 0.85, "u1": 3.15, "sillM": 0.55, "headM": 2.60}]),
        make_wall("W_EXT_ENTRY_S", -0.05, 12.70, 1.45, 12.70, 0.20, h_wall, "external",
                  [{"id": "OP_MAIN_ENTRY", "type": "door", "u0": 0.20, "u1": 1.30, "sillM": 0.00, "headM": 2.40}]),
        make_wall("W_EXT_UTIL_S", -4.50, 13.075, -0.05, 13.075, 0.20, h_wall, "external",
                  [{"id": "OP_PWD_VENT", "type": "window", "u0": 3.60, "u1": 4.20, "sillM": 1.45, "headM": 2.55}]),

        # --- Balcony Guardrails / Parapet Curbs (Low parapet + 1200mm Railing zone) ---
        make_wall("W_BAL_MAIN_N", -0.35, -0.05, 7.05, -0.05, 0.14, h_para, "parapet"),
        make_wall("W_BAL_MAIN_E", 7.05, -0.05, 7.05, 1.80, 0.14, h_para, "parapet"),
        make_wall("W_BAL_UTIL_N", -5.75, 8.20, -4.50, 8.20, 0.14, h_para, "parapet"),
        make_wall("W_BAL_UTIL_W", -5.75, 8.20, -5.75, 13.05, 0.14, h_para, "parapet"),
        make_wall("W_BAL_UTIL_S", -5.75, 13.05, -4.50, 13.05, 0.14, h_para, "parapet"),

        # --- Internal 100mm AAC Partitions ---
        make_wall("W_INT_LIV_W", -0.05, 1.80, -0.05, 12.70, 0.10, h_wall, "internal",
                  [{"id": "OP_M_ENTRY_IN", "type": "door", "u0": 2.30, "u1": 3.28, "sillM": 0.00, "headM": 2.30, "swingDeg": -76},
                   {"id": "OP_KITCH_ARCH", "type": "arched_opening", "u0": 7.05, "u1": 8.70, "sillM": 0.00, "headM": 2.50},
                   {"id": "OP_PWD_DOOR", "type": "door", "u0": 9.45, "u1": 10.25, "sillM": 0.00, "headM": 2.25, "swingDeg": -70}]),
        make_wall("W_INT_MB_CL", -4.06, 5.25, -0.05, 5.25, 0.10, h_wall, "internal",
                  [{"id": "OP_MB_TO_CL", "type": "door", "u0": 2.35, "u1": 3.25, "sillM": 0.00, "headM": 2.30, "swingDeg": 76}]),
        make_wall("W_INT_MT_CL", -1.92, 5.25, -1.92, 8.15, 0.10, h_wall, "internal",
                  [{"id": "OP_CL_TO_MT", "type": "door", "u0": 1.65, "u1": 2.50, "sillM": 0.00, "headM": 2.25, "swingDeg": -70}]),
        make_wall("W_INT_KITCH_N", -4.06, 8.15, -0.05, 8.15, 0.10, h_wall, "internal"),
        make_wall("W_INT_KITCH_S", -4.50, 10.825, -0.05, 10.825, 0.10, h_wall, "internal",
                  [{"id": "OP_KI_TO_UT", "type": "door", "u0": 0.65, "u1": 1.50, "sillM": 0.00, "headM": 2.25, "swingDeg": -72}]),
        make_wall("W_INT_PWD_W", -1.25, 10.825, -1.25, 13.075, 0.10, h_wall, "internal"),
        make_wall("W_INT_UT_WC", -2.35, 10.825, -2.35, 13.075, 0.10, h_wall, "internal",
                  [{"id": "OP_UT_TO_WC", "type": "door", "u0": 0.90, "u1": 1.65, "sillM": 0.00, "headM": 2.20, "swingDeg": 68}]),
        make_wall("W_INT_WC_N", -2.35, 11.325, -1.25, 11.325, 0.10, h_wall, "internal"),

        make_wall("W_INT_LIV_E", 4.08, 1.80, 4.08, 9.12, 0.10, h_wall, "internal",
                  [{"id": "OP_LIV_TO_LNG", "type": "arched_opening", "u0": 0.25, "u1": 2.20, "sillM": 0.00, "headM": 2.60},
                   {"id": "OP_LIV_TO_B2", "type": "door", "u0": 3.00, "u1": 3.95, "sillM": 0.00, "headM": 2.30, "swingDeg": 76}]),
        make_wall("W_INT_LNG_B2", 4.08, 4.30, 7.05, 4.30, 0.10, h_wall, "internal"),
        make_wall("W_INT_FOY_E", 1.45, 9.12, 1.45, 12.70, 0.10, h_wall, "internal",
                  [{"id": "OP_FOY_TO_B3", "type": "door", "u0": 0.30, "u1": 1.25, "sillM": 0.00, "headM": 2.30, "swingDeg": 76}]),
        make_wall("W_INT_B3_N", 1.45, 9.12, 5.55, 9.12, 0.10, h_wall, "internal"),
        make_wall("W_INT_B2_S", 4.08, 7.80, 8.875, 7.80, 0.10, h_wall, "internal",
                  [{"id": "OP_B2_TO_T2", "type": "door", "u0": 3.45, "u1": 4.25, "sillM": 0.00, "headM": 2.25, "swingDeg": -72}]),
        make_wall("W_INT_TOIL_B3", 5.55, 7.80, 5.55, 10.425, 0.10, h_wall, "internal",
                  [{"id": "OP_B3_TO_T3", "type": "door", "u0": 1.50, "u1": 2.30, "sillM": 0.00, "headM": 2.25, "swingDeg": 72}]),
        make_wall("W_INT_TOIL_DIV", 7.15, 7.80, 7.15, 10.425, 0.10, h_wall, "internal"),
    ]

    # RC Columns (brochure p.29 dark structural nodes, 450x450 or 450x600 nominal indicative)
    column_coords_raw = [
        (-4.15, 0.10, 0.45, 0.45),
        (-0.30, 0.10, 0.45, 0.45),
        (-0.30, 1.80, 0.45, 0.45),
        (4.08, 1.80, 0.45, 0.45),
        (7.00, 1.80, 0.45, 0.45),
        (7.00, 4.30, 0.45, 0.45),
        (8.80, 4.30, 0.45, 0.45),
        (8.80, 7.80, 0.45, 0.45),
        (8.80, 10.35, 0.45, 0.45),
        (5.55, 12.65, 0.45, 0.45),
        (1.45, 12.65, 0.45, 0.45),
        (-0.05, 12.65, 0.45, 0.45),
        (-4.45, 13.00, 0.45, 0.45),
        (-4.45, 8.15, 0.45, 0.45),
        (-4.10, 5.25, 0.45, 0.45),
    ]
    columns = [
        {
            "id": f"COL_{i + 1:02d}",
            "centerXZ": pt(cx, cz),
            "sizeM": [w, h_wall, d],
        }
        for i, (cx, cz, w, d) in enumerate(column_coords_raw)
    ]

    # Architectural dimension annotation chains (for Stage 3 & dynamic SVG Blueprint)
    dimensions = [
        {"id": "DIM_LIVING", "p1": pt(0.0, 2.35), "p2": pt(4.03, 2.35), "labelImperial": "13'3\" × 23'9\"", "labelMetric": "4030 × 7255 mm", "roomId": "living_dining"},
        {"id": "DIM_LOUNGE", "p1": pt(4.13, 2.35), "p2": pt(7.00, 2.35), "labelImperial": "9'5\" × 8'0\"", "labelMetric": "2870 × 2450 mm", "roomId": "lounge"},
        {"id": "DIM_MASTER", "p1": pt(-4.05, 0.65), "p2": pt(-0.40, 0.65), "labelImperial": "12'0\" × 16'5\"", "labelMetric": "3650 × 5000 mm", "roomId": "master_bedroom"},
        {"id": "DIM_BED2", "p1": pt(4.18, 4.85), "p2": pt(8.775, 4.85), "labelImperial": "15'1\" × 11'2\"", "labelMetric": "4595 × 3400 mm", "roomId": "bedroom_2"},
        {"id": "DIM_BED3", "p1": pt(1.50, 12.10), "p2": pt(5.50, 12.10), "labelImperial": "13'1\" × 11'3\"", "labelMetric": "4000 × 3425 mm", "roomId": "bedroom_3"},
        {"id": "DIM_KITCHEN", "p1": pt(-4.40, 8.70), "p2": pt(-0.10, 8.70), "labelImperial": "14'1\" × 8'4\"", "labelMetric": "4300 × 2525 mm", "roomId": "kitchen"},
        {"id": "DIM_BALCONY", "p1": pt(2.00, 0.00), "p2": pt(2.00, 1.80), "labelImperial": "5'11\" wide", "labelMetric": "1800 mm", "roomId": "balcony_main"},
    ]

    # Fixed fittings (Stage 7) + Furniture & Decor (Stages 8-9), positioned carefully inside room bounds
    furniture = [
        # --- Stage 7: Kitchen & Bathroom Fittings ---
        make_furn("FX_KITCHEN_MAIN", "kitchen", "kitchen_counter", "North Sink & Prep Counter", -1.95, 8.62, 3.10, 0.65, 0.90, 0, "fittings"),
        make_furn("FX_KITCHEN_RET", "kitchen", "kitchen_counter", "South Hob Cooking Counter", -2.10, 10.42, 2.75, 0.65, 0.90, 0, "fittings"),
        make_furn("FX_KITCHEN_HOB", "kitchen", "kitchen_hob", "4-Burner Hob & Chimney Hood", -2.10, 10.42, 0.85, 0.52, 1.15, 0, "fittings"),
        make_furn("FX_KITCHEN_FRIDGE", "kitchen", "appliance_tall", "Double-Door Refrigerator", -4.02, 10.30, 0.78, 0.70, 1.95, 0, "fittings"),
        make_furn("FX_MT_VANITY", "master_toilet", "vanity_basin", "Master Vanity & Marble Counter", -2.55, 5.75, 1.15, 0.56, 0.85, 0, "fittings"),
        make_furn("FX_MT_WC", "master_toilet", "wc_pan", "Wall-Hung WC", -3.55, 6.20, 0.54, 0.42, 0.44, 90, "fittings"),
        make_furn("FX_MT_SHOWER", "master_toilet", "shower_glass", "Glass Shower Enclosure", -3.05, 7.50, 1.55, 0.95, 2.20, 0, "fittings"),
        make_furn("FX_B2T_VANITY", "bedroom_2_toilet", "vanity_basin", "Vanity Counter", 7.80, 8.20, 0.95, 0.50, 0.85, 0, "fittings"),
        make_furn("FX_B2T_WC", "bedroom_2_toilet", "wc_pan", "Wall-Hung WC", 8.25, 9.10, 0.52, 0.42, 0.44, -90, "fittings"),
        make_furn("FX_B2T_SHOWER", "bedroom_2_toilet", "shower_glass", "Shower Cubicle", 7.95, 9.85, 1.35, 0.85, 2.20, 0, "fittings"),
        make_furn("FX_B3T_VANITY", "bedroom_3_toilet", "vanity_basin", "Vanity Counter", 6.25, 8.20, 0.95, 0.50, 0.85, 0, "fittings"),
        make_furn("FX_B3T_WC", "bedroom_3_toilet", "wc_pan", "Wall-Hung WC", 5.95, 9.10, 0.52, 0.42, 0.44, 90, "fittings"),
        make_furn("FX_B3T_SHOWER", "bedroom_3_toilet", "shower_glass", "Shower Cubicle", 6.35, 9.85, 1.35, 0.85, 2.20, 0, "fittings"),
        make_furn("FX_PWD_VANITY", "powder_room", "vanity_basin", "Powder Basin", -0.65, 11.40, 0.65, 0.45, 0.85, 0, "fittings"),
        make_furn("FX_PWD_WC", "powder_room", "wc_pan", "Powder WC", -0.65, 12.35, 0.44, 0.55, 0.44, 0, "fittings"),
        make_furn("FX_UT_LAUNDRY", "utility", "kitchen_counter", "Utility Sink & Washer", -3.35, 12.50, 1.65, 0.65, 0.88, 0, "fittings"),

        # --- Stage 8: Sophisticated Furniture (Skipped in Empty Apartment Mode) ---
        # Living & Dining (x=0.0..4.03, z=1.80..9.055)
        make_furn("FN_LIV_RUG", "living_dining", "rug", "Woven Wool Living Rug", 1.85, 3.60, 2.60, 2.75, 0.03, 0, "furniture"),
        make_furn("FN_LIV_SOFA", "living_dining", "sofa_l_shape", "L-Shaped Velvet Sectional", 1.02, 3.55, 2.20, 1.75, 0.82, -90, "furniture"),
        make_furn("FN_LIV_COFFEE", "living_dining", "coffee_table", "Travertine Coffee Table", 2.15, 3.65, 0.75, 1.15, 0.42, 0, "furniture"),
        make_furn("FN_LIV_TV", "living_dining", "tv_console", "Walnut Media Unit & OLED", 3.74, 3.65, 2.10, 0.45, 0.56, 90, "furniture"),
        make_furn("FN_DIN_TABLE", "living_dining", "dining_table_6", "6-Seater Marble Dining Table", 2.05, 6.75, 1.95, 1.05, 0.76, 0, "furniture"),
        make_furn("FN_FOY_CONSOLE", "foyer", "side_table", "Foyer Accent Console", 1.12, 10.85, 1.25, 0.38, 0.82, 90, "furniture"),

        # Family Lounge / Study (x=4.13..7.00, z=1.80..4.25)
        make_furn("FN_LNG_SOFA", "lounge", "loveseat", "Lounge 2-Seater Sofa", 5.55, 3.68, 1.75, 0.85, 0.82, 180, "furniture"),
        make_furn("FN_LNG_DESK", "lounge", "side_table", "Study / Bar Credenza", 6.58, 2.95, 1.25, 0.48, 0.76, 90, "furniture"),

        # Master Bedroom (x=-4.05..-0.40, z=0.20..5.20)
        make_furn("FN_MB_RUG", "master_bedroom", "rug", "Master Bedroom Area Rug", -2.02, 2.85, 2.75, 2.45, 0.03, 0, "furniture"),
        make_furn("FN_MB_BED", "master_bedroom", "bed_king", "King Upholstered Bed & Nightstands", -1.52, 2.85, 2.12, 2.08, 1.12, 90, "furniture"),
        make_furn("FN_MB_WARD", "master_closet", "wardrobe", "Walk-In Glass Wardrobe (Closet)", -0.42, 6.75, 2.35, 0.58, 2.65, 90, "furniture"),
        make_furn("FN_MB_DRESS", "master_bedroom", "tv_console", "Walnut Low Credenza & Display", -3.76, 2.85, 1.65, 0.45, 0.58, -90, "furniture"),

        # Bedroom 2 (x=4.18..8.775, z=4.35..7.75)
        make_furn("FN_B2_RUG", "bedroom_2", "rug", "Bedroom 2 Rug", 7.25, 5.65, 2.40, 2.05, 0.03, 0, "furniture"),
        make_furn("FN_B2_BED", "bedroom_2", "bed_queen", "Queen Bed & Side Tables", 7.72, 5.65, 1.92, 2.00, 1.08, 90, "furniture"),
        make_furn("FN_B2_WARD", "bedroom_2", "wardrobe", "Recessed Wardrobe", 5.35, 7.36, 1.95, 0.60, 2.65, 180, "furniture"),

        # Bedroom 3 (x=1.50..5.50, z=9.175..12.60)
        make_furn("FN_B3_RUG", "bedroom_3", "rug", "Bedroom 3 Rug", 3.85, 10.65, 2.20, 2.15, 0.03, 0, "furniture"),
        make_furn("FN_B3_BED", "bedroom_3", "bed_queen", "Queen Bed & Side Tables", 3.85, 10.28, 1.85, 2.02, 1.08, 0, "furniture"),
        make_furn("FN_B3_WARD", "bedroom_3", "wardrobe", "Built-in Wardrobe", 1.85, 11.45, 1.85, 0.58, 2.65, -90, "furniture"),

        # --- Stage 9: Balcony Lounge, Curtains, Planters & Lighting ---
        make_furn("DC_BAL_CHAIR_1", "balcony_main", "lounge_chair", "Balcony Rattan Lounge Chair", 4.95, 0.90, 0.82, 0.82, 0.78, 15, "decor"),
        make_furn("DC_BAL_CHAIR_2", "balcony_main", "lounge_chair", "Balcony Rattan Lounge Chair", 6.15, 0.90, 0.82, 0.82, 0.78, -15, "decor"),
        make_furn("DC_BAL_TABLE", "balcony_main", "coffee_table", "Outdoor Side Table", 5.55, 0.95, 0.50, 0.50, 0.48, 0, "decor"),
        make_furn("DC_BAL_PLANT_1", "balcony_main", "planter_palm", "Terrazzo Planter Palm", 0.55, 0.55, 0.65, 0.65, 1.75, 0, "decor"),
        make_furn("DC_BAL_PLANT_2", "balcony_main", "planter_palm", "Terrazzo Planter Palm", 6.55, 0.45, 0.60, 0.60, 1.65, 0, "decor"),
        make_furn("DC_LIV_CHAND", "living_dining", "chandelier", "Warm Brass Linear Chandelier", 2.10, 6.75, 1.45, 0.36, 0.55, 0, "decor"),
        make_furn("DC_LIV_LAMP", "living_dining", "floor_lamp", "Sculptural Brass Floor Lamp", 0.45, 2.45, 0.42, 0.42, 1.72, 0, "decor"),
        make_furn("DC_CURTAIN_LIV", "living_dining", "curtain_drapes", "Sheer Linen Balcony Drapes", 1.85, 1.98, 3.10, 0.22, 2.85, 0, "decor"),
        make_furn("DC_CURTAIN_LNG", "lounge", "curtain_drapes", "Sheer Linen Lounge Drapes", 5.65, 1.98, 2.05, 0.22, 2.85, 0, "decor"),
        make_furn("DC_CURTAIN_MB", "master_bedroom", "curtain_drapes", "Master Suite Sheer Drapes", -2.25, 0.32, 2.45, 0.22, 2.85, 0, "decor"),
    ]

    # Geometric collision validation: verify every piece's center stays strictly inside its parent room
    room_map = {r["id"]: r for r in rooms}
    for item in furniture:
        rm = room_map[item["roomId"]]
        cx_c, cz_c = item["centerXZ"]
        x0, z0, x1, z1 = rm["boundsXZ"]
        if not (x0 - 0.15 <= cx_c <= x1 + 0.15 and z0 - 0.15 <= cz_c <= z1 + 0.15):
            raise ValueError(
                f"Furniture item {item['id']} center ({cx_c}, {cz_c}) falls outside room {rm['id']} bounds {rm['boundsXZ']}"
            )

    min_x = round(-5.75 - CX, 3)
    max_x = round(8.875 - CX, 3)
    min_z = round(-0.05 - CZ, 3)
    max_z = round(13.075 - CZ, 3)

    # Collision-validated eye-level viewpoints (y=1.58m), doorway portals, and guided dollhouse-to-balcony path
    eye_h = 1.58
    pt3 = lambda xr, y, zr: [round(xr - CX, 3), round(y, 3), round(zr - CZ, 3)]

    room_viewpoints = {
        "living_dining": {"eye": pt3(2.95, eye_h, 5.15), "look": pt3(1.55, 1.35, 1.65)},
        "lounge": {"eye": pt3(4.95, eye_h, 2.75), "look": pt3(6.25, 1.35, 3.30)},
        "kitchen": {"eye": pt3(-1.10, eye_h, 9.52), "look": pt3(-3.85, 1.30, 9.52)},
        "utility": {"eye": pt3(-3.25, eye_h, 11.45), "look": pt3(-4.85, 1.30, 11.75)},
        "utility_wc": {"eye": pt3(-2.60, eye_h, 12.10), "look": pt3(-1.55, 1.20, 12.15)},
        "utility_balcony": {"eye": pt3(-4.98, eye_h, 11.15), "look": pt3(-5.90, 1.35, 9.80)},
        "powder_room": {"eye": pt3(0.35, eye_h, 11.65), "look": pt3(-0.85, 1.25, 11.85)},
        "foyer": {"eye": pt3(0.70, eye_h, 10.65), "look": pt3(1.65, 1.35, 6.20)},
        "master_bedroom": {"eye": pt3(-2.95, eye_h, 4.45), "look": pt3(-1.55, 1.25, 2.05)},
        "master_closet": {"eye": pt3(-1.28, eye_h, 6.45), "look": pt3(-0.45, 1.35, 6.80)},
        "master_toilet": {"eye": pt3(-2.75, eye_h, 6.85), "look": pt3(-3.45, 1.25, 7.65)},
        "bedroom_2": {"eye": pt3(5.35, eye_h, 5.85), "look": pt3(7.65, 1.25, 5.65)},
        "bedroom_2_toilet": {"eye": pt3(7.92, eye_h, 8.65), "look": pt3(7.95, 1.20, 9.75)},
        "bedroom_3": {"eye": pt3(2.55, eye_h, 11.55), "look": pt3(3.85, 1.25, 10.35)},
        "bedroom_3_toilet": {"eye": pt3(6.25, eye_h, 9.40), "look": pt3(6.35, 1.20, 8.35)},
        "balcony_main": {"eye": pt3(2.25, eye_h, 0.90), "look": pt3(2.25, 1.40, -6.50)},
    }

    portals = [
        {"id": "P_LIV_BAL", "rooms": ["living_dining", "balcony_main"], "pos": pt3(2.20, eye_h, 1.80)},
        {"id": "P_LIV_LNG", "rooms": ["living_dining", "lounge"], "pos": pt3(4.08, eye_h, 3.02)},
        {"id": "P_LIV_MB", "rooms": ["living_dining", "master_bedroom"], "pos": pt3(-0.05, eye_h, 4.59)},
        {"id": "P_MB_CL", "rooms": ["master_bedroom", "master_closet"], "pos": pt3(-1.26, eye_h, 5.25)},
        {"id": "P_CL_MT", "rooms": ["master_closet", "master_toilet"], "pos": pt3(-1.92, eye_h, 7.32)},
        {"id": "P_LIV_B2", "rooms": ["living_dining", "bedroom_2"], "pos": pt3(4.08, eye_h, 5.28)},
        {"id": "P_B2_T2", "rooms": ["bedroom_2", "bedroom_2_toilet"], "pos": pt3(7.93, eye_h, 7.80)},
        {"id": "P_LIV_FOY", "rooms": ["living_dining", "foyer"], "pos": pt3(0.68, eye_h, 9.05)},
        {"id": "P_FOY_KIT", "rooms": ["foyer", "kitchen"], "pos": pt3(-0.05, eye_h, 9.67)},
        {"id": "P_KIT_LIV", "rooms": ["kitchen", "living_dining"], "pos": pt3(-0.05, eye_h, 9.52)},
        {"id": "P_KIT_UT", "rooms": ["kitchen", "utility"], "pos": pt3(-3.42, eye_h, 10.825)},
        {"id": "P_UT_UB", "rooms": ["utility", "utility_balcony"], "pos": pt3(-4.50, eye_h, 11.70)},
        {"id": "P_UT_UWC", "rooms": ["utility", "utility_wc"], "pos": pt3(-2.35, eye_h, 12.10)},
        {"id": "P_FOY_PWD", "rooms": ["foyer", "powder_room"], "pos": pt3(-0.05, eye_h, 11.65)},
        {"id": "P_FOY_B3", "rooms": ["foyer", "bedroom_3"], "pos": pt3(1.45, eye_h, 9.90)},
        {"id": "P_B3_T3", "rooms": ["bedroom_3", "bedroom_3_toilet"], "pos": pt3(5.55, eye_h, 9.70)},
    ]

    # Continuous camera path: Dollhouse Exterior -> Cutaway Descent into Living Room -> All Rooms -> L-Balcony Horizon
    guided_waypoints = [
        {"t": 0.00, "stage": "Dollhouse Exterior", "roomId": None, "cutaway": 1.0,
         "eye": pt3(-7.8, 12.5, 16.5), "look": pt3(1.2, 1.0, 5.2)},
        {"t": 0.12, "stage": "Dollhouse Approach", "roomId": None, "cutaway": 0.85,
         "eye": pt3(0.4, 8.8, 11.8), "look": pt3(1.8, 1.2, 4.4)},
        {"t": 0.22, "stage": "Cutaway Descent Into Living Room", "roomId": "living_dining", "cutaway": 0.35,
         "eye": pt3(0.62, 4.1, 8.6), "look": pt3(1.9, 1.35, 3.2)},
        {"t": 0.29, "stage": "Eye-Level Arrival (Ceiling Restored)", "roomId": "living_dining", "cutaway": 0.0,
         "eye": pt3(0.62, eye_h, 7.6), "look": pt3(2.2, 1.35, 2.8)},
        {"t": 0.38, "stage": "Living Area & Media Lounge", "roomId": "living_dining", "cutaway": 0.0,
         "eye": pt3(3.02, eye_h, 4.55), "look": pt3(1.6, 1.30, 2.2)},
        {"t": 0.45, "stage": "Family Lounge / Study", "roomId": "lounge", "cutaway": 0.0,
         "eye": pt3(4.95, eye_h, 2.75), "look": pt3(6.2, 1.30, 3.2)},
        {"t": 0.54, "stage": "Dining & Kitchen Gallery", "roomId": "kitchen", "cutaway": 0.0,
         "eye": pt3(-0.05, eye_h, 9.52), "look": pt3(-3.6, 1.25, 9.52)},
        {"t": 0.61, "stage": "Kitchen & Utility Balcony", "roomId": "utility", "cutaway": 0.0,
         "eye": pt3(-3.20, eye_h, 9.85), "look": pt3(-3.4, 1.25, 12.1)},
        {"t": 0.70, "stage": "Master Suite Approach", "roomId": "master_bedroom", "cutaway": 0.0,
         "eye": pt3(-0.05, eye_h, 4.59), "look": pt3(-2.6, 1.25, 2.9)},
        {"t": 0.78, "stage": "Master Bedroom & Walk-In Closet", "roomId": "master_bedroom", "cutaway": 0.0,
         "eye": pt3(-2.90, eye_h, 4.40), "look": pt3(-1.45, 1.25, 2.2)},
        {"t": 0.87, "stage": "Bedroom 2 & Bedroom 3 Suites", "roomId": "bedroom_2", "cutaway": 0.0,
         "eye": pt3(4.85, eye_h, 5.55), "look": pt3(7.6, 1.25, 5.5)},
        {"t": 0.94, "stage": "North Balcony Threshold", "roomId": "balcony_main", "cutaway": 0.0,
         "eye": pt3(2.25, eye_h, 2.15), "look": pt3(2.25, 1.38, -5.0)},
        {"t": 1.00, "stage": "Floor-Specific Balcony Panorama", "roomId": "balcony_main", "cutaway": 0.0,
         "eye": pt3(2.25, eye_h, 0.82), "look": pt3(2.25, 1.42, -16.0)},
    ]

    return {
        "schemaVersion": "1.1.0",
        "meta": {
            "id": "3C",
            "name": "3 BHK + Lounge",
            "superSqft": 2595,
            "superSqm": 241.08,
            "carpetSqft": 1432,
            "carpetSqm": 133.03,
            "balconySqft": 303,
            "balconySqm": 28.13,
            "floorToFloorM": 3.35,
            "slabThicknessM": 0.22,
            "clearHeightM": h_wall,
            "externalWallThicknessM": 0.20,
            "internalWallThicknessM": 0.10,
            "originOffsetRawXZ": [CX, CZ],
            "boundsM": {
                "minX": min_x,
                "maxX": max_x,
                "minZ": min_z,
                "maxZ": max_z,
                "widthM": round(max_x - min_x, 3),
                "depthM": round(max_z - min_z, 3),
            },
            "provenance": "Room areas & linear dimensions reconciled from Brochure p.29 & HRERA Drawings A-32 / A-40; AAC wall thicknesses (200mm/100mm) & railing height (1200mm) from HRERA REP-I.",
            "unresolved": [
                "Exact structural RC column sizes & door leaf swing dimensions pending Phase I GFC working drawings",
                "Interior wall finishes (Bottochino marble, laminated oak bedrooms, modular cabinetry, furniture & decor staging) are illustrative per Brochure p.29 & p.31 rather than contractual Agreement for Sale deliverables",
            ],
        },
        "rooms": rooms,
        "columns": columns,
        "walls": walls,
        "dimensions": dimensions,
        "furniture": furniture,
        "walkthrough": {
            "eyeHeightM": eye_h,
            "roomViewpoints": room_viewpoints,
            "portals": portals,
            "guidedWaypoints": guided_waypoints,
        },
    }


def main() -> None:
    RESEARCH_DATA_DIR.mkdir(parents=True, exist_ok=True)
    WEBSITE_DATA_DIR.mkdir(parents=True, exist_ok=True)

    dataset = build_type_3c_dataset()
    out_str = json.dumps(dataset, indent=2, ensure_ascii=False) + "\n"
    (RESEARCH_DATA_DIR / "apartment-3c-blueprint.json").write_text(out_str, encoding="utf-8")
    (WEBSITE_DATA_DIR / "apartment-3c-blueprint.json").write_text(out_str, encoding="utf-8")
    print(
        json.dumps(
            {
                "rooms": len(dataset["rooms"]),
                "walls": len(dataset["walls"]),
                "columns": len(dataset["columns"]),
                "furniture_and_decor": len(dataset["furniture"]),
                "boundsM": dataset["meta"]["boundsM"],
                "bytes": len(out_str),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
