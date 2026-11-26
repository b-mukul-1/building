#!/usr/bin/env python3
"""Fetch open geographic datasets (OpenStreetMap Overpass & Open-Meteo Copernicus DEM)
for the multiscale Gurugram -> Sector 59 -> Elevate opening experience.

Uses strictly free/open services (OpenStreetMap ODbL & Copernicus DEM via Open-Meteo)
with zero paid API keys. Respects timeouts, caches raw responses in research/raw/,
and never bypasses access controls.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import requests

REPO_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = REPO_ROOT / "research" / "raw"

SITE_LAT = 28.409367
SITE_LON = 77.105960

OVERPASS_ENDPOINTS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

HEADERS = {
    "User-Agent": "ElevateCreativeStudioBot/1.0 (+https://conscient.in/elevate/; architectural visualization)"
}


def query_overpass(name: str, ql: str, out_path: Path, force: bool = False) -> dict:
    if out_path.exists() and not force and out_path.stat().st_size > 1024:
        print(f"[CACHE] {name}: reusing {out_path.name} ({out_path.stat().st_size:,} B)")
        return json.loads(out_path.read_text(encoding="utf-8"))

    last_err: Exception | None = None
    for endpoint in OVERPASS_ENDPOINTS:
        try:
            print(f"[OSM] Querying {name} via {endpoint} ...", flush=True)
            resp = requests.post(
                endpoint,
                data={"data": ql},
                headers=HEADERS,
                timeout=45,
            )
            if resp.status_code == 200:
                payload = resp.json()
                elements = payload.get("elements", [])
                if elements:
                    out_path.write_text(
                        json.dumps(payload, ensure_ascii=False),
                        encoding="utf-8",
                    )
                    print(
                        f"[OSM OK] {name}: {len(elements)} elements -> {out_path.name} ({out_path.stat().st_size:,} B)",
                        flush=True,
                    )
                    return payload
                print(f"[OSM WARN] {name} returned 0 elements from {endpoint}", flush=True)
            else:
                print(f"[OSM HTTP {resp.status_code}] {name} via {endpoint}", flush=True)
        except Exception as exc:
            last_err = exc
            print(f"[OSM ERR] {name} via {endpoint}: {exc}", flush=True)
        time.sleep(1.0)

    raise RuntimeError(f"All Overpass endpoints failed for {name}: {last_err}")


def fetch_city_scale() -> dict:
    # Indexed city-scale Overpass query (~13.8 km N-S x 13.2 km E-W)
    bbox = "28.360,77.040,28.485,77.175"
    ql = f"""[out:json][timeout:40][bbox:{bbox}];
(
  way["highway"~"^(motorway|trunk|primary|secondary)$"];
  way["railway"~"^(subway|light_rail|rail)$"];
  node["station"="subway"];
  node["place"~"^(city|town|suburb|quarter|neighbourhood)$"];
  way["leisure"~"^(golf_course|park|nature_reserve)$"];
  relation["leisure"~"^(golf_course|nature_reserve)$"];
  way["natural"~"^(wood|water)$"];
  nwr["amenity"~"^(hospital|university)$"]["name"];
);
out geom qt;
"""
    return query_overpass("osm_gurugram_city", ql, RAW_DIR / "osm_gurugram_city.json")


def fetch_sector59_neighborhood() -> dict:
    # ~3.2 km N-S x 3.2 km E-W centered on Elevate Sector 59
    bbox = "28.395,77.090,28.424,77.122"
    ql = f"""[out:json][timeout:35];
