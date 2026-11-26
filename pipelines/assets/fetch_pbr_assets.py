#!/usr/bin/env python3
"""Fetch CC0 HDRIs and PBR texture sets from Poly Haven & ambientCG, then prepare
1K JPG sets in textures/ (for Blender Cycles) and crisp 512px WebP sets in
public/assets/textures/ (for lightweight real-time WebGL PBR).

Also synthesizes a deterministic per-bay architectural window interior/twilight
atlas and an extracted-floor unit bay architectural relief map.
"""

from __future__ import annotations

import hashlib
import io
import json
import math
import struct
import subprocess
import sys
import urllib.request
import zipfile
import zlib
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "pipelines" / "blender"))
from common import find_ffmpeg_executable  # noqa: E402

TEXTURES_DIR = REPO_ROOT / "textures"
PBR_SRC_DIR = TEXTURES_DIR / "pbr"
HDRI_SRC_DIR = TEXTURES_DIR / "hdri"
PUBLIC_TEX_DIR = REPO_ROOT / "public" / "assets" / "textures"
PUBLIC_PBR_DIR = PUBLIC_TEX_DIR / "pbr"
PUBLIC_ENV_DIR = PUBLIC_TEX_DIR / "env"

HEADERS = {"User-Agent": "ElevateArchVizStudio/1.0 (+https://conscient.in/elevate/)"}

POLYHAVEN_HDRIS = {
    "daylight": "kloofendal_43d_clear_puresky",
    "sunset": "qwantani_dusk_2_puresky",
    "twilight": "evening_road_01_puresky",
}

POLYHAVEN_TEXTURES = {
    "white_plaster": "white_plaster_02",
    "american_walnut": "american_walnut_veneer",
    "european_oak": "white_oak_veneer",
    "boucle_linen": "rough_linen",
    "slate_tile": "concrete_floor_02",
    "asphalt": "worn_asphalt",
    "grass_turf": "sparse_grass",
}

AMBIENTCG_TEXTURES = {
    "travertine": "Travertine009",
    "botticino_marble": "Marble012",
    "calacatta_marble": "Marble016",
    "courtyard_pavers": "Tiles141",
    "pool_mosaic": "Tiles007",
}


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path) -> None:
    if dest.is_file() and dest.stat().st_size > 1024:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"[download] {url} -> {dest.relative_to(REPO_ROOT)}", flush=True)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=60) as resp:
        dest.write_bytes(resp.read())


def transcode_webp(
    ffmpeg_bin: str,
    src: Path,
    dst: Path,
    width: int,
    height: int,
    is_hdr: bool = False,
    neutral_light: bool = False,
) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if is_hdr:
        # Soft Reinhard/filmic compress HDR radiance to LDR sRGB equirectangular sky panorama
        filters = [
            f"scale={width}:{height}",
            "zscale=transfer=linear:npl=100,format=gbrpf32le,tonemap=tonemap=reinhard:param=0.45:desat=0.2,zscale=transfer=iec61966_2_1,format=rgb24",
        ]
        for vf in filters:
            cmd = [ffmpeg_bin, "-y", "-i", str(src), "-vf", vf, "-c:v", "libwebp", "-quality", "86", str(dst)]
            proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
            if proc.returncode == 0 and dst.is_file():
                return
        cmd_fb = [
            ffmpeg_bin, "-y", "-i", str(src),
            "-vf", f"scale={width}:{height},eq=gamma=1.18:brightness=-0.03:saturation=1.08",
            "-c:v", "libwebp", "-quality", "86", str(dst),
        ]
        proc2 = subprocess.run(cmd_fb, capture_output=True, text=True, check=False)
        if proc2.returncode != 0:
            raise RuntimeError(f"FFmpeg HDR->WebP failed for {src}: {proc2.stderr}")
        return

    # For tintable WebGL albedo textures (linen, marble, plaster, grass), strip intrinsic color bias
    # so Three.js material.color drives exact architectural palettes cleanly.
    vf_expr = (
        f"scale={width}:{height},hue=s=0.10,curves=all='0/0.62 0.5/0.84 1/0.98'"
        if neutral_light
        else f"scale={width}:{height}"
    )
    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(src),
        "-vf",
        vf_expr,
        "-c:v",
        "libwebp",
        "-quality",
        "82",
        str(dst),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg WebP convert failed for {src}: {proc.stderr}")


def write_png_rgba(path: Path, width: int, height: int, rows_rgba: list[bytes]) -> None:
    """Write a pure-Python lossless RGBA PNG without external imaging libraries."""
    raw = bytearray()
    for row in rows_rgba:
        raw.append(0)  # filter type 0
        raw.extend(row)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), level=6))
        + chunk(b"IEND", b"")
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png_bytes)


