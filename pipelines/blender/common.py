"""Shared path and external binary discovery helpers for studio automation scripts."""

from __future__ import annotations

import os
import shutil
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
PROJECT_JSON = REPO_ROOT / "website" / "data" / "project.json"
MODELS_SOURCE_DIR = REPO_ROOT / "models" / "source"
MODELS_RAW_DIR = REPO_ROOT / "models" / "raw"
MODELS_OPT_DIR = REPO_ROOT / "models" / "optimized"
PUBLIC_MODELS_DIR = REPO_ROOT / "public" / "assets" / "models"
RENDERS_DIR = REPO_ROOT / "cinematic" / "renders"
FRAMES_DIR = RENDERS_DIR / "frames"
CINEMATIC_DIR = REPO_ROOT / "cinematic"
SEQUENCES_DIR = CINEMATIC_DIR / "sequences"
QA_OUTPUT_DIR = REPO_ROOT / "pipelines" / "qa" / "output"


def ensure_clean_scene() -> None:
    """Reset Blender to an empty metric scene for deterministic generation."""
    import bpy  # type: ignore

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def save_blend_and_export_glb(blend_path: Path, raw_glb_path: Path) -> None:
    """Save native .blend source file and export Y-up GLB with extras and PBR materials."""
    import bpy  # type: ignore

    blend_path.parent.mkdir(parents=True, exist_ok=True)
    raw_glb_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(raw_glb_path),
        export_format="GLB",
        export_yup=True,
        export_extras=True,
        export_materials="EXPORT",
        export_apply=False,
    )


def find_blender_executable() -> str:
    """Resolve the Blender binary from env, PATH, or standard macOS install."""
    candidates = [
        os.environ.get("BLENDER_BIN"),
        shutil.which("blender"),
        "/Applications/Blender.app/Contents/MacOS/Blender",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)
    raise FileNotFoundError(
        "Blender executable not found. Set BLENDER_BIN or install Blender.app."
    )


def find_ffmpeg_executable() -> str:
    """Resolve FFmpeg from env, PATH, or the installed imageio-ffmpeg package."""
    candidates = [
        os.environ.get("FFMPEG_BIN"),
        shutil.which("ffmpeg"),
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)

    try:
        import imageio_ffmpeg  # type: ignore

        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and Path(exe).is_file():
            return str(exe)
    except Exception:
        pass

    raise FileNotFoundError(
        "FFmpeg executable not found on PATH or via imageio_ffmpeg."
    )
