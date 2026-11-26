#!/usr/bin/env python3
"""Process raw OpenStreetMap Overpass & Copernicus DEM datasets into:
1. research/data/geo-context.json & website/data/geo-context.json (compact web metadata + landmarks + boundary + coarse elevation sample)
2. research/data/geo-geometry-cache.json (full metric geometry for Blender procedural terrain/roads/buildings/green zones)
"""

from __future__ import annotations

import json
import math
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = REPO_ROOT / "research" / "raw"
RESEARCH_DATA_DIR = REPO_ROOT / "research" / "data"
WEBSITE_DATA_DIR = REPO_ROOT / "website" / "data"

LAT0 = 28.409367
LON0 = 77.105960
COS_LAT0 = math.cos(math.radians(LAT0))
METERS_PER_DEG_LAT = 111132.92
METERS_PER_DEG_LON = 111412.84 * COS_LAT0


def latlon_to_metric(lat: float, lon: float) -> tuple[float, float]:
    """Return (x_east_m, y_north_m) centered on the Elevate site pin.

    Blender uses (x_east, y_north, z_up); glTF exports Y-up Three.js as (x_east, z_up, -y_north).
    """
    x_east = (lon - LON0) * METERS_PER_DEG_LON
    y_north = (lat - LAT0) * METERS_PER_DEG_LAT
    return round(x_east, 2), round(y_north, 2)


def polygon_area(pts: list[tuple[float, float]]) -> float:
    if len(pts) < 3:
        return 0.0
    area = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


def centroid(pts: list[tuple[float, float]]) -> tuple[float, float]:
    if not pts:
        return (0.0, 0.0)
    sx = sum(p[0] for p in pts) / len(pts)
    sy = sum(p[1] for p in pts) / len(pts)
    return round(sx, 2), round(sy, 2)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / max(edge1 - edge0, 1e-6)))
    return t * t * (3.0 - 2.0 * t)


def sample_dem_grid(grid: dict, lat: float, lon: float) -> float:
    rows = grid["rows"]
    cols = grid["cols"]
    elevs = grid["elevations_m"]
    lat_min, lat_max = grid["lat_min"], grid["lat_max"]
    lon_min, lon_max = grid["lon_min"], grid["lon_max"]

    fy = ((lat - lat_min) / (lat_max - lat_min)) * (rows - 1)
    fx = ((lon - lon_min) / (lon_max - lon_min)) * (cols - 1)
    fy = max(0.0, min(rows - 1.0001, fy))
    fx = max(0.0, min(cols - 1.0001, fx))

    r0 = int(math.floor(fy))
    c0 = int(math.floor(fx))
    r1 = min(r0 + 1, rows - 1)
    c1 = min(c0 + 1, cols - 1)
    ty = fy - r0
    tx = fx - c0

    e00 = elevs[r0 * cols + c0]
    e01 = elevs[r0 * cols + c1]
    e10 = elevs[r1 * cols + c0]
    e11 = elevs[r1 * cols + c1]

    return (
        e00 * (1 - tx) * (1 - ty)
        + e01 * tx * (1 - ty)
        + e10 * (1 - tx) * ty
        + e11 * tx * ty
    )


def metric_to_latlon(x_east: float, y_north: float) -> tuple[float, float]:
    lat = LAT0 + y_north / METERS_PER_DEG_LAT
    lon = LON0 + x_east / METERS_PER_DEG_LON
    return lat, lon


