"""Grava nas tiras de fogo da lareira da taverna a cor que antes era um `filter` do CSS, refeito a cada quadro.

Uso: python scripts/shop-scene/bake_hearth_fire.py
As contas são as da especificação do CSS (saturate, hue-rotate e brightness, em sRGB, com corte entre um e outro).
"""

from math import cos, radians, sin
from pathlib import Path

import numpy as np
from PIL import Image

IMG = Path(__file__).resolve().parents[2] / "assets" / "img"
LUMA = np.array([0.213, 0.715, 0.072])


def saturate(s: float) -> np.ndarray:
    return np.tile(LUMA * (1 - s), (3, 1)) + np.eye(3) * s


def hue_rotate(deg: float) -> np.ndarray:
    c, s = cos(radians(deg)), sin(radians(deg))
    luma = np.tile(LUMA, (3, 1))
    turn = np.array([[-0.213, -0.715, 0.928], [0.143, 0.140, -0.283], [-0.787, 0.715, 0.072]])
    return luma + c * (np.eye(3) - luma) + s * turn


BAKES = {
    "hearth-fire-front-16.png": [saturate(1.7), hue_rotate(-8)],
    "hearth-fire-back-16.png": [saturate(2.1), hue_rotate(-16), np.eye(3) * 0.9],
}


def main() -> None:
    source = np.asarray(Image.open(IMG / "fire-spritesheet-16.png").convert("RGBA"), dtype=float)
    for name, steps in BAKES.items():
        rgb = source[..., :3] / 255
        for matrix in steps:
            rgb = np.clip(rgb @ matrix.T, 0, 1)
        out = np.dstack([np.round(rgb * 255), source[..., 3]]).astype(np.uint8)
        Image.fromarray(out, "RGBA").save(IMG / name, optimize=True)
        print(name, (IMG / name).stat().st_size)


if __name__ == "__main__":
    main()
