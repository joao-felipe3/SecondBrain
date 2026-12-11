"""
Blender batch renderer for SecondBrain 2D Action Sprites (Fase 10, Fatia 7, item 46).
Usage:
  blender -b rig.blend -P scripts/action-sprites/blender_render.py -- --out ./tmp/frames --size 256
"""
import argparse
import os
import sys

try:
    import bpy  # type: ignore
except ImportError:
    bpy = None


ACTIONS = [
    "idle",
    "run",
    "attack",
    "defend",
    "hit",
    "victory",
    "gather",
    "flee",
    "hide",
]


def setup_three_quarter_camera(size: int) -> None:
    if bpy is None:
        return
    scene = bpy.context.scene
    scene.render.engine = "CYCLES" if "CYCLES" in [e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.resolution_x = size
    scene.render.resolution_y = size

    cam = scene.camera
    if cam is not None:
        cam.location = (3.2, -3.2, 2.0)
        cam.rotation_euler = (1.15, 0.0, 0.785398)


def render_all(out_dir: str, size: int) -> None:
    if bpy is None:
        raise RuntimeError("Este script deve ser executado dentro do Blender (`blender -b ... -P ...`).")
    setup_three_quarter_camera(size)
    scene = bpy.context.scene
    os.makedirs(out_dir, exist_ok=True)

    for action_name in ACTIONS:
        action = bpy.data.actions.get(action_name)
        if action is None:
            continue
        armature = next((obj for obj in bpy.data.objects if obj.type == "ARMATURE"), None)
        if armature and armature.animation_data:
            armature.animation_data.action = action
        action_dir = os.path.join(out_dir, action_name)
        os.makedirs(action_dir, exist_ok=True)
        start, end = int(action.frame_range[0]), int(action.frame_range[1])
        for frame in range(start, end + 1):
            scene.frame_set(frame)
            scene.render.filepath = os.path.join(action_dir, f"frame_{frame:04d}.png")
            bpy.ops.render.render(write_still=True)


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="./tmp/action-frames")
    parser.add_argument("--size", type=int, default=256)
    args = parser.parse_args(argv)
    render_all(args.out, args.size)


if __name__ == "__main__":
    main()