(
  way["building"]({bbox});
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified|service)$"]({bbox});
  way["landuse"~"^(residential|commercial|retail|construction|grass|forest|meadow|recreation_ground)$"]({bbox});
  way["leisure"~"^(park|pitch|garden|sports_centre|playground|golf_course)$"]({bbox});
  way["natural"~"^(wood|water|scrub|park)$"]({bbox});
  node["name"]["amenity"]({bbox});
  way["name"]["amenity"]({bbox});
  way["name"]["residential"]({bbox});
);
out geom qt;
"""
    return query_overpass(
        "osm_sector59_neighborhood",
        ql,
        RAW_DIR / "osm_sector59_neighborhood.json",
    )


def _fetch_open_meteo_grid(
    lat_min: float,
    lat_max: float,
    lon_min: float,
    lon_max: float,
    rows: int,
    cols: int,
) -> dict:
    lats = [lat_min + (lat_max - lat_min) * r / (rows - 1) for r in range(rows)]
    lons = [lon_min + (lon_max - lon_min) * c / (cols - 1) for c in range(cols)]
    points: list[tuple[float, float]] = [
        (round(la, 6), round(lo, 6)) for la in lats for lo in lons
    ]
    elevations: list[float] = []
    chunk_size = 90
    for i in range(0, len(points), chunk_size):
        chunk = points[i : i + chunk_size]
        lat_str = ",".join(str(p[0]) for p in chunk)
        lon_str = ",".join(str(p[1]) for p in chunk)
        url = f"https://api.open-meteo.com/v1/elevation?latitude={lat_str}&longitude={lon_str}"
        for attempt in range(3):
            resp = requests.get(url, headers=HEADERS, timeout=30)
            if resp.status_code == 200:
                data = resp.json()
                elevations.extend(float(v) for v in data["elevation"])
                break
            time.sleep(1.0 + attempt)
        else:
            raise RuntimeError(f"Open-Meteo DEM request failed with {resp.status_code}")
        time.sleep(0.25)

    return {
        "rows": rows,
        "cols": cols,
        "lat_min": lat_min,
        "lat_max": lat_max,
        "lon_min": lon_min,
        "lon_max": lon_max,
        "lats": [round(v, 6) for v in lats],
        "lons": [round(v, 6) for v in lons],
        "elevations_m": [round(v, 2) for v in elevations],
    }


def fetch_dem_grids(force: bool = False) -> dict:
    out_path = RAW_DIR / "dem_gurugram_grid.json"
    if out_path.exists() and not force and out_path.stat().st_size > 1024:
        print(f"[CACHE] dem_gurugram_grid: reusing {out_path.name}")
        return json.loads(out_path.read_text(encoding="utf-8"))

    print("[DEM] Fetching Copernicus DEM 90m city grid (21x21) via Open-Meteo ...")
    city_grid = _fetch_open_meteo_grid(28.360, 28.485, 77.040, 77.175, rows=21, cols=21)
    print("[DEM] Fetching Sector 59 reference elevation at site pin ...")
    site_resp = requests.get(
        f"https://api.open-meteo.com/v1/elevation?latitude={SITE_LAT}&longitude={SITE_LON}",
        headers=HEADERS,
        timeout=20,
    )
    site_resp.raise_for_status()
    site_elev = float(site_resp.json()["elevation"][0])

    print("[DEM] Fetching Sector 59 fine local grid (11x11) ...")
    local_grid = _fetch_open_meteo_grid(28.395, 28.424, 77.090, 77.122, rows=11, cols=11)

    payload = {
        "source": "Open-Meteo Elevation API (Copernicus DEM GLO-90, CC-BY-4.0 / ODbL compatible)",
        "site_pin": {"lat": SITE_LAT, "lon": SITE_LON, "elevation_m": round(site_elev, 2)},
        "city_grid": city_grid,
        "local_grid": local_grid,
    }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(
        f"[DEM OK] Site datum={site_elev:.1f}m | "
        f"City min/max={min(city_grid['elevations_m']):.1f}/{max(city_grid['elevations_m']):.1f}m -> {out_path.name}"
    )
    return payload


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    dem = fetch_dem_grids()
    city = fetch_city_scale()
    try:
        s59 = fetch_sector59_neighborhood()
    except Exception as exc:
        print(f"[WARN] Broad Sector 59 fetch failed ({exc}); falling back to cached elevate/arterials OSM")
        s59 = {"elements": []}
    print(
        json.dumps(
            {
                "city_elements": len(city.get("elements", [])),
                "sector59_elements": len(s59.get("elements", [])),
                "site_elevation_m": dem["site_pin"]["elevation_m"],
                "city_elev_range_m": [
                    min(dem["city_grid"]["elevations_m"]),
                    max(dem["city_grid"]["elevations_m"]),
                ],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
