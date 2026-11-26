"""CLI orchestrator for headless Blender verification, multi-LOD modeling, and Cycles rendering."""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import find_blender_executable


def run_blender_script(
    blender_bin: str, script_path: Path, extra_args: list[str] | None = None
) -> None:
    cmd = [blender_bin, "--background", "--python-exit-code", "1", "--python", str(script_path)]
    if extra_args:
        cmd.append("--")
        cmd.extend(extra_args)
    print(f"[blender] Running: {' '.join(cmd)}")
    proc = subprocess.run(cmd, check=False)
    if proc.returncode != 0:
        raise SystemExit(f"Blender script failed ({proc.returncode}): {script_path.name}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Elevate automated Blender pipeline")
    parser.add_argument("--verify", action="store_true", help="Verify Blender CLI, Cycles/EEVEE, and glTF export")
    parser.add_argument("--build", action="store_true", help="Generate multi-LOD .blend and raw .glb models")
    parser.add_argument("--build-geo", action="store_true", help="Generate Gurugram city and Sector 59 geo GLBs")
    parser.add_argument("--build-apartment", action="store_true", help="Generate Type 3C apartment GLB and Cycles interior renders")
    parser.add_argument("--build-walkthrough", action="store_true", help="Render interior & exterior Cycles walkthrough reference frames")
    parser.add_argument("--build-cinematic-frames", action="store_true", help="Render 13-scene Blender start/end keyframe pairs and generate Flow prompts")
    parser.add_argument("--build-themes", action="store_true", help="Render 4 Cycles interior theme reference previews")
    parser.add_argument("--render-descent", action="store_true", help="Export camera curve and render 7 Cycles descent stages")
    parser.add_argument("--lods", default="detailed,medium,lightweight", help="LODs for --build")
    parser.add_argument("--render", action="store_true", help="Render quick EEVEE hero still")
    parser.add_argument("--render-views", action="store_true", help="Render 6 Cycles architectural preview viewpoints")
    parser.add_argument("--cycles-lod", default="detailed", choices=["detailed", "medium", "lightweight"])
    parser.add_argument("--samples", type=int, default=28)
    parser.add_argument("--turntable-frames", type=int, default=0)
    args = parser.parse_args()

    blender_bin = find_blender_executable()
    blender_dir = Path(__file__).resolve().parent

    if not (args.verify or args.build or args.build_geo or args.build_apartment or args.build_walkthrough or args.build_cinematic_frames or args.build_themes or args.render_descent or args.render or args.render_views):
        args.build = True
        args.render_views = True

    if args.verify:
        run_blender_script(blender_bin, blender_dir / "verify_cli.py")
    if args.build:
        run_blender_script(blender_bin, blender_dir / "lod_exporter.py", ["--lods", args.lods])
    if args.build_geo:
        run_blender_script(blender_bin, blender_dir / "geo_builder.py")
    if args.build_apartment:
        run_blender_script(blender_bin, blender_dir / "apartment_builder.py", ["--samples", str(args.samples)])
    if args.build_walkthrough:
        run_blender_script(blender_bin, blender_dir / "walkthrough_renderer.py", ["--samples", str(args.samples)])
    if args.build_cinematic_frames:
        run_blender_script(blender_bin, blender_dir / "cinematic_keyframes.py", ["--samples", str(args.samples)])
    if args.build_themes:
        run_blender_script(blender_bin, blender_dir / "theme_renderer.py", ["--samples", str(args.samples)])
    if args.render_descent:
        run_blender_script(
            blender_bin,
            blender_dir / "descent_path.py",
            ["--samples", str(args.samples)],
        )
    if args.render:
        run_blender_script(
            blender_bin,
            blender_dir / "render_turntable.py",
            ["--engine", "BLENDER_EEVEE", "--samples", str(args.samples), "--frames", str(args.turntable_frames)],
        )
    if args.render_views:
        run_blender_script(
            blender_bin,
            blender_dir / "cycles_renderer.py",
            ["--lod", args.cycles_lod, "--samples", str(args.samples)],
        )


if __name__ == "__main__":
    main()