def terrain_height_at_metric(dem_data: dict, x_east: float, y_north: float) -> float:
    """Relative terrain elevation (meters vs site datum 244.0m), leveled across Elevate's immediate parcel."""
    datum = float(dem_data["site_pin"]["elevation_m"])
    lat, lon = metric_to_latlon(x_east, y_north)

    city_elev = sample_dem_grid(dem_data["city_grid"], lat, lon)
    lg = dem_data["local_grid"]
    in_local = (
        lg["lat_min"] <= lat <= lg["lat_max"]
        and lg["lon_min"] <= lon <= lg["lon_max"]
    )
    if in_local:
        local_elev = sample_dem_grid(lg, lat, lon)
        # Smooth blend near local grid boundary
        dx_norm = abs(lon - (lg["lon_min"] + lg["lon_max"]) * 0.5) / ((lg["lon_max"] - lg["lon_min"]) * 0.5)
        dy_norm = abs(lat - (lg["lat_min"] + lg["lat_max"]) * 0.5) / ((lg["lat_max"] - lg["lat_min"]) * 0.5)
        edge = smoothstep(0.7, 1.0, max(dx_norm, dy_norm))
        elev = local_elev * (1.0 - edge) + city_elev * edge
    else:
        elev = city_elev

    delta = elev - datum
    # Flatten smoothly over Elevate's ~115m half-width so site podium sits cleanly at -0.35m datum
    box_dist = max(abs(x_east), abs(y_north))
    blend = smoothstep(115.0, 240.0, box_dist)
    return round(-0.35 * (1.0 - blend) + delta * blend, 2)


def infer_building_height(tags: dict, area_sqm: float, seed_id: int) -> tuple[float, str]:
    raw_h = tags.get("height")
    if raw_h:
        try:
            val = float(str(raw_h).replace("m", "").strip())
            if 2.0 <= val <= 250.0:
                return round(val, 1), "osm_height_tag"
        except ValueError:
            pass
    raw_lv = tags.get("building:levels")
    if raw_lv:
        try:
            lv = float(str(raw_lv).split(";")[0].strip())
            if 1.0 <= lv <= 70.0:
                return round(lv * 3.3, 1), "osm_levels_tag"
        except ValueError:
            pass

    btype = str(tags.get("building", "yes")).lower()
    hash_v = ((seed_id * 2654435761) % 1000) / 1000.0
    if btype in ("hotel", "office", "commercial"):
        return round(22.0 + hash_v * 28.0, 1), "schematic_osm_class"
    if btype in ("apartments", "residential") and area_sqm > 450:
        return round(26.0 + hash_v * 34.0, 1), "schematic_osm_class"
    if btype in ("school", "hospital", "university"):
        return round(12.0 + hash_v * 8.0, 1), "schematic_osm_class"
    if area_sqm > 1500:
        return round(28.0 + hash_v * 36.0, 1), "schematic_footprint_heuristic"
    if area_sqm > 500:
        return round(14.0 + hash_v * 14.0, 1), "schematic_footprint_heuristic"
    return round(7.5 + hash_v * 5.5, 1), "schematic_footprint_heuristic"


