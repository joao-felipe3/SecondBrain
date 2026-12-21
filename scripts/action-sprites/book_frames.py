"""
Quadros do Livro Faminto do PixelLab (Project/adr/020-phase-10-pixel-art-direction.md), animado a partir da imagem solta. Tira os
riscos e a fumaça que vieram desenhados, monta o "parado" e o dano com os quadros limpos e dá à mordida o salto para a frente.

    python scripts/action-sprites/book_frames.py
    python scripts/action-sprites/pixellab_actor.py scripts/action-sprites/actors/livro-pl.json
"""
from __future__ import annotations

import shutil
from pathlib import Path

from PIL import Image

from slime_poses import body

ROOT = Path(__file__).resolve().parents[2] / "assets-raw" / "pixellab" / "livro"
OUT = ROOT / "quadros"
SIDE, LEFT, TOP = 128, 24, 32  # a tela final, com folga à esquerda para o salto e em cima para a boca aberta

# (quadro, avanço para o herói, altura do salto)
BITE = [(0, 0, 0), (1, -2, 0), (2, -5, 0), (3, -7, 0), (4, 6, 8), (5, 14, 6), (6, 18, 0), (7, 18, 0), (8, 16, 0), (1, 6, 3), (0, 0, 0)]  # fmt: skip
HIT = [(1, -5, 2), (1, -10, 3), (1, -9, 0), (1, -6, 0), (2, -3, 0), (2, -1, 0), (0, 0, 0), (0, 0, 0)]


def drawn(name: str) -> list[Image.Image]:
    folder = ROOT / "animations" / name / "south-west"
    return [body(Image.open(path)) for path in sorted(folder.glob("*.png"))]


def placed(frame: Image.Image, ahead: int = 0, lift: int = 0) -> Image.Image:
    out = Image.new("RGBA", (SIDE, SIDE))
    out.paste(frame, (LEFT - ahead, TOP - lift))
    return out


def main() -> None:
    idle, bite, hit = drawn("idle"), drawn("attack2"), drawn("hit")
    clips = {
        "idle": [placed(frame) for frame in (idle[0], idle[1], idle[6], bite[1], bite[1], idle[6], idle[7], idle[0])],
        "walk": [placed(frame) for frame in drawn("walk")[:8]],
        "attack": [placed(bite[k], ahead, lift) for k, ahead, lift in BITE],
        "hit": [placed(hit[k], ahead, lift) for k, ahead, lift in HIT],
        "defeat": [placed(frame) for frame in drawn("defeat")[1:]],
    }
    shutil.rmtree(OUT, ignore_errors=True)
    for name, frames in clips.items():
        folder = OUT / name / "south-west"
        folder.mkdir(parents=True)
        for k, frame in enumerate(frames):
            frame.save(folder / f"frame_{k:03d}.png")


if __name__ == "__main__":
    main()
