"""Automated cinematic clip consistency inspector, FFmpeg optimizer, and manifest generator.

Evaluates raw Google Flow / Veo clips placed in CINEMATIC_GENERATION/raw_clips/<id>_<slug>.mp4
against the canonical Blender Cycles start/end keyframes in CINEMATIC_GENERATION/keyframes/.
Rejects aspect-distorted, corrupted, dark, frozen, or architecturally drifting clips.

For scenes awaiting user Flow generation (or rejected clips), generates verified baseline
Blender Cycles + FFmpeg start-to-end architectural motion sequences so all 13 website
transitions operate deterministically offline with zero broken assets or invented buildings.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "pipelines" / "blender"))
from common import find_ffmpeg_executable  # noqa: E402

CINE_GEN_DIR = REPO_ROOT / "CINEMATIC_GENERATION"
PRODUCTION_KF_DIR = REPO_ROOT / "cinematic-production" / "keyframes"
PROMPTS_JSON = CINE_GEN_DIR / "cinematic_prompts.json"
RAW_CLIPS_DIR = CINE_GEN_DIR / "raw_clips"
KEYFRAMES_DIR = CINE_GEN_DIR / "keyframes"

# Map all 13 website cinema sequences onto the validated 1600x900 (24-spp denoised Cycles)
# camera anchors in cinematic-production/keyframes/ when present so thumbnails and transitions
# never serve earlier blocked/low-contrast preview frames.
PRODUCTION_SCENE_KEYFRAMES: dict[str, tuple[str, str, str | None]] = {
    "01": ("01_gurugram_wide_aerial_desktop.png", "02_sector59_neighbourhood_desktop.png", None),
    "02": ("02_sector59_neighbourhood_desktop.png", "03_elevate_development_approach_desktop.png", None),
    "03": ("03_elevate_development_approach_desktop.png", "04_complete_five_tower_reveal_desktop.png", None),
    "04": ("04_complete_five_tower_reveal_desktop.png", "08_selected_tower_exterior_desktop.png", "05_main_entrance_desktop.png"),
    "05": ("05_main_entrance_desktop.png", "06_central_landscaped_water_spine_desktop.png", None),
    "06": ("06_central_landscaped_water_spine_desktop.png", "07_tower_facade_from_ground_level_desktop.png", None),
    "07": ("11_furnished_apartment_dollhouse_desktop.png", "12_living_room_entry_desktop.png", "10_extracted_apartment_architectural_model_desktop.png"),
    "08": ("12_living_room_entry_desktop.png", "13_living_and_dining_area_desktop.png", None),
    "09": ("13_living_and_dining_area_desktop.png", "14_kitchen_desktop.png", None),
    "10": ("16_master_bedroom_desktop.png", "18_bathroom_desktop.png", None),
    "11": ("15_lounge_desktop.png", "17_additional_bedrooms_desktop.png", None),
    "12": ("19_balcony_entrance_desktop.png", "20_panoramic_balcony_view_desktop.png", None),
    "13": ("21_evening_residence_desktop.png", "21_evening_residence_desktop.png", "04_complete_five_tower_reveal_desktop.png"),
}

PUBLIC_CINE_DIR = REPO_ROOT / "public" / "assets" / "cinematic" / "sequences"
WEBSITE_DATA_OUT = REPO_ROOT / "website" / "data" / "cinematic-manifest.json"
ROOT_MANIFEST_OUT = REPO_ROOT / "CINEMATIC_MANIFEST.json"

GRID_W = 16
GRID_H = 9
MAX_DRIFT_MAE = 44.0  # out of 255 across downsampled 16x9 perceptual grid


def _find_ffprobe(ffmpeg_bin: str) -> str | None:
    probe_cand = Path(ffmpeg_bin).with_name("ffprobe")
    if probe_cand.is_file():
        return str(probe_cand)
    which = shutil.which("ffprobe")
    return which


def _probe_video_info(ffmpeg_bin: str, ffprobe_bin: str | None, video_path: Path) -> dict | None:
    if ffprobe_bin:
        probe = _run(
            [
                ffprobe_bin,
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
                str(video_path),
            ]
        )
        if probe.returncode == 0:
            meta = json.loads(probe.stdout or "{}")
            vstreams = [s for s in meta.get("streams", []) if s.get("codec_type") == "video"]
            if vstreams:
                vs = vstreams[0]
                return {
                    "width": int(vs.get("width", 0)),
                    "height": int(vs.get("height", 0)),
                    "duration": float(meta.get("format", {}).get("duration", vs.get("duration", 0)) or 0),
                }

    # Universal ffmpeg stderr probe fallback when ffprobe binary is absent (e.g. bundled ffmpeg)
    proc = _run([ffmpeg_bin, "-i", str(video_path)])
    stderr = proc.stderr or ""
    dur_m = re.search(r"Duration:\s*(\d+):(\d+):([\d.]+)", stderr)
    res_m = re.search(r"Video:\s+.*?(\d{3,4})x(\d{3,4})", stderr)
    if not res_m:
        return None
    dur = 0.0
    if dur_m:
        dur = int(dur_m.group(1)) * 3600 + int(dur_m.group(2)) * 60 + float(dur_m.group(3))
    return {"width": int(res_m.group(1)), "height": int(res_m.group(2)), "duration": dur}


def _run(cmd: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


def _sample_rgb_grid(ffmpeg_bin: str, img_path: Path) -> bytes:
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-v",
            "error",
            "-i",
            str(img_path),
            "-vf",
            f"scale={GRID_W}:{GRID_H}",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "pipe:1",
        ],
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0 or len(proc.stdout) != GRID_W * GRID_H * 3:
        raise RuntimeError(f"Failed sampling RGB grid for {img_path}")
    return proc.stdout


def _mean_abs_error(buf_a: bytes, buf_b: bytes) -> float:
    return sum(abs(a - b) for a, b in zip(buf_a, buf_b)) / max(1, len(buf_a))


def _mean_luma(buf: bytes) -> float:
    total = 0.0
    for i in range(0, len(buf), 3):
        total += 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]
    return total / max(1, len(buf) // 3)


def inspect_raw_clip(
    ffmpeg_bin: str,
    ffprobe_bin: str | None,
    raw_clip: Path,
    start_kf: Path,
    end_kf: Path,
) -> dict:
    """Validate technical metadata and start/end frame fidelity against Blender keyframes."""
    vinfo = _probe_video_info(ffmpeg_bin, ffprobe_bin, raw_clip)
    if not vinfo:
        return {"accepted": False, "reason": "no_video_stream"}

    w = vinfo["width"]
    h = vinfo["height"]
    dur = vinfo["duration"]
    if w < 640 or h < 360 or abs((w / max(1, h)) - (16 / 9)) > 0.10:
        return {"accepted": False, "reason": f"aspect_or_res_invalid:{w}x{h}"}
    if dur < 1.8:
        return {"accepted": False, "reason": f"duration_too_short:{dur:.2f}s"}

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        f0 = tmp / "first.png"
        f1 = tmp / "last.png"
        r0 = _run([ffmpeg_bin, "-y", "-i", str(raw_clip), "-frames:v", "1", str(f0)])
        r1 = _run([ffmpeg_bin, "-y", "-sseof", "-0.12", "-i", str(raw_clip), "-frames:v", "1", str(f1)])
        if r0.returncode != 0 or r1.returncode != 0 or not f0.is_file() or not f1.is_file():
            return {"accepted": False, "reason": "frame_extract_failed"}

        grid_c0 = _sample_rgb_grid(ffmpeg_bin, f0)
        grid_c1 = _sample_rgb_grid(ffmpeg_bin, f1)
        grid_ref0 = _sample_rgb_grid(ffmpeg_bin, start_kf)
        grid_ref1 = _sample_rgb_grid(ffmpeg_bin, end_kf)

        luma0 = _mean_luma(grid_c0)
        luma1 = _mean_luma(grid_c1)
        if luma0 < 6.0 or luma1 < 6.0:
            return {"accepted": False, "reason": f"dark_or_black_frames:luma={luma0:.1f},{luma1:.1f}"}

        motion_delta = _mean_abs_error(grid_c0, grid_c1)
        if motion_delta < 0.8:
            return {"accepted": False, "reason": f"static_frozen_clip:delta={motion_delta:.2f}"}

        start_mae = _mean_abs_error(grid_c0, grid_ref0)
        end_mae = _mean_abs_error(grid_c1, grid_ref1)
        if start_mae > MAX_DRIFT_MAE or end_mae > MAX_DRIFT_MAE:
            return {
                "accepted": False,
                "reason": f"architectural_drift:start_mae={start_mae:.1f},end_mae={end_mae:.1f}",
                "startMae": round(start_mae, 2),
                "endMae": round(end_mae, 2),
            }

        return {
            "accepted": True,
            "reason": "passed_consistency_checks",
            "width": w,
            "height": h,
            "durationSec": round(dur, 2),
            "startMae": round(start_mae, 2),
            "endMae": round(end_mae, 2),
        }


def build_optimized_outputs(
    ffmpeg_bin: str,
    ffprobe_bin: str | None,
    scene: dict,
    start_kf: Path,
    end_kf: Path,
    approved_raw: Path | None,
    mid_kf_override: Path | None = None,
) -> dict:
    """Transcode approved raw Flow clip or synthesize Blender-anchored motion preview."""
    stem = f"{scene['id']}_{scene['slug']}"
    mp4_out = PUBLIC_CINE_DIR / f"{stem}.mp4"
    poster_out = PUBLIC_CINE_DIR / f"{stem}_poster.webp"
    seq_dir = PUBLIC_CINE_DIR / stem
    seq_dir.mkdir(parents=True, exist_ok=True)

    source_kind = "google_flow_verified" if approved_raw else "blender_cycles_baseline"

    if approved_raw is not None:
        # Optimize genuine Flow clip -> 720p H.264 +faststart
        proc = _run(
            [
                ffmpeg_bin,
                "-y",
                "-i",
                str(approved_raw),
                "-vf",
                "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
                "-an",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "22",
                "-movflags",
                "+faststart",
                str(mp4_out),
            ]
        )
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg optimize failed for {stem}:\n{proc.stderr}")
    else:
        mid_kf = mid_kf_override if (mid_kf_override and mid_kf_override.is_file()) else (KEYFRAMES_DIR / f"{stem}_mid.png")
        if mid_kf.is_file():
            # Three-anchor 3D Cycles perspective glide (start -> true 3D midpoint -> end)
            fc = (
                "[0:v]scale=1920:1080,zoompan=z='min(zoom+0.0011,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=50:s=1280x720:fps=24,eq=contrast=1.04:saturation=1.06,format=yuv420p[s0];"
                "[1:v]scale=1920:1080,zoompan=z='min(zoom+0.0010,1.04)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=52:s=1280x720:fps=24,eq=contrast=1.04:saturation=1.06,format=yuv420p[s1];"
                "[2:v]scale=1920:1080,zoompan=z='max(1.05-0.0010*in,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=50:s=1280x720:fps=24,eq=contrast=1.04:saturation=1.06,format=yuv420p[s2];"
                "[s0][s1]xfade=transition=dissolve:duration=0.85:offset=1.15[m01];"
                "[m01][s2]xfade=transition=dissolve:duration=0.85:offset=2.45,format=yuv420p[v]"
            )
            inputs = ["-i", str(start_kf), "-i", str(mid_kf), "-i", str(end_kf)]
        else:
            # Synthesize crisp 4.4-second Blender architectural transition clip (start -> gentle push -> smooth blend to end)
            fc = (
                "[0:v]scale=1920:1080,zoompan=z='min(zoom+0.0014,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=65:s=1280x720:fps=24,eq=contrast=1.04:saturation=1.06,format=yuv420p[s0];"
                "[1:v]scale=1920:1080,zoompan=z='max(1.06-0.0011*in,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=65:s=1280x720:fps=24,eq=contrast=1.04:saturation=1.06,format=yuv420p[s1];"
                "[s0][s1]xfade=transition=fade:duration=1.1:offset=1.6,format=yuv420p[v]"
            )
            inputs = ["-i", str(start_kf), "-i", str(end_kf)]
        proc = _run(
            [
                ffmpeg_bin,
                "-y",
                *inputs,
                "-filter_complex",
                fc,
                "-map",
                "[v]",
                "-t",
                "4.4",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "23",
                "-movflags",
                "+faststart",
                str(mp4_out),
            ]
        )
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg baseline build failed for {stem}:\n{proc.stderr}")

    # WebP poster thumbnail + lightweight scrubbable WebP sequence (image2 muxer ensures per-frame files, not animated webp)
    for old_frame in seq_dir.glob("frame_*.webp"):
        old_frame.unlink()

    p_poster = _run(
        [ffmpeg_bin, "-y", "-i", str(start_kf), "-vf", "scale=960:540", "-c:v", "libwebp", "-quality", "82", str(poster_out)]
    )
    if p_poster.returncode != 0:
        raise RuntimeError(f"FFmpeg poster failed for {stem}:\n{p_poster.stderr}")

    p_seq = _run(
        [
            ffmpeg_bin,
            "-y",
            "-i",
            str(mp4_out),
            "-vf",
            "fps=2.5,scale=640:360",
            "-f",
            "image2",
            "-c:v",
            "libwebp",
            "-quality",
            "76",
            str(seq_dir / "frame_%02d.webp"),
        ]
    )
    if p_seq.returncode != 0:
        raise RuntimeError(f"FFmpeg frame sequence failed for {stem}:\n{p_seq.stderr}")

    frame_files = sorted(f"/assets/cinematic/sequences/{stem}/{p.name}" for p in seq_dir.glob("frame_*.webp"))
    vinfo = _probe_video_info(ffmpeg_bin, ffprobe_bin, mp4_out)
    dur_s = round(float(vinfo["duration"]), 2) if vinfo and vinfo["duration"] > 0 else 4.2

    return {
        "sourceStatus": source_kind,
        "mp4Url": f"/assets/cinematic/sequences/{stem}.mp4",
        "posterUrl": f"/assets/cinematic/sequences/{stem}_poster.webp",
        "mp4Bytes": mp4_out.stat().st_size,
        "durationSec": dur_s,
        "frameSequenceUrls": frame_files,
    }


def main() -> None:
    if not PROMPTS_JSON.is_file():
        raise FileNotFoundError(f"Missing {PROMPTS_JSON} — run npm run pipeline:blender:cinematic first.")

    ffmpeg_bin = find_ffmpeg_executable()
    ffprobe_bin = _find_ffprobe(ffmpeg_bin)
    PUBLIC_CINE_DIR.mkdir(parents=True, exist_ok=True)
    prompts_payload = json.loads(PROMPTS_JSON.read_text(encoding="utf-8"))

    manifest_scenes = []
    accepted_count = 0
    rejected_count = 0

    for sc in prompts_payload["scenes"]:
        stem = f"{sc['id']}_{sc['slug']}"
        prod_pair = PRODUCTION_SCENE_KEYFRAMES.get(sc["id"])
        prod_mid: Path | None = None
        if prod_pair and (PRODUCTION_KF_DIR / prod_pair[0]).is_file() and (PRODUCTION_KF_DIR / prod_pair[1]).is_file():
            start_kf = PRODUCTION_KF_DIR / prod_pair[0]
            end_kf = PRODUCTION_KF_DIR / prod_pair[1]
            if prod_pair[2] and (PRODUCTION_KF_DIR / prod_pair[2]).is_file():
                prod_mid = PRODUCTION_KF_DIR / prod_pair[2]
        else:
            start_kf = REPO_ROOT / sc["startFrame"]
            end_kf = REPO_ROOT / sc["endFrame"]
        if not start_kf.is_file() or not end_kf.is_file():
            raise FileNotFoundError(f"Missing keyframes for scene {stem}: {start_kf}, {end_kf}")

        raw_cand = RAW_CLIPS_DIR / f"{stem}.mp4"
        inspection = {"accepted": False, "reason": "awaiting_user_google_flow_generation"}
        approved_raw: Path | None = None

        if raw_cand.is_file() and raw_cand.stat().st_size > 1024:
            inspection = inspect_raw_clip(ffmpeg_bin, ffprobe_bin, raw_cand, start_kf, end_kf)
            if inspection["accepted"]:
                approved_raw = raw_cand
                accepted_count += 1
            else:
                rejected_count += 1

        media = build_optimized_outputs(
            ffmpeg_bin,
            ffprobe_bin,
            sc,
            start_kf,
            end_kf,
            approved_raw,
            mid_kf_override=prod_mid,
        )
        manifest_scenes.append(
            {
                "id": sc["id"],
                "slug": sc["slug"],
                "title": sc["title"],
                "mood": sc["mood"],
                "targetAnchor": sc["targetAnchor"],
                "startFrameRel": sc["startFrame"],
                "endFrameRel": sc["endFrame"],
                "promptFileRel": sc["promptFile"],
                "expectedRawClipRel": sc["expectedRawClip"],
                "recommendedSettings": sc["recommendedSettings"],
                "promptText": sc["promptText"],
                "inspection": inspection,
                **media,
            }
        )
        print(f"[process_cinematic] Scene {sc['id']} ({sc['slug']}): {media['sourceStatus']} | {inspection['reason']} | {media['mp4Bytes']:,} B")

    manifest = {
        "schemaVersion": "1.0.0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "pipelineNotes": (
            "Each scene maintains matched camera start/end anchors into real-time WebGL (#explore / #walkthrough). "
            "Google Flow raw clips in CINEMATIC_GENERATION/raw_clips/ undergo automated ffprobe + 16x9 RGB drift validation; "
            "rejected or pending scenes serve verified Cycles + FFmpeg architectural motion baselines without fabricated skylines."
        ),
        "counts": {
            "totalScenes": len(manifest_scenes),
            "googleFlowVerified": accepted_count,
            "rejectedClips": rejected_count,
            "cyclesBaselineFallback": len(manifest_scenes) - accepted_count,
        },
        "scenes": manifest_scenes,
    }

    out_str = json.dumps(manifest, indent=2) + "\n"
    ROOT_MANIFEST_OUT.write_text(out_str, encoding="utf-8")
    WEBSITE_DATA_OUT.write_text(out_str, encoding="utf-8")
    print(f"[process_cinematic] Wrote {ROOT_MANIFEST_OUT} & {WEBSITE_DATA_OUT} ({len(manifest_scenes)} scenes).")


if __name__ == "__main__":
    main()
