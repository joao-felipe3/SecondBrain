"""
Quadros do slime do PixelLab (Project/adr/020-phase-10-pixel-art-direction.md). Sem braços nem pernas, ele não anima por esqueleto:
parado, andar, dano e o achatar saem do desenho parado, achatado, esticado e inclinado aqui; o bote (`lunge`) e a derrota
(`melt`) vêm do PixelLab. Tudo é feito no tamanho original e reduzido no fim, para o slime ficar na metade do herói.

    python scripts/action-sprites/slime_poses.py
    python scripts/action-sprites/pixellab_actor.py scripts/action-sprites/actors/slime-pl.json
"""
from __future__ import annotations

import shutil
from math import cos, pi
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / "assets-raw" / "pixellab" / "slime-2"
OUT = ROOT / "quadros"
SCALE = 0.65
WIDTH, HEIGHT, MIDDLE, FOOT = 176, 80, 96, 77  # a tela de trabalho; o bote vem com o meio em 74
SIDE = 116  # o quadro final, quadrado

# (largura, altura, inclinação para o herói, salto), em relação ao desenho parado
IDLE = [(1 + 0.035 * b, 1 - 0.07 * b, 0, 0) for b in ((1 - cos(2 * pi * k / 12)) / 2 for k in range(12))]
WALK = [
    (1.0, 1.0, 0, 0), (1.12, 0.84, -4, 0), (1.2, 0.74, -6, 0), (1.04, 0.95, 8, 0),
    (0.95, 1.07, 16, 5), (1.0, 1.0, 14, 3), (1.16, 0.8, 4, 0), (1.07, 0.92, 2, 0),
]  # fmt: skip
HIT = [
    (0.96, 1.0, -18, 0), (0.92, 1.04, -26, 0), (1.06, 0.88, -14, 0), (1.16, 0.78, -2, 0),
    (1.04, 0.94, 8, 0), (0.98, 1.03, 4, 0), (1.04, 0.95, 0, 0), (1.0, 1.0, 0, 0),
]  # fmt: skip
SQUASH = [(1.06, 0.9, -1, 0), (1.14, 0.78, -3, 0)]


def body(image: Image.Image) -> Image.Image:
    """Só a maior mancha: o PixelLab solta gotas e folhas em volta, que piscam de um quadro para o outro."""
    rgba = np.asarray(image.convert("RGBA")).copy()
    todo = {(int(y), int(x)) for y, x in zip(*np.nonzero(rgba[..., 3] > 127))}
    best: list[tuple[int, int]] = []
    while todo:
        stack, patch = [todo.pop()], []
        while stack:
            y, x = stack.pop()
            patch.append((y, x))
            for spot in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if spot in todo:
                    todo.remove(spot)
                    stack.append(spot)
        best = max(best, patch, key=len)
    keep = np.zeros(rgba.shape[:2], dtype=bool)
    keep[tuple(np.array(best).T)] = True
    rgba[~keep] = 0
    return Image.fromarray(rgba, "RGBA")


def pose(still: Image.Image, wide: float, tall: float, lean: float, lift: int) -> Image.Image:
    """Deforma mantendo a base no chão: cada linha anda para o lado mais quanto mais alta."""
    size = (round(still.width * wide), round(still.height * tall))
    bent = still.resize(size, Image.Resampling.NEAREST)
    out = Image.new("RGBA", (WIDTH, HEIGHT))
    for y in range(size[1]):
        x = round(MIDDLE - size[0] / 2 - lean * (1 - y / size[1]) ** 1.3)
        out.paste(bent.crop((0, y, size[0], y + 1)), (x, FOOT - lift - size[1] + y))
    return out


def reduce(image: Image.Image) -> Image.Image:
    """Reduz sem misturar a cor do fundo transparente nas bordas."""
    rgba = np.asarray(image).astype(np.float32).copy()
    rgba[..., :3] *= rgba[..., 3:] / 255
    size = (round(WIDTH * SCALE), round(HEIGHT * SCALE))
    bands = [Image.fromarray(rgba[..., k]).resize(size, Image.Resampling.LANCZOS) for k in range(4)]
    small = np.stack([np.asarray(band) for band in bands], axis=-1)
    solid = small[..., 3] > 127
    color = np.clip(small[..., :3] * 255 / np.maximum(small[..., 3:], 1), 0, 255)
    rgba = np.dstack([np.where(solid[..., None], color, 0), solid * 255]).astype(np.uint8)
    out = Image.new("RGBA", (SIDE, SIDE))
    out.paste(Image.fromarray(rgba, "RGBA"), ((SIDE - size[0]) // 2, SIDE - size[1] - 4))
    return out


def drawn(name: str) -> list[Image.Image]:
    """Os quadros do PixelLab, levados para a tela de trabalho."""
    frames = []
    for path in sorted((ROOT / "animations" / name / "south-west").glob("*.png")):
        out = Image.new("RGBA", (WIDTH, HEIGHT))
        out.paste(body(Image.open(path)), (MIDDLE - 74, 0))
        frames.append(out)
    return frames


def flatten(frame: Image.Image, tall: float) -> Image.Image:
    out = Image.new("RGBA", frame.size)
    height = round(FOOT * tall)
    out.paste(frame.crop((0, 0, WIDTH, FOOT)).resize((WIDTH, height), Image.Resampling.NEAREST), (0, FOOT - height))
    return out


def main() -> None:
    still = Image.open(ROOT / "v2.png").convert("RGBA")
    still = still.crop(still.getbbox())
    melt = drawn("melt")
    clips = {name: [pose(still, *step) for step in steps] for name, steps in
             {"idle": IDLE, "walk": WALK, "hit": HIT, "squash": SQUASH}.items()}  # fmt: skip
    clips["lunge"] = drawn("lunge")
    clips["melt"] = [flatten(frame, 1 - 0.32 * k / (len(melt) - 1)) for k, frame in enumerate(melt)]
    shutil.rmtree(OUT, ignore_errors=True)
    for name, frames in clips.items():
        folder = OUT / name / "south-west"
        folder.mkdir(parents=True)
        for k, frame in enumerate(frames):
            reduce(frame).save(folder / f"frame_{k:03d}.png")


if __name__ == "__main__":
    main()
