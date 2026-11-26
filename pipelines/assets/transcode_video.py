"""FFmpeg cinematic encoding & still-to-preview pipeline."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "pipelines" / "blender"))
from common import (
    FRAMES_DIR,
    RENDERS_DIR,
    SEQUENCES_DIR,
    REPO_ROOT as ROOT,
    find_ffmpeg_executable,
)


def run_ffmpeg(ffmpeg_bin: str, args: list[str]) -> None:
    cmd = [ffmpeg_bin, "-y", *args]
    print("[ffmpeg] Running:", " ".join(cmd))
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed ({proc.returncode}):\n{proc.stderr}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Encode Blender renders via FFmpeg")
    parser.add_argument(
        "--mode",
        choices=["auto", "still", "sequence"],
        default="auto",
        help="Encode turntable frame sequence if present, otherwise produce still motion preview",
    )
    args = parser.parse_args()

    ffmpeg_bin = find_ffmpeg_executable()
    SEQUENCES_DIR.mkdir(parents=True, exist_ok=True)
    public_cinematic = ROOT / "public" / "assets" / "cinematic"
    public_cinematic.mkdir(parents=True, exist_ok=True)

    frames = sorted(FRAMES_DIR.glob("turntable_*.png")) if FRAMES_DIR.is_dir() else []
    hero_still = RENDERS_DIR / "elevate_master_hero.png"

    use_sequence = args.mode == "sequence" or (args.mode == "auto" and len(frames) >= 12)

    mp4_out = SEQUENCES_DIR / "elevate_master_preview.mp4"
    webm_out = SEQUENCES_DIR / "elevate_master_preview.webm"
    poster_webp = public_cinematic / "elevate_master_poster.webp"

    if use_sequence:
        if not frames:
            raise FileNotFoundError(f"No turntable frames found in {FRAMES_DIR}")
        pattern = str(FRAMES_DIR / "turntable_%04d.png")
        run_ffmpeg(
            ffmpeg_bin,
            [
                "-framerate",
                "24",
                "-i",
                pattern,
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-crf",
                "20",
                "-movflags",
                "+faststart",
                str(mp4_out),
            ],
        )
        run_ffmpeg(
            ffmpeg_bin,
            [
                "-framerate",
                "24",
                "-i",
                pattern,
                "-c:v",
                "libvpx-vp9",
                "-b:v",
                "0",
                "-crf",
                "32",
                str(webm_out),
            ],
        )
        poster_src = frames[0]
    else:
        if not hero_still.is_file():
            raise FileNotFoundError(f"Missing hero render: {hero_still}")
        # Create a smooth 4-second subtle architectural push-in preview from the Cycles still
        filter_expr = (
            "scale=2880:1620,"
            "zoompan=z='min(zoom+0.0012,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=96:s=1280x720:fps=24,"
            "format=yuv420p"
        )
        run_ffmpeg(
            ffmpeg_bin,
            [
                "-loop",
                "1",
                "-i",
                str(hero_still),
                "-vf",
                filter_expr,
                "-t",
                "4",
                "-c:v",
                "libx264",
                "-crf",
                "20",
                "-movflags",
                "+faststart",
                str(mp4_out),
            ],
        )
        run_ffmpeg(
            ffmpeg_bin,
            [
                "-i",
                str(mp4_out),
                "-c:v",
                "libvpx-vp9",
                "-b:v",
                "0",
                "-crf",
                "34",
                str(webm_out),
            ],
        )
        poster_src = hero_still

    run_ffmpeg(
        ffmpeg_bin,
        [
            "-i",
            str(poster_src),
            "-vf",
            "scale=1280:-1",
            "-c:v",
            "libwebp",
            "-quality",
            "85",
            str(poster_webp),
        ],
    )

    public_mp4 = public_cinematic / mp4_out.name
    public_mp4.write_bytes(mp4_out.read_bytes())

    report = {
        "ffmpegBin": ffmpeg_bin,
        "mode": "sequence" if use_sequence else "still-motion-preview",
        "mp4Bytes": mp4_out.stat().st_size,
        "webmBytes": webm_out.stat().st_size,
        "posterWebpBytes": poster_webp.stat().st_size,
    }
    print("FFMPEG_REPORT_JSON:" + json.dumps(report))


if __name__ == "__main__":
    main()
