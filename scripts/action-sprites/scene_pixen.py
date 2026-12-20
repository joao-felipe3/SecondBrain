"""
Cenas de luta geradas inteiras no PixelLab (`create_image_pixen`, 480×272), na mesma resolução dos personagens. As da
`scene_forest.py` são montadas em 240×135 e ampliadas, e por isso têm pixels com o dobro do tamanho.

    python scripts/action-sprites/scene_pixen.py

Os originais ficam fora do git, em `assets-raw/pixellab/cenas/`. Aqui saem as duas linhas que sobram e três detalhes: as
tochas da frente do acampamento, um brilho solto na parede da mina e o fogo do salão, que na história está apagado. Os
arquivos com `r` já vêm retocados: sino e luz de Orvalho, riscos no chão da ponte e a ponte caída, colada na cena inteira,
fogo apagado e nome riscado na Árvore dos Nomes, e o sino sem badalo.
Grava em `Frontend/public/sprites/scenes/`.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "cenas"
OUT = REPO / "Frontend" / "public" / "sprites" / "scenes"
WIDTH, HEIGHT = 480, 270
# cena: arquivo original
SCENES = {
    "trilha-px": "trilha-1.png",
    "acampamento-px": "acampamento-6.png",
    "minas-px": "mina-trilha-1.png",
    "forja-px": "mina-forja-1.png",
    "pantano-px": "pantano-1.png",
    "bruxa-px": "bruxa-1.png",
    "patio-px": "patio-2.png",
    "biblioteca-px": "biblioteca-2.png",
    "estrada-px": "estrada-1.png",
    "salao-px": "salao-2.png",
    "pausa-px": "pausa-1.png",
    "arvore-px": "arvore-2r.png",
    "orvalho-px": "orvalho-4r.png",
    "orvalho-mudo-px": "orvalho-mudo-r.png",
    "ponte-px": "ponte-1r.png",
    "ponte-caida-px": "ponte-caida-1r.png",
}
# as duas tochas na beirada de baixo do acampamento ficariam atrás de quem luta na frente delas
TORCHES = [(160, 242, 232, 272, 232), (320, 242, 386, 272, 232)]  # área e de que coluna copiar o chão liso

# as três tochas e o lustre do salão
FLAMES = [(108, 28, 132, 56), (384, 28, 406, 56), (462, 122, 480, 156), (256, 18, 318, 44)]


def drop_torches(scene: Image.Image) -> None:
    for left, top, right, bottom, source in TORCHES:
        scene.paste(scene.crop((source, top, source + right - left, bottom)), (left, top))


def fill_cart(scene: Image.Image) -> None:
    """Na mina veio um brilho azul sem dono na parede: vira a luz de cristais em cima do vagonete."""
    scene.paste(scene.crop((50, 34, 72, 47)), (161, 31))
    scene.paste(scene.crop((50, 41, 72, 47)), (161, 42))
    cluster = scene.crop((42, 49, 73, 75)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    rgb = np.asarray(cluster).astype(int)
    bright = (rgb[..., 2] > 170) & (rgb[..., 2] > rgb[..., 0] + 40)
    around = bright.copy()
    for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
        around |= np.roll(bright, step, axis)
    mask = bright | (around & (rgb.max(axis=-1) < 60))
    scene.paste(cluster, (148, 29), Image.fromarray((mask * 255).astype(np.uint8)))



def snuff(scene: Image.Image) -> None:
    """Apaga as tochas e o lustre do salão: a chama vira a pedra de trás, e a pedra iluminada volta a ser fria."""
    pixels = np.asarray(scene).astype(float).copy()
    for left, top, right, bottom in FLAMES:
        area = pixels[top:bottom, left:right]
        light = area @ np.array([0.3, 0.59, 0.11])
        warmth = area[..., 0] - area[..., 2]
        flame = (area[..., 0] > 150) & (warmth > 45)
        lit = (warmth > 12) & ~flame
        area[flame] = np.median(area[~flame & (light < 130)], axis=0)
        area[lit] = np.clip(light[lit][:, None] * np.array([0.66, 0.76, 0.9]), 0, 255)
    scene.paste(Image.fromarray(pixels.astype(np.uint8)))


TOUCH_UP = {"acampamento-px": drop_torches, "minas-px": fill_cart, "salao-px": snuff}


def main() -> int:
    missing = [name for name in SCENES.values() if not (RAW / name).is_file()]
    if missing:
        sys.exit(f"erro: {', '.join(missing)} não encontrados em {RAW} (veja o topo deste arquivo)")
    for name, source in SCENES.items():
        scene = Image.open(RAW / source).convert("RGB")
        if name in TOUCH_UP:
            TOUCH_UP[name](scene)
        top = (scene.height - HEIGHT) // 2
        scene.crop((0, top, WIDTH, top + HEIGHT)).save(OUT / f"{name}.webp", "WEBP", lossless=True, quality=100, method=6)
        print(f"CENA {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
