"""Automated research data processor for Conscient x Hines Elevate, Sector 59, Gurugram.

Parses collected HRERA Phase I & II HTML records, OpenStreetMap Overpass responses,
and extracted OC/drawing/brochure metrics to produce validated, provenance-tagged
JSON datasets and architectural-validation.md.
"""

from __future__ import annotations

import hashlib
import json
import math
from datetime import datetime, timezone
from pathlib import Path
from bs4 import BeautifulSoup

REPO_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = REPO_ROOT / "research" / "raw"
HRERA_DOCS_DIR = REPO_ROOT / "research" / "documents" / "hrera"
RESEARCH_DATA_DIR = REPO_ROOT / "research" / "data"
RESEARCH_OSM_DIR = REPO_ROOT / "research" / "osm"
WEBSITE_DATA_DIR = REPO_ROOT / "website" / "data"


def sha256_or_none(path: Path) -> str | None:
    if path.is_file():
        return hashlib.sha256(path.read_bytes()).hexdigest()
    return None


def file_meta(rel_path: str) -> dict:
    p = REPO_ROOT / rel_path
    return {
        "localPath": rel_path,
        "exists": p.is_file(),
        "bytes": p.stat().st_size if p.is_file() else 0,
        "sha256": sha256_or_none(p),
    }


def extract_hrera_doc_links(html_path: Path) -> list[dict]:
    if not html_path.is_file():
        return []
    soup = BeautifulSoup(html_path.read_text(errors="ignore"), "html.parser")
    entries = []
    seen = set()
    for a in soup.find_all("a", href=True):
        url = a.get("href", "")
        if "view_uploaded_Document_open" not in url and "view_corrigendum" not in url:
            continue
        if url in seen:
            continue
        seen.add(url)
        tr = a.find_parent("tr")
        if tr:
            cells = [
                " ".join(td.get_text(" ", strip=True).split())
                for td in tr.find_all(["th", "td"], recursive=False)
            ]
            if not cells:
                cells = [" ".join(td.get_text(" ", strip=True).split()) for td in tr.find_all(["th", "td"])]
            title = " | ".join(c for c in cells if c and c.lower() != "view document")[:240]
        else:
            title = a.get_text(" ", strip=True)
        entries.append({"description": title, "url": url})
    return entries


def build_osm_geojson() -> dict:
    lat0, lon0 = 28.409367, 77.10596
    m_per_lat = 111132.92
    m_per_lon = 111412.84 * math.cos(math.radians(lat0))

    features = []
    named_roads = set()
    building_count = 0

    for fname, layer in [
        ("osm_sector59_elevate.json", "local_450m"),
        ("osm_sector59_arterials.json", "arterials_1200m"),
    ]:
        fpath = RAW_DIR / fname
        if not fpath.is_file():
            continue
        raw = json.loads(fpath.read_text(encoding="utf-8"))
        nodes = {e["id"]: (e["lon"], e["lat"]) for e in raw.get("elements", []) if e["type"] == "node"}
        for e in raw.get("elements", []):
            tags = e.get("tags", {})
            if e["type"] == "way":
                coords = [list(nodes[n]) for n in e.get("nodes", []) if n in nodes]
                if len(coords) < 2:
                    continue
                is_closed = coords[0] == coords[-1] and len(coords) >= 4 and "building" in tags
                if "building" in tags:
                    building_count += 1
                if tags.get("name") and "highway" in tags:
                    named_roads.add(tags["name"])
                geom = (
                    {"type": "Polygon", "coordinates": [coords]}
                    if is_closed
                    else {"type": "LineString", "coordinates": coords}
                )
                features.append(
                    {
                        "type": "Feature",
                        "id": f"way/{e['id']}",
                        "properties": {**tags, "layer": layer},
                        "geometry": geom,
                    }
                )
            elif e["type"] == "node" and tags.get("name"):
                features.append(
                    {
                        "type": "Feature",
                        "id": f"node/{e['id']}",
                        "properties": {**tags, "layer": layer},
                        "geometry": {"type": "Point", "coordinates": [e["lon"], e["lat"]]},
                    }
                )

    geojson = {
        "type": "FeatureCollection",
        "attribution": "© OpenStreetMap contributors (ODbL)",
        "centerPin": {"latitude": lat0, "longitude": lon0, "status": "approximate_third_party_pin"},
        "metersPerDegree": {"lat": m_per_lat, "lon": round(m_per_lon, 2)},
        "features": features,
    }
    RESEARCH_OSM_DIR.mkdir(parents=True, exist_ok=True)
    (RESEARCH_OSM_DIR / "sector59_context.geojson").write_text(
        json.dumps(geojson, indent=2) + "\n", encoding="utf-8"
    )
    return {
        "featureCount": len(features),
        "buildingWayCount": building_count,
        "namedArterialRoads": sorted(named_roads),
    }


