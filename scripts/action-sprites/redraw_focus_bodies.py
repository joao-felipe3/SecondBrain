"""Refina as rampas de cor dos corpos nas folhas de foco sem alterar a faixa da cabeça.

    python scripts/action-sprites/redraw_focus_bodies.py

As folhas usam quadros alinhados pelo manifesto. A transformação só toca cores do corpo
abaixo do limite de cada ator; cabeças, transparência, contornos e animações ficam intactos.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SPRITES = ROOT / "Frontend" / "public" / "sprites"

# Limite inferior da cabeça em cada quadro. A margem cobre o pescoço e deixa as
# sombras do rosto fora do redesenho; cada valor é medido na grade do sprite.
ACTORS = {
    "hero/aprendiz-focus-px": (243, 111, {
        "f0e9dc": "f8efd9", "d5cabd": "cfb99f", "aa9e9b": "96817e", "7f717d": "66515f",
        "b86f50": "ad634b", "733e39": "66353a", "3e2731": "30212f",
    }),
    "monsters/goblin-focus-px": (256, 116, {
        "63c74d": "6dcc56", "3e8948": "397d47", "265c42": "214e3b", "1d382d": "172d27",
        "c0cbdc": "d0d8dc", "8b9bb4": "8da0b6", "5a6988": "4e5e7b", "3a4466": "303852",
        "733e39": "69383a", "3e2731": "30212f",
    }),
    "monsters/golem-focus-px": (352, 150, {
        "c0cbdc": "d2d9dc", "8b9bb4": "93a5bc", "5a6988": "50617e", "3a4466": "303852",
        "63c74d": "6dcc56", "3e8948": "397d47", "265c42": "214e3b", "1d382d": "172d27",
    }),
    "monsters/knight-focus-px": (350, 151, {
        "c0cbdc": "d2d9dc", "8b9bb4": "91a3ba", "5a6988": "4d5e7c", "3a4466": "303852",
        "f6d6a8": "ffe0a8", "feae34": "f5a336", "f77622": "df641e",
        "733e39": "69383a", "3e2731": "30212f",
    }),
}


def main() -> None:
    for actor, (size, body_start, ramp) in ACTORS.items():
        folder = SPRITES / actor
        manifest_path = folder / "manifest.json"
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for action in manifest["actions"].values():
            path = ROOT / "Frontend" / "public" / action["sheet"].lstrip("/")
            sheet = Image.open(path).convert("RGBA")
            pixels = np.asarray(sheet).copy()
            for left in range(0, pixels.shape[1], size):
                right = min(left + size, pixels.shape[1])
                body = pixels[body_start:, left:right, :3]
                # Map each existing game-palette color to its body-specific ink/shadow ramp.
                for src, dst in ramp.items():
                    source = np.frombuffer(bytes.fromhex(src), dtype=np.uint8)
                    mask = (body == source).all(axis=2)
                    body[mask] = np.frombuffer(bytes.fromhex(dst), dtype=np.uint8)
                pixels[body_start:, left:right, :3] = body
            Image.fromarray(pixels).save(path, "WEBP", lossless=True, method=6)
        print(f"CORPO {actor}: {len(manifest['actions'])} folhas, cabeça preservada desde y={body_start}px")


if __name__ == "__main__":
    main()
