"""
Personagens da história (Project/adr/020-phase-10-pixel-art-direction.md): junta os quadros do PixelLab em folhas.

    python scripts/action-sprites/story_people.py

Os originais ficam fora do git, em `assets-raw/pixellab/personagens/<nome>/<idle|gesto>/NN.png`, com o retrato da caixa de fala
em `retrato/<nome>.png`. Todos olham para a esquerda, de frente para o herói; para apontar a trilha,
a tela espelha o desenho. Grava em `Frontend/public/sprites/people/`.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "personagens"
OUT = REPO / "Frontend" / "public" / "sprites" / "people"
PEOPLE = ("agda", "brasa", "nara", "bram", "gloin", "korga", "pip", "arquivista", "ivo", "aldren")
PEOPLE += ("tome-caido", "tome", "irma", "barqueiro", "lio", "fiapo", "armadilha", "grolm-rendido", "bram-ponte")
PEOPLE += ("mineira", "barto", "nara-sentada")  # preparados pelo region_art.py
SIZE = 128
GROUND = 120  # a linha dos pés no quadro
HOLD = 2  # quantas vezes o desenho parado se repete entre uma respiração e outra
LIFT = {"armadilha": 14}  # pendurado: não encosta no chão
QUILL = "agda"  # a pena veio amarelo-vivo e passa a ser clara


def largest(frame: np.ndarray) -> np.ndarray:
    labels, count = ndimage.label(frame[..., 3] > 127, np.ones((3, 3)))
    if count > 1:
        main = 1 + np.argmax(ndimage.sum(labels > 0, labels, range(1, count + 1)))
        frame[labels != main] = 0
    return frame


def white_quill(frame: np.ndarray) -> np.ndarray:
    red, green, blue = (frame[..., k].astype(int) for k in range(3))
    bright = (red > 150) & (green > 130) & (blue < 110) & (frame[..., 3] > 127)
    light = (red[bright] + green[bright]) / 510
    frame[bright, :3] = np.stack([light * 250, light * 242, light * 220], axis=-1).astype(np.uint8)
    return frame


def frames_of(name: str, action: str) -> list[Image.Image]:
    files = sorted((RAW / name / action).glob("*.png"))
    if not files:
        sys.exit(f"erro: sem quadros em {RAW / name / action} (veja o topo deste arquivo)")
    raw = [np.asarray(Image.open(file).convert("RGBA")).copy() for file in files]
    for frame in raw:
        frame[frame[..., 3] < 128] = 0
    left, _, right, bottom = Image.fromarray(raw[0]).getbbox()
    place = (SIZE // 2 - (left + right) // 2, GROUND - LIFT.get(name, 0) - bottom)
    out = []
    for frame in raw[:-1]:  # o último é igual ao primeiro
        if name == QUILL and action == "gesto":
            frame = white_quill(frame)
        canvas = Image.new("RGBA", (SIZE, SIZE))
        canvas.paste(Image.fromarray(largest(frame)), place)
        out.append(canvas)
    return [out[0]] * HOLD + out[1:] if action == "idle" else [*out, out[0]]


def main() -> int:
    for name in PEOPLE:
        folder = OUT / name
        folder.mkdir(parents=True, exist_ok=True)
        actions = {}
        for source, action, fps, loop in (("idle", "idle", 6, True), ("gesto", "gesture", 8, False)):
            frames = frames_of(name, source)
            sheet = Image.new("RGBA", (SIZE * len(frames), SIZE))
            for k, frame in enumerate(frames):
                sheet.paste(frame, (k * SIZE, 0))
            sheet.save(folder / f"{action}.webp", "WEBP", lossless=True, quality=80, method=4)
            url = f"/sprites/people/{name}/{action}.webp"
            actions[action] = {"sheet": url, "frames": len(frames), "fps": fps, "loop": loop}
        portrait = np.asarray(Image.open(RAW / "retrato" / f"{name}.png").convert("RGBA")).copy()
        portrait[portrait[..., 3] < 128] = 0
        Image.fromarray(portrait).save(folder / "portrait.webp", "WEBP", lossless=True, quality=80, method=4)
        left, top, right, _ = frames_of(name, "idle")[0].getbbox()
        anchor = {"x": SIZE // 2, "y": GROUND, "width": right - left, "height": GROUND - top}
        manifest = {"version": 1, "actorId": f"people-{name}", "frameSize": SIZE, "layers": ["base"]}
        manifest |= {"actions": actions, "pixel": True, "anchor": anchor}
        (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print("PERSONAGEM", name, anchor)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
