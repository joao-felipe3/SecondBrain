#!/usr/bin/env python
"""
Amplia as folhas de um ator que não passa pelo Blender (o slime é desenhado em 2D), com o mesmo método das cabeças:

    python scripts/action-sprites/upscale_actor.py monsters/slime-px monsters/slime-focus-px 1.6
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

from pixelate import upscale

PUBLIC = Path(__file__).resolve().parents[2] / "Frontend" / "public"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 4:
        sys.exit("uso: python scripts/action-sprites/upscale_actor.py <ator> <novo ator> <fator>")
    source, target, factor = sys.argv[1], sys.argv[2], float(sys.argv[3])
    manifest = json.loads((PUBLIC / "sprites" / source / "manifest.json").read_text(encoding="utf-8"))
    size = manifest["frameSize"]
    new_size = round(size * factor)
    folder = PUBLIC / "sprites" / target
    folder.mkdir(parents=True, exist_ok=True)
    for name, action in manifest["actions"].items():
        sheet = Image.open(PUBLIC / action["sheet"].lstrip("/")).convert("RGBA")
        # quadro a quadro, para um não vazar no vizinho
        frames = [
            upscale(sheet.crop((x, y, x + size, y + size)), factor)
            for y in range(0, sheet.height, size)
            for x in range(0, sheet.width, size)
        ]
        columns = sheet.width // size
        out = Image.new("RGBA", (columns * new_size, sheet.height // size * new_size), (0, 0, 0, 0))
        for i, frame in enumerate(frames):
            out.paste(frame, (i % columns * new_size, i // columns * new_size))
        out.save(folder / f"{name}.webp", "WEBP", lossless=True, method=6)
        action["sheet"] = f"/sprites/{target}/{name}.webp"
    manifest["actorId"] = target.replace("/", "-")
    manifest["frameSize"] = new_size
    manifest["anchor"] = {key: round(value * factor) for key, value in manifest["anchor"].items()}
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"{target}: {len(manifest['actions'])} folhas, quadro {new_size}px")
    return 0


if __name__ == "__main__":
    sys.exit(main())