def build_facade_window_atlas(ffmpeg_bin: str) -> dict:
    """Create a realistic architectural interior parallax + uneven lit twilight window atlas."""
    w, h = 512, 512
    cols, rows = 8, 8
    cw, ch = w // cols, h // rows

    diff_rows: list[bytes] = []
    emissive_rows: list[bytes] = []
    rough_rows: list[bytes] = []

    # Deterministic occupancy & room lighting grid across 64 bays
    bay_states = []
    for r in range(rows):
        row_cells = []
        for c in range(cols):
            seed = int(hashlib.sha256(f"elevate-bay-{r}-{c}".encode()).hexdigest()[:8], 16)
            lit = (seed % 100) < 42
            warmth = (seed >> 8) % 100
            curtain_frac = 0.16 + ((seed >> 16) % 35) / 100.0
            brightness = 0.45 + ((seed >> 20) % 55) / 100.0 if lit else 0.0
            row_cells.append((lit, warmth, curtain_frac, brightness))
        bay_states.append(row_cells)

    for y in range(h):
        r_idx = min(rows - 1, y // ch)
        ly = (y % ch) / max(1, ch - 1)
        d_line = bytearray()
        e_line = bytearray()
        r_line = bytearray()
        for x in range(w):
            c_idx = min(cols - 1, x // cw)
            lx = (x % cw) / max(1, cw - 1)
            lit, warmth, curtain_frac, bright = bay_states[r_idx][c_idx]

            # Thin perimeter shadow mullion reveal
            is_frame = lx < 0.05 or lx > 0.95 or ly < 0.06 or ly > 0.94
            # Sheer curtain vertical pleats on left/right edges
            in_drape = (lx < curtain_frac or lx > (1.0 - curtain_frac * 0.72)) and not is_frame
            pleat = 0.85 + 0.15 * math.sin(lx * 42.0)

            if is_frame:
                dr, dg, db = 22, 24, 27
                er, eg, eb = 0, 0, 0
                rg = 92
            else:
                # Base reflective sky-glass sapphire interior depth
                grad = 0.78 + 0.22 * (1.0 - ly)
                dr = int(20 * grad)
                dg = int(38 * grad)
                db = int(46 * grad)
                rg = 22

                if in_drape:
                    shade = int((56 if not lit else 145 * bright) * pleat)
                    dr = min(255, int(dr * 0.4 + shade * 0.85))
                    dg = min(255, int(dg * 0.4 + shade * 0.78))
                    db = min(255, int(db * 0.4 + shade * 0.66))
                    rg = 52

                if lit:
                    # Smooth ceiling-down room glow (stronger upper interior core, softer near sill)
                    room_falloff = (0.38 + 0.62 * math.sin(ly * math.pi)) * (1.0 - 0.35 * abs(lx - 0.5))
                    if in_drape:
                        room_falloff *= 0.48
                    k = bright * room_falloff
                    # Mix between cozy 2700K amber and crisp 3400K neutral
                    em_r = 255 if warmth < 75 else 242
                    em_g = int(186 + (warmth * 0.45))
                    em_b = int(112 + (warmth * 0.85))
                    er = min(255, int(em_r * k * 0.82))
                    eg = min(255, int(em_g * k * 0.82))
                    eb = min(255, int(em_b * k * 0.82))
                    dr = min(255, dr + int(er * 0.35))
                    dg = min(255, dg + int(eg * 0.35))
                    db = min(255, db + int(eb * 0.35))
                else:
                    er = eg = eb = 0

            d_line.extend((dr, dg, db, 255))
            e_line.extend((er, eg, eb, 255))
            r_line.extend((rg, rg, rg, 255))

        diff_rows.append(bytes(d_line))
        emissive_rows.append(bytes(e_line))
        rough_rows.append(bytes(r_line))

    src_dir = PBR_SRC_DIR / "facade_windows"
    pub_dir = PUBLIC_PBR_DIR / "facade_windows"
    src_dir.mkdir(parents=True, exist_ok=True)
    pub_dir.mkdir(parents=True, exist_ok=True)

    diff_png = src_dir / "color.png"
    em_png = src_dir / "emissive.png"
    rough_png = src_dir / "roughness.png"
    write_png_rgba(diff_png, w, h, diff_rows)
    write_png_rgba(em_png, w, h, emissive_rows)
    write_png_rgba(rough_png, w, h, rough_rows)

    for stem, p in (("color", diff_png), ("emissive", em_png), ("roughness", rough_png)):
        transcode_webp(ffmpeg_bin, p, pub_dir / f"{stem}.webp", 512, 512)

    return {
        "source": "procedural_architectural_atlas_cc0",
        "dir": "public/assets/textures/pbr/facade_windows",
    }


def build_unit_floorplate_map(ffmpeg_bin: str) -> dict:
    """Create an architectural partitioned apartment bay texture for FloorUnitOverlays."""
    w, h = 512, 512
    c_rows: list[bytes] = []
    b_rows: list[bytes] = []

    # Define proportional room zoning grid representing Type 3C bay partition layout
    for y in range(h):
        ny = y / (h - 1)
        cline = bytearray()
        bline = bytearray()
        for x in range(w):
            nx = x / (w - 1)
            border = nx < 0.025 or nx > 0.975 or ny < 0.025 or ny > 0.975
            balcony = ny < 0.14
            # Partition wall lines (living hall + master suite left + bedroom 2 right + kitchen bottom-left)
            wall = (
                border
                or (abs(nx - 0.34) < 0.013 and ny > 0.14)
                or (abs(nx - 0.68) < 0.013 and ny > 0.14)
                or (abs(ny - 0.14) < 0.014)
                or (abs(ny - 0.56) < 0.012 and (nx < 0.34 or nx > 0.68))
                or (abs(ny - 0.72) < 0.012 and nx >= 0.34 and nx <= 0.68)
            )
            if wall:
                r, g, b, bv = 242, 236, 224, 240
            elif balcony:
                # Warm timber plank balcony deck stripes
                stripe = 14 if int(nx * 48) % 2 == 0 else 0
                r, g, b, bv = 134 - stripe, 98 - stripe, 68 - stripe, 150
            elif nx < 0.34 and ny >= 0.14 and ny < 0.56:
                # Master suite oak flooring
                plank = 10 if int(ny * 44) % 2 == 0 else 0
                r, g, b, bv = 178 - plank, 146 - plank, 112 - plank, 130
            elif nx > 0.68 and ny >= 0.14:
                # Bedrooms oak
                plank = 9 if int(ny * 44) % 2 == 0 else 0
                r, g, b, bv = 174 - plank, 142 - plank, 110 - plank, 130
            else:
                # Botticino creamy stone central hall
                tile = 6 if (int(nx * 16) + int(ny * 16)) % 2 == 0 else 0
                r, g, b, bv = 216 - tile, 206 - tile, 188 - tile, 110

            cline.extend((r, g, b, 255))
            bline.extend((bv, bv, bv, 255))
        c_rows.append(bytes(cline))
        b_rows.append(bytes(bline))

    src_dir = PBR_SRC_DIR / "unit_floorplate"
    pub_dir = PUBLIC_PBR_DIR / "unit_floorplate"
    c_png = src_dir / "color.png"
    b_png = src_dir / "bump.png"
    write_png_rgba(c_png, w, h, c_rows)
    write_png_rgba(b_png, w, h, b_rows)
    transcode_webp(ffmpeg_bin, c_png, pub_dir / "color.webp", 512, 512)
    transcode_webp(ffmpeg_bin, b_png, pub_dir / "bump.webp", 512, 512)
    return {"source": "shared_3c_cad_schematic", "dir": "public/assets/textures/pbr/unit_floorplate"}


def main() -> None:
    ffmpeg_bin = find_ffmpeg_executable()
    provenance: dict[str, dict] = {"hdris": {}, "textures": {}}

    # 1. Poly Haven CC0 HDRIs (1K HDR for Cycles + 1024x512 tonemapped WebP for WebGL IBL & Sky)
    for slug, ph_id in POLYHAVEN_HDRIS.items():
        meta = fetch_json(f"https://api.polyhaven.com/files/{ph_id}")
        hdr_url = meta["hdri"]["1k"]["hdr"]["url"]
        hdr_path = HDRI_SRC_DIR / f"{ph_id}_1k.hdr"
        download_file(hdr_url, hdr_path)
        env_webp = PUBLIC_ENV_DIR / f"{slug}.webp"
        tm_info = meta.get("tonemapped", {})
        if tm_info.get("url"):
            tm_jpg = HDRI_SRC_DIR / f"{ph_id}_tonemapped.jpg"
            download_file(tm_info["url"], tm_jpg)
            transcode_webp(ffmpeg_bin, tm_jpg, env_webp, 1024, 512, is_hdr=False)
            tm_jpg.unlink(missing_ok=True)
        else:
            transcode_webp(ffmpeg_bin, hdr_path, env_webp, 1024, 512, is_hdr=True)
        provenance["hdris"][slug] = {
            "provider": "Poly Haven (CC0)",
            "id": ph_id,
            "hdrPath": str(hdr_path.relative_to(REPO_ROOT)),
            "webpPath": str(env_webp.relative_to(REPO_ROOT)),
        }

    NEUTRAL_LIGHT_SLUGS = {
        "white_plaster",
        "botticino_marble",
        "calacatta_marble",
        "boucle_linen",
        "grass_turf",
        "european_oak",
        "pool_mosaic",
    }

    # 2. Poly Haven CC0 1K PBR Texture Sets
    for slug, ph_id in POLYHAVEN_TEXTURES.items():
        meta = fetch_json(f"https://api.polyhaven.com/files/{ph_id}")
        sdir = PBR_SRC_DIR / slug
        pdir = PUBLIC_PBR_DIR / slug
        files_written = {}
        for role, ph_key in (("color", "Diffuse"), ("normal", "nor_gl"), ("roughness", "Rough")):
            node = meta.get(ph_key, {}).get("1k", {})
            fmt_dict = node.get("jpg") or node.get("png")
            if not fmt_dict:
                continue
            ext = "jpg" if "jpg" in node else "png"
            raw_p = sdir / f"{role}.{ext}"
            download_file(fmt_dict["url"], raw_p)
            webp_p = pdir / f"{role}.webp"
            transcode_webp(ffmpeg_bin, raw_p, webp_p, 512, 512, neutral_light=(role == "color" and slug in NEUTRAL_LIGHT_SLUGS))
            files_written[role] = str(raw_p.relative_to(REPO_ROOT))
        provenance["textures"][slug] = {
            "provider": "Poly Haven (CC0)",
            "id": ph_id,
            "srcFiles": files_written,
            "publicDir": str(pdir.relative_to(REPO_ROOT)),
        }

    # 3. ambientCG CC0 1K PBR Texture Sets
    for slug, acg_id in AMBIENTCG_TEXTURES.items():
        sdir = PBR_SRC_DIR / slug
        pdir = PUBLIC_PBR_DIR / slug
        sdir.mkdir(parents=True, exist_ok=True)
        zip_path = sdir / f"{acg_id}_1K-JPG.zip"
        need_dl = any(not (sdir / f"{r}.jpg").is_file() for r in ("color", "normal", "roughness"))
        if need_dl and (not zip_path.is_file() or zip_path.stat().st_size < 10000):
            meta = fetch_json(f"https://ambientcg.com/api/v2/full_json?id={acg_id}&include=downloadData")
            downloads = meta["foundAssets"][0]["downloadFolders"]["default"]["downloadFiletypeCategories"]["zip"]["downloads"]
            dl_entry = next(d for d in downloads if "1K-JPG" in d["attribute"])
            download_file(dl_entry["fullDownloadPath"], zip_path)

        files_written = {}
        if zip_path.is_file():
            with zipfile.ZipFile(zip_path, "r") as zf:
                names = zf.namelist()
                for role, pat in (("color", "_Color."), ("normal", "_NormalGL."), ("roughness", "_Roughness.")):
                    match = next((n for n in names if pat in n), None)
                    if match:
                        raw_p = sdir / f"{role}.jpg"
                        if not raw_p.is_file():
                            raw_p.write_bytes(zf.read(match))
            zip_path.unlink(missing_ok=True)

        for role in ("color", "normal", "roughness"):
            raw_p = sdir / f"{role}.jpg"
            if raw_p.is_file():
                webp_p = pdir / f"{role}.webp"
                transcode_webp(ffmpeg_bin, raw_p, webp_p, 512, 512, neutral_light=(role == "color" and slug in NEUTRAL_LIGHT_SLUGS))
                files_written[role] = str(raw_p.relative_to(REPO_ROOT))
        provenance["textures"][slug] = {
            "provider": "ambientCG (CC0)",
            "id": acg_id,
            "srcFiles": files_written,
            "publicDir": str(pdir.relative_to(REPO_ROOT)),
        }

    # 4. Architectural Facade Atlas & Floorplate Relief Map
    provenance["textures"]["facade_windows"] = build_facade_window_atlas(ffmpeg_bin)
    provenance["textures"]["unit_floorplate"] = build_unit_floorplate_map(ffmpeg_bin)

    prov_path = TEXTURES_DIR / "TEXTURE_PROVENANCE.json"
    prov_path.write_text(json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
    print(f"[fetch_pbr] Complete. Wrote {prov_path.relative_to(REPO_ROOT)}")


if __name__ == "__main__":
    main()