def extract_curated_landmarks(city_osm: dict, s59_osm: dict, dem_data: dict) -> list[dict]:
    """Curate verified, deduplicated OSM landmarks across city and Sector 59 scales."""
    candidates: list[dict] = []
    seen_names: set[str] = set()

    def add_candidate(name: str, category: str, lat: float, lon: float, osm_id: int, scale: str, subtitle: str) -> None:
        norm = name.strip().lower()
        if not norm or norm in seen_names:
            return
        x_east, y_north = latlon_to_metric(lat, lon)
        dist_m = math.hypot(x_east, y_north)
        y_elev = terrain_height_at_metric(dem_data, x_east, y_north)
        seen_names.add(norm)
        candidates.append(
            {
                "id": f"LM_{len(candidates) + 1:02d}",
                "name": name.strip(),
                "category": category,
                "subtitle": subtitle,
                "scale": scale,
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "positionThree": [x_east, round(y_elev + 12.0, 2), round(-y_north, 2)],
                "distanceKm": round(dist_m / 1000.0, 2),
                "osmId": osm_id,
                "provenance": "verified_osm_node_or_way",
            }
        )

    def elem_center(el: dict) -> tuple[float, float] | None:
        if "lat" in el and "lon" in el:
            return float(el["lat"]), float(el["lon"])
        geom = el.get("geometry")
        if geom:
            return (
                sum(float(p["lat"]) for p in geom) / len(geom),
                sum(float(p["lon"]) for p in geom) / len(geom),
            )
        bounds = el.get("bounds")
        if bounds:
            return (
                (float(bounds["minlat"]) + float(bounds["maxlat"])) * 0.5,
                (float(bounds["minlon"]) + float(bounds["maxlon"])) * 0.5,
            )
        return None

    # 1. City-scale highlights from osm_gurugram_city
    priority_hospitals = {
        "Fortis Memorial Research Institute / Fortis Vivekanand Hospital",
        "Artemis Health Institute",
        "Paras Hospital, Gurgaon",
        "CK Birla Hospital Gurgaon",
        "Max Hospital",
    }
    priority_stations = {
        "Sector 55–56",
        "Sector 54 Chowk",
        "Sector 53-54",
        "Sector 42-43",
        "DLF Phase 1",
        "Sikanderpur",
        "Millennium City Centre Gurugram",
    }
    for el in city_osm.get("elements", []):
        tags = el.get("tags", {})
        name = tags.get("name")
        center = elem_center(el)
        if not name or not center:
            continue
        lat, lon = center
        if tags.get("station") == "subway" and name in priority_stations:
            add_candidate(name, "transit", lat, lon, el["id"], "city", "Rapid Metro / Delhi Metro")
        elif tags.get("leisure") == "golf_course" and "DLF" in name:
            add_candidate(name, "recreation", lat, lon, el["id"], "city", "City Golf & Green Corridor")
        elif tags.get("leisure") == "nature_reserve":
            add_candidate(name, "ecology", lat, lon, el["id"], "city", "Aravalli Ecology Belt")
        elif tags.get("amenity") == "hospital" and name in priority_hospitals:
            short = "Fortis Memorial Research Institute" if "Fortis" in name else name
            add_candidate(short, "healthcare", lat, lon, el["id"], "city", "Major Gurugram Healthcare")
        elif tags.get("place") in ("suburb", "neighbourhood") and name in ("Sector 55", "Sector 56", "Sector 57", "DLF Phase 1"):
            add_candidate(name, "district", lat, lon, el["id"], "neighborhood", "Adjacent Gurugram Sector")

    # 2. Sector 59 immediate neighborhood highlights
    s59_priority_names = {
        "Golf Course Extension Road": ("corridor", "neighborhood", "Primary 60m Corridor North"),
        "Golf Course Road": ("corridor", "city", "Rapid Metro Commercial Spine"),
        "Samrat Nagbhatt Gurjar Road": ("corridor", "neighborhood", "Southern Sector Link"),
        "Maidawas Road": ("corridor", "neighborhood", "West Neighbourhood Collector"),
        "Capital Cyberscape": ("commerce", "neighborhood", "Commercial Tower · Sector 59"),
        "Digital Greens": ("commerce", "neighborhood", "Business Park · Sector 61"),
        "DoubleTree by Hilton Hotel Gurgaon - New Delhi NCR": ("commerce", "neighborhood", "Hospitality · Sector 56"),
    }
    for el in s59_osm.get("elements", []):
        tags = el.get("tags", {})
        name = tags.get("name")
        if not name or name not in s59_priority_names:
            continue
        center = elem_center(el)
        if not center:
            continue
        cat, scale, subtitle = s59_priority_names[name]
        display = "DoubleTree by Hilton" if "DoubleTree" in name else name
        add_candidate(display, cat, center[0], center[1], el["id"], scale, subtitle)

    candidates.sort(key=lambda c: c["distanceKm"])
    for idx, item in enumerate(candidates, start=1):
        item["id"] = f"LM_{idx:02d}"
    return candidates