def main() -> None:
    RESEARCH_DATA_DIR.mkdir(parents=True, exist_ok=True)
    WEBSITE_DATA_DIR.mkdir(parents=True, exist_ok=True)

    osm_summary = build_osm_geojson()
    hrera_307_docs = extract_hrera_doc_links(RAW_DIR / "hrera_307.html")
    hrera_1395_docs = extract_hrera_doc_links(RAW_DIR / "hrera_1395.html")

    project_json = {
        "name": "Conscient × Hines Elevate",
        "sector": "59, Gurugram",
        "status": "Delivered per Elevate Homes & DTCP Occupation Certificates (2024–2025)",
        "residences": 556,
        "serviceUnits": 60,
        "ewsUnits": 98,
        "marketedAcres": 7.78,
        "approvedSiteAcres": 7.782,
        "approvedSiteSqm": 31494.482,
        "farCalculationAcres": 13.118,
        "parentColonyAcres": 34.175,
        "licenses": [
            {"number": "16 of 2008", "date": "2008-01-31", "acres": 11.90},
            {"number": "28 of 2008", "date": "2008-02-17", "acres": 4.725},
            {"number": "44 of 2011", "date": "2011-05-13"},
        ],
        "architects": {
            "designArchitect": "Ricardo Bofill Taller de Arquitectura (RBTA)",
            "executiveArchitect": "Arcop Associates Pvt. Ltd. (Labib Alam, Harshit Parashar)",
            "structureEngineerPhase1OC": "Ravi Shankar",
            "supervisingEngineerPhase2OC": "Kafeel Ahmed",
        },
        "developers": {
            "brandPartners": ["Conscient Infrastructure Pvt. Ltd.", "Hines (Investment Manager)"],
            "propertyManager": "Elevate Homes",
            "hreraApplicantAndLicensees": "Heritage Max Realtech Pvt. Ltd., Hi Energy Realtors/Realtech Pvt. Ltd. & others C/o Buzz Hotels Pvt. Ltd.",
        },
        "location": {
            "latitude": 28.409367,
            "longitude": 77.10596,
            "status": "third-party approximate pin; survey required",
            "frontageMeters": 153.76,
            "sectorRoadMeters": 60.0,
            "serviceRoadMeters": 12.0,
            "westBoundary": "2-karam wide revenue rasta (6.0 m road on north-west/west flank)",
            "osmNamedArterialsNearby": osm_summary["namedArterialRoads"],
        },
        "siteOrientation": {
            "provenance": "verified_fact",
            "source": "HRERA Drawing A-01 (10.10.2018 / 15.01.2019) & Brochure Master Plan Compass",
            "roadFrontageDirection": "North / North-North-West (-Z in Y-up site model)",
            "courtyardAxis": "North-South between Community Building (North) and Tower C (South)",
            "note": "Real-world site coordinates orient 60m Sector Road + 12m Service Road along North (-Z), Towers E & A on North flanks, Towers D & B on Mid flanks, and Tower C at South end.",
        },
        "towers": [
            {
                "id": "A",
                "phase": 1,
                "topRecordedFloor": 31,
                "units": 120,
                "schematicPosition": [34, -40],
                "typicalSlots": ["3B", "3C", "3C", "3A"],
                "upperWingSlots": ["3C", "3A"],
                "steppedSetbackFloor": 29,
                "slotSource": "Historical brochure typical plan reading order; stepped S+29/S+31 wings match 29x4 + 2x2 = 120 units",
                "oc": "2024-02-08",
            },
            {
                "id": "B",
                "phase": 1,
                "topRecordedFloor": 33,
                "units": 128,
                "schematicPosition": [34, 18],
                "typicalSlots": ["3A", "3B", "3B", "3C"],
                "upperWingSlots": ["3B", "3C"],
                "steppedSetbackFloor": 31,
                "slotSource": "Historical brochure typical plan reading order; stepped S+31/S+33 wings match 31x4 + 2x2 = 128 units",
                "oc": "2024-02-08",
            },
            {
                "id": "C",
                "phase": 1,
                "topRecordedFloor": 30,
                "units": 60,
                "schematicPosition": [0, 58],
                "typicalSlots": ["4", "4"],
                "upperWingSlots": None,
                "steppedSetbackFloor": None,
                "slotSource": "Historical brochure typical plan reading order; 30x2 = 60 main units (+ 60 service units)",
                "oc": "2024-02-08",
            },
            {
                "id": "D",
                "phase": 2,
                "topRecordedFloor": 33,
                "units": 128,
                "schematicPosition": [-34, 18],
                "typicalSlots": ["3C", "3B", "3B", "3A"],
                "upperWingSlots": ["3C", "3B"],
                "steppedSetbackFloor": 31,
                "slotSource": "HRERA Drawing A-32 (10.10.2018) & Phase II Form REP-I count (31x3A + 64x3B + 33x3C = 128); individual flat IDs unresolved",
                "drawingGroups": ["ground", "1–21", "22–31", "32–33", "terrace"],
                "oc": "2025-05-08",
            },
            {
                "id": "E",
                "phase": 2,
                "topRecordedFloor": 31,
                "units": 120,
                "schematicPosition": [-34, -40],
                "typicalSlots": ["3B", "3C", "3C", "3A"],
                "upperWingSlots": ["3C", "3A"],
                "steppedSetbackFloor": 29,
                "slotSource": "HRERA Drawings A-40/A-41 (10.10.2018) & Phase II Form REP-I count (31x3A + 29x3B + 60x3C = 120); individual flat IDs unresolved",
                "drawingGroups": ["ground", "1–21", "22–30", "31", "terrace"],
                "oc": "2025-05-08",
            },
        ],
        "layouts": [
            {"id": "3A", "name": "3 BHK", "superSqft": 2095, "carpetSqft": 1159, "balconySqft": 222},
            {"id": "3B", "name": "3 BHK + powder", "superSqft": 2295, "carpetSqft": 1274, "balconySqft": 230},
            {"id": "3C", "name": "3 BHK + lounge", "superSqft": 2595, "carpetSqft": 1432, "balconySqft": 303},
            {"id": "4", "name": "4 BHK", "superSqft": 3395, "carpetSqft": 1855, "balconySqft": 392},
        ],
        "layoutStatus": "Towers A/B/C from brochure mirror; Towers D/E layout mix reconciled from HRERA Drawings A-32/A-40/A-41 & Form REP-I. Individual flat numbers & final as-built alterations remain unresolved.",
        "sources": {
            "developer": "https://conscient.in/elevate/",
            "manager": "https://elevatehomes.co.in/projects-elevate/",
            "phase1": "https://haryanarera.gov.in/view_project/project_preview_open/307",
            "phase2": "https://haryanarera.gov.in/view_project/project_preview_open/1395",
            "oc1": "https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTMwNw==",
            "oc2": "https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTU0Mw==",
            "commercialOC": "https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTY5NA==",
            "brochure": "https://media.reratracker.com/hrera/UkVSQS1HUkctMTIwLTIwMTg%3D/1762939320917_Conscient-Hines-Elevate-Brochure.pdf",
            "approximatePin": "https://reratracker.com/conscient-elevate-hines-phase-2-in-sector-59-gurgaon-by-conscient-rtid3636",
        },
    }

    def build_floor_schedule(
        max_floor: int,
        setback_floor: int | None,
        full_slots: list[str],
        upper_slots: list[str] | None,
        refuge_floors: list[int],
    ) -> list[dict]:
        schedule = [
            {
                "level": 0,
                "label": "Stilt / Ground Floor",
                "kind": "non_residential_stilt",
                "elevationMeters": 1.0,
                "unitsOnFloor": 0,
                "slots": [],
                "notes": "Service floor transition at +5.65 m; pedestrian arcade & stilt columns",
            }
        ]
        for lvl in range(1, max_floor + 1):
            elev = round(9.0 + (lvl - 1) * 3.35, 2)
            in_upper = setback_floor is not None and lvl > setback_floor
            slots = upper_slots if (in_upper and upper_slots) else full_slots
            schedule.append(
                {
                    "level": lvl,
                    "label": f"Floor {lvl:02d}" + (" (Refuge Terrace)" if lvl in refuge_floors else ""),
                    "kind": "residential_refuge" if lvl in refuge_floors else "residential",
                    "elevationMeters": elev,
                    "floorToFloorMeters": 3.35,
                    "unitsOnFloor": len(slots),
                    "slots": slots,
                    "steppedSetback": in_upper,
                }
            )
        return schedule

    towers_json = {
        "schemaVersion": "1.1.0",
        "provenanceSummary": {
            "verified_fact": "OC dates, dwelling counts, FAR, ground coverage, vertical datum (+1.0m ground, +5.65m service, +9.0m 1st floor, +3.35m typical floor-to-floor, D/E CAD heights, D/E A-32/A-40/A-41 drawings).",
            "historical_brochure": "Tower A/B/C typical unit arrangements and brochure finishes.",
            "approximate_geometry": "Meter-scale schematic site positions & stepped wing footprints calibrated to HRERA A-01 proportions (not survey DWG coordinates).",
            "unresolved": "Official flat numbering per floor, Phase I A/B/C 2018-10-10 individual CAD sheets (HRERA 307 uploaded only 2017 8-tower concept set), and as-built post-OC variation drawings.",
        },
        "verticalDatumMeters": {
            "provenance": "verified_fact",
            "source": "HRERA Drawings A-38 (Tower D Sections) & A-43 (Tower E Elevations)",
            "basement2": -8.25,
            "basement1": -4.25,
            "extRoad": 0.0,
            "groundFloor": 1.0,
            "beamLevel": 3.4,
            "serviceFloor": 5.65,
            "firstFloor": 9.0,
            "typicalFloorHeight": 3.35,
        },
        "facadeAndCoreSpecs": {
            "provenance": "verified_fact",
            "sources": ["HRERA Form REP-I (307 & 1395)", "HRERA A-32/A-40/A-43", "Brochure p.31"],
            "externalWalls": "200 mm AAC blocks",
            "internalWalls": "100 mm AAC blocks",
            "balconyWidthMm": 1800,
            "railingHeightMm": 1200,
            "glazing": "UPVC frames with energy-efficient double glazing in habitable areas; clear/tinted glass; 2600 mm (8'6\") opening height per brochure",
            "screening": "Vertical GRC Jaali screens on utility & shaft recesses (min 0.5–3.5 sqm); stone cladding at stilt/arcade podium",
            "elevatorsPerHighRiseTower": {
                "passengerLifts": 4,
                "serviceFiremanLifts": 1,
                "speedMetersPerSec": 2.5,
                "passengerShaftMm": "2200 x 2400 / 2400 x 2200",
                "serviceShaftMm": "3100 x 2300",
                "corridorWidthMm": 1300,
                "liftLobbyWidthMm": 1850,
            },
        },
        "towers": [
            {
                "id": "A",
                "phase": 1,
                "ocMemo": "ZP-409-Vol-II/JD(RA)/2024/4825",
                "ocDate": "2024-02-08",
                "unitsSanctioned": 120,
                "unitsAchieved": 120,
                "configurationLabel": "S+31 (Stepped wings: S+29 & S+31)",
                "groundCoverageSqm": 967.088,
                "farSanctionedSqm": 19090.73,
                "farAchievedSqm": 19093.075,
                "stiltNonFarSqm": 785.999,
                "courtyardSeparationMeters": {"toTowerB": 28.8},
                "sitePlacement": {"metersFromCenter": [32.0, -42.0], "quadrant": "North-East", "provenance": "approximate_geometry"},
                "unitMix": {"provenance": "historical_brochure_and_A01_reconciled", "counts": {"3A": 31, "3B": 29, "3C": 60}},
                "floorSchedule": build_floor_schedule(31, 29, ["3B", "3C", "3C", "3A"], ["3C", "3A"], [17]),
                "unresolved": ["Signed 2018-10-10 Tower A CAD sheets not uploaded individually on HRERA 307", "Official flat unit numbers"],
            },
            {
                "id": "B",
                "phase": 1,
                "ocMemo": "ZP-409-Vol-II/JD(RA)/2024/4825",
                "ocDate": "2024-02-08",
                "unitsSanctioned": 128,
                "unitsAchieved": 128,
                "configurationLabel": "S+33 (Stepped wings: S+31 & S+33)",
                "groundCoverageSqm": 973.863,
                "farSanctionedSqm": 19905.402,
                "farAchievedSqm": 19907.742,
                "stiltNonFarSqm": 793.201,
                "courtyardSeparationMeters": {"toTowerA": 28.8},
                "sitePlacement": {"metersFromCenter": [32.0, 18.0], "quadrant": "South-East", "provenance": "approximate_geometry"},
                "unitMix": {"provenance": "historical_brochure_and_A01_reconciled", "counts": {"3A": 31, "3B": 64, "3C": 33}},
                "floorSchedule": build_floor_schedule(33, 31, ["3A", "3B", "3B", "3C"], ["3B", "3C"], [17, 25]),
                "unresolved": ["Signed 2018-10-10 Tower B CAD sheets not uploaded individually on HRERA 307", "Official flat unit numbers"],
            },
            {
                "id": "C",
                "phase": 1,
                "ocMemo": "ZP-409-Vol-II/JD(RA)/2024/4825",
                "ocDate": "2024-02-08",
                "unitsSanctioned": 60,
                "unitsAchieved": 60,
                "serviceUnits": 60,
                "configurationLabel": "S+30 (Twin-wing 4 BHK block)",
                "groundCoverageSqm": 744.387,
                "footprintMm": {"width": 38850, "depth": 27155},
                "farSanctionedSqm": 12796.72,
                "farAchievedSqm": 12796.72,
                "stiltNonFarSqm": 643.396,
                "sitePlacement": {"metersFromCenter": [0.0, 56.0], "quadrant": "South-Center", "provenance": "approximate_geometry"},
                "unitMix": {"provenance": "verified_fact", "counts": {"4": 60}},
                "floorSchedule": build_floor_schedule(30, None, ["4", "4"], None, [17, 25]),
                "unresolved": ["Signed 2018-10-10 Tower C CAD sheets not uploaded individually on HRERA 307", "Official flat unit numbers"],
            },
            {
                "id": "D",
                "phase": 2,
                "ocMemo": "ZP-409-II/PA(DK)/2025/17048",
                "ocDate": "2025-05-08",
                "unitsSanctioned": 128,
                "unitsAchieved": 128,
                "configurationLabel": "S+33 (Stepped wings: S+31 & S+33)",
                "groundCoverageSqm": 973.863,
                "farSanctionedSqm": 19905.402,
                "farAchievedSqm": 19907.742,
                "mumtyMachineNonFarSqm": 119.40,
                "heightsMeters": {
                    "topResidentialFloor33": 116.20,
                    "terraceMumty": 119.55,
                    "machineRoom": 122.55,
                    "waterTank": 125.55,
                    "topOfWaterTank": 128.55,
                },
                "refugeFloors": [
                    {"floor": 17, "areaSqm": 31.456, "source": "HRERA A-32"},
                    {"floor": 25, "source": "HRERA A-33"},
                ],
                "courtyardSeparationMeters": {"toTowerE": 28.8},
                "sitePlacement": {"metersFromCenter": [-32.0, 18.0], "quadrant": "South-West", "provenance": "approximate_geometry"},
                "unitMix": {"provenance": "verified_fact", "source": "HRERA 1395 Form REP-I & Drawings A-32/A-33/A-34", "counts": {"3A": 31, "3B": 64, "3C": 33}},
                "floorSchedule": build_floor_schedule(33, 31, ["3C", "3B", "3B", "3A"], ["3C", "3B"], [17, 25]),
                "unresolved": ["Official marketing/allotment flat unit numbers", "Post-OC minor internal variation schedule"],
            },
            {
                "id": "E",
                "phase": 2,
                "ocMemo": "ZP-409-II/PA(DK)/2025/17048",
                "ocDate": "2025-05-08",
                "unitsSanctioned": 120,
                "unitsAchieved": 120,
                "configurationLabel": "S+31 (Stepped wings: S+29 & S+31)",
                "groundCoverageSqm": 967.088,
                "farSanctionedSqm": 19090.73,
                "farAchievedSqm": 19093.07,
                "mumtyMachineNonFarSqm": 121.136,
                "heightsMeters": {
                    "topResidentialFloor31": 109.50,
                    "terraceMumty": 112.85,
                    "machineRoom": 115.85,
                    "waterTank": 118.85,
                    "topOfWaterTank": 121.85,
                },
                "refugeFloors": [
                    {"floor": 17, "areaSqm": 32.062, "source": "HRERA A-40"},
                ],
                "courtyardSeparationMeters": {"toTowerD": 28.8},
                "sitePlacement": {"metersFromCenter": [-32.0, -42.0], "quadrant": "North-West", "provenance": "approximate_geometry"},
                "unitMix": {"provenance": "verified_fact", "source": "HRERA 1395 Form REP-I & Drawings A-40/A-41", "counts": {"3A": 31, "3B": 29, "3C": 60}},
                "floorSchedule": build_floor_schedule(31, 29, ["3B", "3C", "3C", "3A"], ["3C", "3A"], [17]),
                "unresolved": ["Official marketing/allotment flat unit numbers", "Post-OC minor internal variation schedule"],
            },
        ],
        "ancillaryBlocks": [
            {
                "id": "EWS",
                "floors": "S+6",
                "units": 98,
                "groundCoverageSqm": 489.064,
                "farSqm": 2642.119,
                "nonFarSqm": 396.208,
                "ocDate": "2024-02-08",
                "sitePlacement": "South-West / West corner accessed from 6m revenue rasta",
            },
            {
                "id": "COMMUNITY",
                "floors": "G+1",
                "footprintMm": {"width": 21200, "depth": 39300},
                "groundCoverageSqm": 928.355,
                "farSqm": 983.135,
                "ocDate": "2024-02-08",
            },
            {
                "id": "COMMERCIAL",
                "floors": "G+1",
                "groundCoverageSqm": 524.020,
                "farSanctionedSqm": 438.185,
                "farAchievedSqm": 443.075,
                "ocDate": "2025-12-09",
            },
        ],
    }

    layouts_json = {
        "schemaVersion": "1.1.0",
        "provenanceNote": "Areas & carpet sqm match HRERA Form REP-I & brochure; room-by-room millimeter dimensions for 3A/3B/3C are verified against HRERA Drawings A-32 & A-40; Type 4 room dimensions are sourced from brochure plate p.30 (indicative, not to scale).",
        "layouts": [
            {
                "id": "3A",
                "name": "3 BHK",
                "provenance": "historical_brochure_and_hrera_cad",
                "areas": {
                    "superSqft": 2095,
                    "superSqm": 194.63,
                    "carpetSqft": 1159,
                    "carpetSqm": 107.68,
                    "balconySqft": 222,
                    "balconySqm": 20.63,
                },
                "exposureAndFeatures": [
                    "3 bedrooms + 3 attached/common toilets",
                    "Utility balcony (4'3\" wide) + domestic staff WC",
                    "Continuous living/dining balcony (5'11\" / 1800 mm wide)",
                ],
                "rooms": [
                    {"name": "Living & Dining", "imperial": "12'4\" x 21'0\"", "metricMm": "3750 x 6400", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Bedroom", "imperial": "11'2\" x 14'5\"", "metricMm": "3400 x 4400", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Closet", "imperial": "5'5\" x 8'4\"", "metricMm": "1650 x 2550", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Toilet", "imperial": "5'10\" x 8'0\"", "metricMm": "1775 x 2450", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 2", "imperial": "14'10\" x 10'10\"", "metricMm": "4525 x 3300", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 2 Toilet", "imperial": "5'0\" x 7'11\"", "metricMm": "1525 x 2425", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 3", "imperial": "12'0\" x 10'3\"", "metricMm": "3650 x 3125", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 3 Toilet", "imperial": "4'11\" x 7'11\"", "metricMm": "1500 x 2425", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Kitchen", "imperial": "13'1\" x 8'0\"", "metricMm": "4000 x 2450", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Utility", "imperial": "6'7\" x 6'3\"", "metricMm": "2000 x 1900", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Utility WC", "imperial": "2'11\" x 6'3\"", "metricMm": "1000 x 1600", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Balcony", "imperial": "5'11\" wide", "metricMm": "1800 wide"},
                    {"name": "Utility Balcony", "imperial": "4'3\" wide", "metricMm": "1300 wide"},
                    {"name": "Foyer", "imperial": "4'7\" wide", "metricMm": "1400 wide"},
                ],
            },
            {
                "id": "3B",
                "name": "3 BHK + Powder",
                "provenance": "historical_brochure_and_hrera_cad",
                "areas": {
                    "superSqft": 2295,
                    "superSqm": 213.21,
                    "carpetSqft": 1274,
                    "carpetSqm": 118.33,
                    "balconySqft": 230,
                    "balconySqm": 21.32,
                },
                "exposureAndFeatures": [
                    "Three-side open corner living room",
                    "Wrap-around L-shaped main balcony (5'11\" / 1800 mm wide)",
                    "Dedicated powder room + dual resident/service entrance",
                ],
                "rooms": [
                    {"name": "Living & Dining", "imperial": "12'8\" x 21'10\"", "metricMm": "3850 x 6650", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Bedroom", "imperial": "12'0\" x 15'9\"", "metricMm": "3650 x 4800", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Closet", "imperial": "5'7\" x 8'4\"", "metricMm": "1710 x 2550", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Toilet", "imperial": "6'6\" x 8'0\"", "metricMm": "1990 x 2450", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 2", "imperial": "14'10\" x 10'10\"", "metricMm": "4525 x 3300", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 2 Toilet", "imperial": "5'0\" x 8'1\"", "metricMm": "1525 x 2475", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 3", "imperial": "12'4\" x 11'3\"", "metricMm": "3750 x 3425", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 3 Toilet", "imperial": "4'11\" x 8'1\"", "metricMm": "1500 x 2475", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Powder Room", "imperial": "3'7\" x 6'11\"", "metricMm": "1100 x 2100", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Kitchen", "imperial": "14'1\" x 8'0\"", "metricMm": "4300 x 2430", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Utility", "imperial": "6'3\" x 6'11\"", "metricMm": "1900 x 2100", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Utility WC", "imperial": "3'3\" x 5'3\"", "metricMm": "1000 x 1600", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Balcony (L-shaped)", "imperial": "5'11\" wide", "metricMm": "1800 wide"},
                    {"name": "Utility Balcony", "imperial": "4'3\" wide", "metricMm": "1300 wide"},
                    {"name": "Foyer", "imperial": "4'7\" wide", "metricMm": "1400 wide"},
                ],
            },
            {
                "id": "3C",
                "name": "3 BHK + Lounge",
                "provenance": "historical_brochure_and_hrera_cad",
                "areas": {
                    "superSqft": 2595,
                    "superSqm": 241.08,
                    "carpetSqft": 1432,
                    "carpetSqm": 133.03,
                    "balconySqft": 303,
                    "balconySqm": 28.13,
                },
                "exposureAndFeatures": [
                    "Primary pilot apartment for Phase 1 interior visualization",
                    "Dedicated family lounge / study opening onto L-shaped balcony",
                    "Three-side open layout with dual resident & service lobby access",
                ],
                "rooms": [
                    {"name": "Living & Dining", "imperial": "13'3\" x 23'9\"", "metricMm": "4030 x 7255", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Family Lounge / Study", "imperial": "9'5\" x 8'0\"", "metricMm": "2870 x 2450 (E) / 2670 x 2400 (D)", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Bedroom", "imperial": "12'0\" x 16'5\"", "metricMm": "3650 x 5000", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Closet", "imperial": "5'7\" x 9'4\"", "metricMm": "1710 x 2850 / 2650", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Master Toilet", "imperial": "6'6\" x 9'0\"", "metricMm": "1990 x 2750", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 2", "imperial": "15'1\" x 11'2\"", "metricMm": "4595 x 3400", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 2 Toilet", "imperial": "5'0\" x 8'1\"", "metricMm": "1525 x 2475", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 3", "imperial": "13'1\" x 11'3\"", "metricMm": "4000 x 3425", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Bedroom 3 Toilet", "imperial": "4'11\" x 8'1\"", "metricMm": "1500 x 2475", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Powder Room", "imperial": "3'7\" x 6'11\"", "metricMm": "1100 x 2100", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Kitchen", "imperial": "14'1\" x 8'4\"", "metricMm": "4300 x 2525", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Utility", "imperial": "6'3\" x 6'11\"", "metricMm": "1900 x 2100", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Utility WC", "imperial": "3'3\" x 5'3\"", "metricMm": "1000 x 1600", "metricSource": "HRERA A-32/A-40"},
                    {"name": "Balcony (L-shaped)", "imperial": "5'11\" wide", "metricMm": "1800 wide"},
                    {"name": "Utility Balcony", "imperial": "4'3\" wide", "metricMm": "1300 wide"},
                    {"name": "Foyer", "imperial": "4'7\" wide", "metricMm": "1400 wide"},
                ],
            },
            {
                "id": "4",
                "name": "4 BHK",
                "provenance": "historical_brochure",
                "areas": {
                    "superSqft": 3395,
                    "superSqm": 315.40,
                    "carpetSqft": 1855,
                    "carpetSqm": 172.37,
                    "balconySqft": 392,
                    "balconySqm": 36.45,
                },
                "exposureAndFeatures": [
                    "Exclusive to Tower C (2 apartments per floor)",
                    "Includes separate servant quarter + bath + WC (60 service units total in OC/A-01)",
                    "49'3\" front panoramic deck overlooking central water spine + rear 18'10\" balcony",
                ],
                "rooms": [
                    {"name": "Living Room", "imperial": "15'9\" x 19'10\""},
                    {"name": "Dining Room", "imperial": "9'7\" x 12'9\""},
                    {"name": "Foyer", "imperial": "12'11\" x 6'5\""},
                    {"name": "Master Bedroom", "imperial": "12'8\" x 15'5\""},
                    {"name": "Master Closet", "imperial": "7'0\" x 7'5\""},
                    {"name": "Master Toilet", "imperial": "7'0\" x 12'2\""},
                    {"name": "Bedroom 2", "imperial": "11'2\" x 12'9\""},
                    {"name": "Bedroom 2 Toilet", "imperial": "5'7\" x 7'1\""},
                    {"name": "Bedroom 3", "imperial": "11'2\" x 12'9\""},
                    {"name": "Bedroom 3 Toilet", "imperial": "5'7\" x 7'1\""},
                    {"name": "Bedroom 4", "imperial": "11'1\" x 13'1\""},
                    {"name": "Bedroom 4 Toilet", "imperial": "6'1\" x 8'2\""},
                    {"name": "Powder Room", "imperial": "5'9\" x 4'4\""},
                    {"name": "Kitchen", "imperial": "8'6\" x 12'9\""},
                    {"name": "Servant Room", "imperial": "10'8\" x 11'9\""},
                    {"name": "Servant Bath / WC", "imperial": "3'11\" x 5'11\" + 2'11\" x 3'9\""},
                    {"name": "Main Balcony", "imperial": "49'3\" x 5'11\""},
                    {"name": "Rear Balcony", "imperial": "18'10\" x 5'5\""},
                ],
                "unresolved": ["Signed 2018-10-10 Tower C CAD millimeter drawing not uploaded individually on HRERA 307"],
            },
        ],
        "brochureSpecifications": {
            "provenance": "historical_brochure",
            "note": "Brochure p.31 specifications upgrade base HRERA REP-I minimum tile/paint specs; subject to Agreement for Sale.",
            "livingDining": "Imported marble floor, acrylic emulsion on POP/gypsum walls & false ceiling",
            "bedrooms": "Laminated wooden flooring, acrylic emulsion walls & false ceiling",
            "kitchen": "Marble/premium tile floor, marble/granite/synthetic stone counters, modular kitchen with hob & chimney",
            "glazing": "Energy-efficient double glass (tinted/reflective/clear) with UPVC frames in habitable rooms",
            "hvacAndMep": "VRV air-conditioning, FRLSH wiring, 2-chute segregated garbage system, 2.5 m/s high-speed lifts",
        },
    }

    amenities_json = {
        "schemaVersion": "1.0.0",
        "siteMetrics": {
            "provenance": "verified_fact",
            "source": "HRERA Drawing A-01 Area Chart",
            "approvedSiteAreaSqm": 31494.482,
            "proposedGroundCoverageSqm": 6993.941,
            "groundCoveragePct": 22.207,
            "proposedGreenAreaSqm": 5537.929,
            "greenAreaPct": 17.58,
            "basementNonFarSqm": 34244.486,
            "parkingRequiredEcs": 834,
            "parkingProvidedEcs": 1118,
            "parkingBreakdown": {"openEcs": 34, "stiltEcs": 14, "basementTotalEcs": 1070, "mechanicalSlotsIncluded": 669, "ewsReservedEcs": 56},
            "sustainability": "4-Star GRIHA pre-certified (additional 12% FAR = 3,779.338 sqm); rainwater harvesting; solar power",
        },
        "masterPlanFeatures": [
            {"legendNo": 1, "name": "Entry Gate & Access Control", "zone": "North (60m/12m Sector Road)"},
            {"legendNo": 2, "name": "Exit Gate", "zone": "North (60m/12m Sector Road)"},
            {"legendNo": 3, "name": "Basement Drop-Off Ramps", "zone": "North-East & North-West flanks (1:10 slope)"},
            {"legendNo": 4, "name": "Service Ramp to B2 Loading Docks", "zone": "North-East flank"},
            {"legendNo": 5, "name": "Rotonda Drop-Off & Arrival Court", "zone": "North-Center"},
            {"legendNo": 6, "name": "Social Club (Community Building G+1)", "zone": "North-Center", "verifiedAreaSqm": 928.355, "farSqm": 983.135},
            {"legendNo": 7, "name": "Central Water Spine", "zone": "Center Courtyard", "lengthMeters": 47.945},
            {"legendNo": 8, "name": "Cascading Waterfall", "zone": "Center Courtyard"},
            {"legendNo": 9, "name": "Active Club & Swimming Pools (Resort, Lap & Kids)", "zone": "South-Center Courtyard", "poolWidthMeters": 15.0, "poolLengthMeters": 25.4},
            {"legendNo": 10, "name": "Inward-Looking Stone-Clad Pedestrian Arcade", "zone": "Continuous courtyard link", "verifiedGroundSqm": 297.030},
            {"legendNo": 11, "name": "Perimeter Jogging / Walking Track", "zone": "Outer landscape loop"},
            {"legendNo": 12, "name": "Flood-Lit Football Field", "zone": "South-East corner"},
            {"legendNo": 13, "name": "Tennis Court", "zone": "South-East corner"},
            {"legendNo": 14, "name": "Kid's Play Area", "zone": "East of Tower A"},
            {"legendNo": 15, "name": "Pet Park", "zone": "North-West of Tower E"},
            {"legendNo": 16, "name": "Winter Garden & Green Canopy", "zone": "Central & perimeter landscape"},
            {"legendNo": 17, "name": "Amphitheatre", "zone": "East of Swimming Pool"},
            {"legendNo": 18, "name": "Separate EWS Entry / Exit", "zone": "West (6m revenue rasta)"},
            {"legendNo": 19, "name": "Social Housing (EWS S+6, 98 units)", "zone": "South-West / West flank", "verifiedFarSqm": 2642.119},
            {"legendNo": 20, "name": "Convenient Shopping / Commercial & Banquet (G+1)", "zone": "North-East entrance", "verifiedFarSqm": 443.075, "ocDate": "2025-12-09"},
        ],
        "clubhouseProgram": {
            "provenance": "historical_brochure",
            "zones": [
                "Social Club: Double-height central lounge, library, dining overlooking water spine, cards room, snooker",
                "Active / Health Club: Double-storey glass-walled gym overlooking pool, aerobics/dance/yoga studio, indoor AC squash court, badminton/half-basketball court, poolside juice bar",
                "Basement Experience: Naturally lit lift lobbies with light cut-outs, indoor vertical landscaping, dedicated drop-offs, movement sensor lighting",
            ],
        },
    }

    sources_json = {
        "schemaVersion": "1.0.0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "rightsNotice": "Public accessibility does not grant commercial republication rights. Government HRERA filings and OpenStreetMap (ODbL) data are attributed; copyrighted developer/brochure assets require owner permission before commercial use.",
        "webAndRegulatorySources": [
            {"id": "SRC-CONSCIENT", "url": "https://conscient.in/elevate/", "httpStatus": 200, "tier": "official_developer", **file_meta("research/raw/conscient_elevate_text.txt")},
            {"id": "SRC-ELEVATEHOMES", "url": "https://elevatehomes.co.in/projects-elevate/", "httpStatus": 200, "tier": "official_property_manager", **file_meta("research/raw/elevate_homes_text.txt")},
            {"id": "SRC-HINES", "url": "https://www.hines.com/properties/elevate", "httpStatus": 403, "tier": "official_partner_blocked_waf", "notes": "HTTP 403 returned to automated client; summary corroboration collected via web search without bypassing WAF"},
            {"id": "SRC-HRERA-P1", "url": "https://haryanarera.gov.in/view_project/project_preview_open/307", "httpStatus": 200, "tier": "regulatory_primary", "uploadedDocumentCount": len(hrera_307_docs)},
            {"id": "SRC-HRERA-P2", "url": "https://haryanarera.gov.in/view_project/project_preview_open/1395", "httpStatus": 200, "tier": "regulatory_primary", "uploadedDocumentCount": len(hrera_1395_docs)},
            {"id": "SRC-OC-1", "url": "https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTMwNw==", "httpStatus": 200, "tier": "regulatory_oc", "date": "2024-02-08", **file_meta("research/raw/hrera_oc1.pdf")},
            {"id": "SRC-OC-2", "url": "https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTU0Mw==", "httpStatus": 200, "tier": "regulatory_oc", "date": "2025-05-08", **file_meta("research/raw/hrera_oc2.pdf")},
            {"id": "SRC-OC-COMM", "url": "https://haryanarera.gov.in/assistancecontrol/view_corrigendum/MTY5NA==", "httpStatus": 200, "tier": "regulatory_oc", "date": "2025-12-09", **file_meta("research/raw/hrera_oc_comm.pdf")},
            {"id": "SRC-BROCHURE", "url": "https://media.reratracker.com/hrera/UkVSQS1HUkctMTIwLTIwMTg%3D/1762939320917_Conscient-Hines-Elevate-Brochure.pdf", "httpStatus": 200, "tier": "historical_brochure_mirror", "pages": 35, **file_meta("research/raw/brochure_pdf.pdf")},
            {"id": "SRC-SECONDARY-PLANS", "url": "https://www.conscientelevategurgaon.com/floor-plan.html", "httpStatus": 200, "tier": "secondary_reference", "notes": "Inspected HTML metadata only; third-party webp images not downloaded"},
            {"id": "SRC-OSM-OVERPASS", "url": "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "httpStatus": 200, "tier": "open_geospatial_odbl", "notes": "Attribution: © OpenStreetMap contributors (ODbL). Contains Sector 59 arterials; lacks 3D footprints for Elevate towers", **file_meta("research/osm/sector59_context.geojson")},
        ],
        "hreraUploadedDrawingsCollected": {
            "phase1Index": hrera_307_docs,
            "phase2Index": hrera_1395_docs,
            "phase1And2CachedFiles": [
                {"key": p.stem, **file_meta(f"research/documents/hrera/{p.name}")}
                for p in sorted(HRERA_DOCS_DIR.glob("*.pdf"))
            ],
        },
    }

    for directory in (RESEARCH_DATA_DIR, WEBSITE_DATA_DIR):
        (directory / "project.json").write_text(json.dumps(project_json, indent=2) + "\n", encoding="utf-8")
        (directory / "towers.json").write_text(json.dumps(towers_json, indent=2) + "\n", encoding="utf-8")
        (directory / "apartment-layouts.json").write_text(json.dumps(layouts_json, indent=2) + "\n", encoding="utf-8")
        (directory / "amenities.json").write_text(json.dumps(amenities_json, indent=2) + "\n", encoding="utf-8")
        (directory / "sources.json").write_text(json.dumps(sources_json, indent=2) + "\n", encoding="utf-8")

    validation_md = f"""# Architectural Validation & Data Provenance Audit

> **Project:** Conscient × Hines Elevate, Sector 59, Gurugram  
> **Generated:** {datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")}  
> **Method:** Direct inspection of Haryana DTCP Occupation Certificates (`MTMwNw==`, `MTU0Mw==`, `MTY5NA==`), HRERA Phase I (`307`) & Phase II (`1395`) HTML filings and 19 official CAD PDF sheets (`A-01`, `A-32`–`A-45`), 35-page brochure mirror, Conscient / Elevate Homes pages, and OpenStreetMap Overpass queries.

---

## 1. Verified Regulatory Facts (DTCP / HRERA Primary Records)

- **Land & Licenses:** Approved Group Housing part-plan spans **7.782 acres (31,494.482 sqm)** within a **34.175-acre** parent license (`16 of 2008`, `28 of 2008`, `44 of 2011`); combined FAR calculation pool is **13.118 acres (53,087.023 sqm)**.
- **Sanctioned & Occupied Housing Stock:**
  - **Phase I OC (`2024-02-08`, Memo `ZP-409-Vol-II/JD(RA)/2024/4825`):** Tower A (`120` units, `S+31`), Tower B (`128` units, `S+33`), Tower C (`60` main units, `S+30`), EWS (`98` units, `S+6`), Community Building (`G+1`), Basements 1 & 2, Guard Room, Meter Room. Total Phase I main units = **308**.
  - **Phase II OC (`2025-05-08`, Memo `ZP-409-II/PA(DK)/2025/17048`):** Tower D (`128` units, `S+33`), Tower E (`120` units, `S+31`), Pedestrian Arcade (`109.463 sqm` Non-FAR), Mumty & Machine Rooms (`119.40 sqm` / `121.136 sqm`). Total Phase II main units = **248**.
  - **Commercial / Security OC (`2025-12-09`, Memo `ZP-409-II/PA(DK)/2025/46679`):** Convenient Shopping / Commercial Building + Activity (`G+1`, `443.075 sqm` achieved FAR), Security & Fire Control (`G`, `48.875 sqm`).
  - **Reconciled Project Totals:** `120 + 128 + 60 + 128 + 120 = 556` main units + `60` service units (Tower C) + `98` EWS units (`S+6`) = `714` total units (`3,096` design population).
- **Verified Stepped Massing & Vertical Datum (`A-01`, `A-38`, `A-43`):**
  - Basement 2: `-8.25 m` · Basement 1: `-4.25 m` · External Road: `±0.00 m` · Ground/Stilt: `+1.00 m` · Service Floor: `+5.65 m` · 1st Floor: `+9.00 m` · Typical Floor-to-Floor: **`3.35 m` (`3350 mm`)**.
  - Tower D reaches `+116.20 m` (33rd floor) and `+128.55 m` (top of water tank); Tower E reaches `+109.50 m` (31st floor) and `+121.85 m` (top of water tank).
  - Towers A & E step back above floor 29 (`S+29` & `S+31` wings); Towers B & D step back above floor 31 (`S+31` & `S+33` wings).
- **Newly Resolved Tower D & Tower E Typical Unit Mix (`HRERA 1395` + `A-32`, `A-40`, `A-41`):**
  - **Tower D:** `31 × 3A` + `64 × 3B` + `33 × 3C` = `128` units (`["3C", "3B", "3B", "3A"]` on floors 1–31; `["3C", "3B"]` on floors 32–33; Refuge Terraces on 17th & 25th).
  - **Tower E:** `31 × 3A` + `29 × 3B` + `60 × 3C` = `120` units (`["3B", "3C", "3C", "3A"]` on floors 1–29; `["3C", "3A"]` on floors 30–31; Refuge Terrace on 17th).
- **Construction & Facade Envelope:** `200 mm` external / `100 mm` internal AAC blocks, `1800 mm` balconies with `1200 mm` railings, `UPVC` double glazing, vertical `GRC Jaali` shaft screens, `4` passenger + `1` service/fireman lift per high-rise core (`2.5 m/s`), `1,118 ECS` parking, `5,537.929 sqm` (`17.58%`) green area, `6,993.941 sqm` (`22.207%`) ground coverage.

---

## 2. Historical Brochure Information (Indicative, Non-Contractual)

- **Room Dimensions & Areas (`3A`, `3B`, `3C`, `4`):** Brochure imperial dimensions (`p.28–p.30`) reconcile closely with HRERA `A-32`/`A-40` metric room labels for `3A`, `3B`, and `3C`, while **Type 4** room dimensions are sourced strictly from brochure plate `p.30` (marked indicative, not to scale).
- **Finishes & Amenities (`p.16–p.20`, `p.31`):** Imported marble living/dining, laminated wooden bedrooms, VRV AC, modular kitchen with hob & chimney, British-styled Social Club + Active Club with resort/lap/kids pools, squash/tennis/football, and naturally lit basement drop-offs. Note that HRERA REP-I baseline filings list conservative minimum finishes (`tiles/paint`), whereas brochure p.31 states marketed upgrades subject to Agreement for Sale.
- **Towers A/B/C Reading-Order Slots:** Brochure key plans confirm A (`["3B", "3C", "3C", "3A"]`), B (`["3A", "3B", "3B", "3C"]`), C (`["4", "4"]`), whose wing setbacks match the `A-01` stepped massing (`120`, `128`, `60` units).

---

## 3. Approximate / Demonstration Geometry

- **True-North Orientation Reconciliation:** Triangulation across HRERA `A-01`, brochure p.7 compass arrow, and OpenStreetMap Sector 59 road vectors confirms the **60 m Sector Road + 12 m Service Road (`153.76 m` frontage)** sits along the **North / North-North-West (`-Z`)** boundary, with Towers E & A flanking the North Social Club (`G+1`), Towers D & B flanking the Central Water Spine & Pool (`47.95 m` + `25.4 m`), and Tower C closing the South end of the courtyard.
- **3D Scene Coordinates & Procedural Modeling Approximations:** Current 3D tower centroids (`±34 m` E-W, `-40 / +18 / +58 m` N-S), articulated H-wing setbacks (`A-01`/`A-32`/`A-40`), `1.8 m` L-shaped balcony cantilevers, `1.2 m` glass railings, RBTA `4.55 m` portal crowns, stone-clad arcade, Social/Active clubs, water spine, sports courts, and procedural palm/canopy flora in `models/source/elevate_master_{detailed,medium,lightweight}.blend` are **demonstration geometry calibrated to HRERA CAD & brochure plates**, NOT as-built survey DWG/BIM meshes. Interior room partitions inside the tower massing remain unmodeled until Phase II interior modeling (`UNIT-3C`).
- **OpenStreetMap Context (`research/osm/sector59_context.geojson`):** Contains {osm_summary['featureCount']} features across Sector 59 arterials ({", ".join(osm_summary['namedArterialRoads']) or "unnamed local ways"}), with {osm_summary['buildingWayCount']} generic building ways mapped; Elevate's 5 towers are unmapped in OSM.

---

## 4. Unresolved Information & Next Acquisition Targets

1. **Official Flat Unit Numbers & Handedness Map:** Exact flat IDs (e.g., unit numbering per floor/stack) for Towers A–E require the developer's signed unit allocation schedule / post-OC completion drawings.
2. **Phase I Signed 2018-10-10 Individual CAD Sheets (`Towers A, B, C`):** HRERA Project `307` contains the earlier `08.07.2017` 8-tower concept drawing (`A-H`); the final `10.10.2018` individual floor plates for Towers A, B, and C (especially Type 4 millimeter CAD sheets) were not uploaded individually on HRERA `307`.
3. **WAF-Protected Partner Documentation:** `https://www.hines.com/properties/elevate` returned `HTTP 403` to automated requests (corroborated only via web search summaries; WAF not bypassed).
4. **Site Boundary Survey & Floor-Level Panoramas (`GEO-01`, `VIEW-01`):** Surveyed WGS84 parcel polygon, Aravalli horizon elevation profile, and privacy-safe balcony panoramas remain required for final photorealistic vistas.
"""

    (REPO_ROOT / "research" / "architectural-validation.md").write_text(validation_md, encoding="utf-8")
    print("[build_research_datasets] Successfully built all 6 research deliverables + OSM GeoJSON + synced website/data/")


if __name__ == "__main__":
    main()
