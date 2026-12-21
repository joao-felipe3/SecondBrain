"""
Quadros do fogo-fátuo do PixelLab (Project/adr/020-phase-10-pixel-art-direction.md), animado a partir da imagem solta. Tira as faíscas
que piscam de um quadro para o outro, monta o dano sem os riscos de golpe que vieram desenhados (o jogo já tem os dele) e
faz a chama descer até o chão na derrota, porque ele flutua.

    python scripts/action-sprites/wisp_frames.py
    python scripts/action-sprites/pixellab_actor.py scripts/action-sprites/actors/fogo-pl.json
"""
from __future__ import annotations

import shutil
from pathlib import Path

from PIL import Image

from slime_poses import body

ROOT = Path(__file__).resolve().parents[2] / "assets-raw" / "pixellab" / "fogo"
OUT = ROOT / "quadros"
FLOAT = 10  # a altura do voo, igual à do `anchor` em `fogo-pl.json`
HIT = [(1, 2), (4, 8), (4, 12), (4, 10), (4, 6), (1, 3), (0, 1), (0, 0)]  # quadro e recuo para a direita


def drawn(name: str) -> list[Image.Image]:
    return [Image.open(path).convert("RGBA") for path in sorted((ROOT / "animations" / name / "south-west").glob("*.png"))]


def moved(frame: Image.Image, right: int, down: int) -> Image.Image:
    out = Image.new("RGBA", frame.size)
    out.paste(frame, (right, down))
    return out


def main() -> None:
    hit, defeat = drawn("hit"), drawn("defeat")
    clips = {
        "idle": [body(frame) for frame in drawn("idle")],
        "walk": [body(frame) for frame in drawn("walk")],
        "attack": drawn("attack"),
        "hit": [moved(body(hit[k]), right, 0) for k, right in HIT],
        "defeat": [moved(frame, 0, min(FLOAT, 3 * k)) for k, frame in enumerate(defeat)],
    }
    shutil.rmtree(OUT, ignore_errors=True)
    for name, frames in clips.items():
        folder = OUT / name / "south-west"
        folder.mkdir(parents=True)
        for k, frame in enumerate(frames):
            frame.save(folder / f"frame_{k:03d}.png")


if __name__ == "__main__":
    main()