def main() -> None:
    RESEARCH_DATA_DIR.mkdir(parents=True, exist_ok=True)
    WEBSITE_DATA_DIR.mkdir(parents=True, exist_ok=True)

    dem_data = json.loads((RAW_DIR / "dem_gurugram_grid.json").read_text(encoding="utf-8"))
    city_osm = json.loads((RAW_DIR / "osm_gurugram_city.json").read_text(encoding="utf-8"))
    s59_osm = json.loads((RAW_DIR / "osm_sector59_neighborhood.json").read_text(encoding="utf-8"))

    # Build terrain elevation vertices for Blender city & sector grids
    cg = dem_data["city_grid"]
    city_elev_rows = []
    for r, lat in enumerate(cg["lats"]):
        row_pts = []
        for c, lon in enumerate(cg["lons"]):
            xe, yn = latlon_to_metric(lat, lon)
            rel_z = terrain_height_at_metric(dem_data, xe, yn)
            row_pts.append([xe, yn, rel_z])
        city_elev_rows.append(row_pts)

    lg = dem_data["local_grid"]
    local_elev_rows = []
    for r, lat in enumerate(lg["lats"]):
        row_pts = []
        for c, lon in enumerate(lg["lons"]):
            xe, yn = latlon_to_metric(lat, lon)
            rel_z = terrain_height_at_metric(dem_data, xe, yn)
            row_pts.append([xe, yn, rel_z])
        local_elev_rows.append(row_pts)

    # Extract city scale highways, metro lines & major greens (13km scope)
    city_roads = []
    city_rails = []
    city_greens = []
    for el in city_osm.get("elements", []):
        geom = el.get("geometry")
        if not geom or len(geom) < 2:
            continue
        tags = el.get("tags", {})
        pts = [latlon_to_metric(float(p["lat"]), float(p["lon"])) for p in geom]
        if "highway" in tags:
            city_roads.append({"class": tags["highway"], "name": tags.get("name"), "pts": pts})
        elif "railway" in tags and tags["railway"] in ("subway", "light_rail", "rail"):
            city_rails.append({"class": tags["railway"], "name": tags.get("name"), "pts": pts})
        elif (
            tags.get("leisure") in ("golf_course", "park", "nature_reserve")
            or tags.get("natural") in ("wood", "water")
        ) and len(pts) >= 3:
            city_greens.append(
                {
                    "kind": tags.get("leisure") or tags.get("natural"),
                    "name": tags.get("name"),
                    "pts": pts,
                }
            )

    # Extract Sector 59 roads, buildings (excluding immediate Elevate site parcel) & greens
    s59_buildings = []
    s59_roads = []
    s59_greens = []
    tagged_height_count = 0
    for el in s59_osm.get("elements", []):
        geom = el.get("geometry")
        if not geom or len(geom) < 2:
            continue
        tags = el.get("tags", {})
        pts = [latlon_to_metric(float(p["lat"]), float(p["lon"])) for p in geom]
        # Strip duplicate closing vertex if equal
        if len(pts) > 3 and pts[0] == pts[-1]:
            pts = pts[:-1]

        if "building" in tags and len(pts) >= 3:
            cx, cy = centroid(pts)
            # Exclude Elevate parcel core rectangle so Blender/WebGL master model has zero overlap
            if abs(cx) < 105.0 and abs(cy) < 105.0:
                continue
            area = polygon_area(pts)
            if area < 12.0 or area > 45000.0:
                continue
            h_m, h_src = infer_building_height(tags, area, int(el["id"]))
            if h_src.startswith("osm_"):
                tagged_height_count += 1
            z_base = terrain_height_at_metric(dem_data, cx, cy)
            s59_buildings.append(
                {
                    "id": el["id"],
                    "pts": pts,
                    "heightM": h_m,
                    "baseZM": z_base,
                    "kind": tags.get("building", "yes"),
                    "heightSource": h_src,
                }
            )
        elif "highway" in tags:
            # Trim tiny segments strictly overlapping Elevate internal walkways
            pts_outside = [p for p in pts if not (abs(p[0]) < 84.0 and abs(p[1]) < 80.0)]
            if len(pts_outside) >= 2:
                s59_roads.append({"class": tags["highway"], "name": tags.get("name"), "pts": pts_outside})
        elif (
            tags.get("leisure") in ("park", "pitch", "golf_course")
            or tags.get("landuse") in ("forest", "grass", "meadow", "recreation_ground")
            or tags.get("natural") in ("wood", "water")
        ) and len(pts) >= 3:
            cx, cy = centroid(pts)
            if abs(cx) < 105.0 and abs(cy) < 105.0:
                continue
            z_base = terrain_height_at_metric(dem_data, cx, cy)
            s59_greens.append(
                {
                    "kind": tags.get("natural") or tags.get("leisure") or tags.get("landuse"),
                    "pts": pts,
                    "baseZM": z_base,
                }
            )

    landmarks = extract_curated_landmarks(city_osm, s59_osm, dem_data)

    # Elevate approximate boundary envelope enclosing HRERA A-01 site (7.782 acres / 153.76m North frontage)
    # Using metric Three.js [x, z]: North=-Z, South=+Z
    elevate_boundary_xz = [
        [-89.0, -84.0],
        [89.0, -90.0],
        [89.0, 92.0],
        [-89.0, 92.0],
    ]

    # Geometry cache for Blender procedural builder
    geom_cache = {
        "siteDatumM": dem_data["site_pin"]["elevation_m"],
        "cityGridRows": city_elev_rows,
        "localGridRows": local_elev_rows,
        "cityRoads": city_roads,
        "cityRails": city_rails,
        "cityGreens": city_greens,
        "s59Buildings": s59_buildings,
        "s59Roads": s59_roads,
        "s59Greens": s59_greens,
    }
    cache_path = RESEARCH_DATA_DIR / "geo-geometry-cache.json"
    cache_path.write_text(json.dumps(geom_cache), encoding="utf-8")

    # Compact verified geographic context for web UI & 3D telemetry
    web_context = {
        "schemaVersion": "1.0.0",
        "meta": {
            "centerLat": LAT0,
            "centerLon": LON0,
            "pinStatus": "third-party approximate pin; survey required",
            "siteDatumMetersAmsl": dem_data["site_pin"]["elevation_m"],
            "demMinMetersAmsl": min(cg["elevations_m"]),
            "demMaxMetersAmsl": max(cg["elevations_m"]),
            "attributions": [
                "© OpenStreetMap contributors (ODbL)",
                "Copernicus DEM GLO-90 via Open-Meteo",
            ],
            "provenanceSummary": (
                "City topography sampled from Copernicus DEM 90m; roads, metro corridors, green reserves "
                "and Sector 59 footprints extracted from OpenStreetMap Overpass. Surrounding building heights "
                f"combine {tagged_height_count} OSM height/level tags with deterministic footprint heuristics."
            ),
        },
        "counts": {
            "cityRoadWays": len(city_roads),
            "cityRailWays": len(city_rails),
            "cityGreenPolys": len(city_greens),
            "sector59Buildings": len(s59_buildings),
            "sector59OsmHeightTagged": tagged_height_count,
            "sector59Roads": len(s59_roads),
            "sector59GreenAndWaterPolys": len(s59_greens),
            "curatedLandmarks": len(landmarks),
        },
        "elevateParcel": {
            "sanctionedAcres": 7.782,
            "approvedSqm": 31494.482,
            "frontageMeters": 153.76,
            "sectorRoadMeters": 60.0,
            "serviceRoadMeters": 12.0,
            "westRastaMeters": 6.0,
            "boundaryEnvelopeXZ": elevate_boundary_xz,
            "provenance": "Schematic rectangular boundary enclosing HRERA A-01 site envelope; cadastral vertex survey pending",
        },
        "landmarks": landmarks,
    }

    out_text = json.dumps(web_context, indent=2, ensure_ascii=False) + "\n"
    (RESEARCH_DATA_DIR / "geo-context.json").write_text(out_text, encoding="utf-8")
    (WEBSITE_DATA_DIR / "geo-context.json").write_text(out_text, encoding="utf-8")

    print(
        json.dumps(
            {
                "geo_context_bytes": len(out_text),
                "cache_bytes": cache_path.stat().st_size,
                **web_context["counts"],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
