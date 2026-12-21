"""
Mapa da campanha (Project/adr/020-phase-10-pixel-art-direction.md, etapa 6): o pergaminho e os marcos do PixelLab prontos para o `CampaignMap.vue`.

    python scripts/action-sprites/campaign_map.py

Os originais ficam fora do git, em `assets-raw/pixellab/mapa/`. Aqui nascem, sem gastar gerações, a ponte que faltava no rio, a
névoa de cada região, os marcos fechados e o medalhão com o rosto do herói. Grava em `Frontend/public/sprites/map/`.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "mapa"
SPRITES = REPO / "Frontend" / "public" / "sprites"
OUT = SPRITES / "map"
MAP = "mapa-2.png"
# na ordem da campanha, que é a ordem das colunas em `marcos.webp`
MARKS = ["marco-floresta-1.png", "marco-minas-1.png", "marco-pantano-1.png", "marco-ruinas-2.png", "marco-salao-2.png"]
HEROES = ["aprendiz-pl", "escudeiro-pl"]
# a névoa de cada região: manchas (centro x, centro y, raio x, raio y). A floresta já começa aberta
FOG = {
    "minas": [(84, 66, 92, 62)],
    "pantano": [(284, 214, 78, 58)],
    "ruinas": [(300, 62, 78, 60)],
    "salao": [(424, 66, 64, 88)],
}
FRAME = (16, 17, 464, 264)  # o desenho por dentro da borda do pergaminho
PEAKS = [(50, 4, 90, 17), (112, 6, 150, 17), (314, 8, 342, 17), (420, 4, 428, 17)]  # o que passa por cima da borda
FOG_TONES = np.array([(0, 0, 0, 0), (112, 124, 148, 158), (146, 158, 180, 204), (182, 192, 208, 235)])
DOTS = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16
GOLD, BROWN, DARK, SKY = (247, 196, 84, 255), (92, 48, 30, 255), (40, 24, 28, 255), (88, 118, 140, 255)


def save(image: Image.Image, name: str) -> None:
    image.save(OUT / f"{name}.webp", "WEBP", lossless=True, quality=80, method=4)


def add_bridge(chart: Image.Image) -> None:
    """A trilha das ruínas parava na beira do rio: usa a mesma passarela de madeira do pântano."""
    planks = chart.crop((225, 239, 248, 263))
    chart.paste(planks, (247, 128))


def fog(chart: np.ndarray, blobs: list[tuple[int, int, int, int]]) -> Image.Image:
    height, width = chart.shape[:2]
    rows, cols = np.indices((height, width))
    noise = Image.fromarray((np.random.default_rng(3).random((12, 20)) * 255).astype(np.uint8))
    cloud = np.asarray(noise.resize((width, height), Image.Resampling.BICUBIC)).astype(float) / 255
    distance = np.min([np.hypot((cols - x) / rx, (rows - y) / ry) for x, y, rx, ry in blobs], axis=0)
    amount = np.clip(1.35 - distance + (cloud - 0.5) * 0.9, 0, 1)
    inside = np.zeros((height, width), bool)
    left, top, right, bottom = FRAME
    inside[top:bottom, left:right] = True
    drawn = chart[..., 0].astype(int) - chart[..., 2] < 45  # o pergaminho é bege; os picos e as torres, não
    for left, top, right, bottom in PEAKS:
        inside[top:bottom, left:right] |= drawn[top:bottom, left:right]
    level = np.clip(np.round(amount * 3 + DOTS[rows % 4, cols % 4] - 0.5), 0, 3).astype(int) * inside
    return Image.fromarray(FOG_TONES[level].astype(np.uint8), "RGBA")


def closed(mark: Image.Image) -> Image.Image:
    """A região ainda não abriu: o marco é só pedra apagada."""
    pixels = np.asarray(mark).astype(float).copy()
    light = pixels[..., :3] @ np.array([0.3, 0.59, 0.11])
    pixels[..., :3] = np.clip(light[..., None] * np.array([0.5, 0.56, 0.68]) + 14, 0, 255)
    return Image.fromarray(pixels.astype(np.uint8), "RGBA")


def medallion(hero: str) -> Image.Image:
    folder = SPRITES / "hero" / hero
    size = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))["frameSize"]
    body = Image.open(folder / "idle.webp").convert("RGBA").crop((0, 0, size, size))
    body = body.crop(body.getbbox())
    r = 17
    pin = Image.new("RGBA", (2 * r + 1, 2 * r + 10))
    draw = ImageDraw.Draw(pin)
    draw.polygon([(r - 7, 2 * r - 3), (r + 7, 2 * r - 3), (r, 2 * r + 8)], fill=BROWN)
    for radius, color in ((r, DARK), (r - 1, GOLD), (r - 3, BROWN), (r - 4, SKY)):
        draw.ellipse((r - radius, r - radius, r + radius, r + radius), fill=color)
    head = np.flatnonzero((np.asarray(body)[:20, :, 3] > 127).any(axis=0))
    left = (head[0] + head[-1]) // 2 - r + 1
    face = np.asarray(body.crop((left, 0, left + 2 * r + 1, 2 * r + 1))).copy()
    hole = Image.new("L", (2 * r + 1, 2 * r + 1))
    ImageDraw.Draw(hole).ellipse((4, 4, 2 * r - 4, 2 * r - 4), fill=255)
    face[..., 3] = np.minimum(face[..., 3], np.asarray(hole))
    pin.alpha_composite(Image.fromarray(face))
    return pin


def main() -> int:
    missing = [name for name in [MAP, *MARKS] if not (RAW / name).is_file()]
    if missing:
        sys.exit(f"erro: {', '.join(missing)} não encontrados em {RAW} (veja o topo deste arquivo)")
    OUT.mkdir(exist_ok=True)
    chart = Image.open(RAW / MAP).convert("RGB")
    add_bridge(chart)
    save(chart, "campanha")
    for region, blobs in FOG.items():
        save(fog(np.asarray(chart), blobs), f"nevoa-{region}")
    marks = Image.new("RGBA", (48 * len(MARKS), 96))  # em cima os abertos, embaixo os fechados
    for column, name in enumerate(MARKS):
        mark = Image.open(RAW / name).convert("RGBA")
        marks.paste(mark, (column * 48, 0))
        marks.paste(closed(mark), (column * 48, 48))
    save(marks, "marcos")
    for hero in HEROES:
        save(medallion(hero), f"medalhao-{hero}")
    print("MAPA", *sorted(f.name for f in OUT.iterdir()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
