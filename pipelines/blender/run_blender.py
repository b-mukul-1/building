"""CLI orchestrator for headless Blender verification, modeling, and rendering."""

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
    parser.add_argument("--build", action="store_true", help="Generate schematic .blend and raw .glb")
    parser.add_argument("--render", action="store_true", help="Render hero architectural still")
    parser.add_argument("--turntable-frames", type=int, default=0, help="Render turntable sequence frames")
    parser.add_argument("--engine", default="BLENDER_EEVEE", choices=["BLENDER_EEVEE", "CYCLES"])
    parser.add_argument("--samples", type=int, default=24)
    args = parser.parse_args()

    blender_bin = find_blender_executable()
    blender_dir = Path(__file__).resolve().parent

    if not (args.verify or args.build or args.render):
        args.verify = True
        args.build = True
        args.render = True

    if args.verify:
        run_blender_script(blender_bin, blender_dir / "verify_cli.py")
    if args.build:
        run_blender_script(blender_bin, blender_dir / "generate_elevate_master.py")
    if args.render:
        render_args = [
            "--engine",
            args.engine,
            "--samples",
            str(args.samples),
            "--frames",
            str(args.turntable_frames),
        ]
        run_blender_script(blender_bin, blender_dir / "render_turntable.py", render_args)


if __name__ == "__main__":
    main()
