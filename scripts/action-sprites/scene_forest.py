"""
Cenas da floresta (a trilha e o acampamento do Grolm) montadas com o tileset do PixelLab (prova de 12/2026, `Project/adr/020-phase-10-pixel-art-direction.md`), na mesma
grade e no mesmo esquema da sala do `scene_tiles.py`: 240×135 em peças de 16, ampliada 2× para 480×270.

    python scripts/action-sprites/scene_forest.py

O tileset é de cantos (Wang): cada vértice da grade é terra (`lower`) ou grama (`upper`), e a peça sai dos seus quatro
cantos. O original fica fora do git, em `assets-raw/pixellab/floresta/` (`tileset.png`, `tileset.json` e
`objetos/*.png`). Grava em `Frontend/public/sprites/scenes/` cada cena de SCENES: `<nome>.webp` e `<nome>.json`
(tamanho e onde cada lutador pisa).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "floresta"
OUT = REPO / "Frontend" / "public" / "sprites" / "scenes"
WIDTH, HEIGHT, T, SCALE = 240, 135, 16, 2
STANDS = {"hero": [76, 104], "enemy": [164, 98]}  # os mesmos da masmorra, em pixels da cena pequena

# vértices da grade, 16 colunas × 10 linhas: '#' é grama, '.' é terra. A trilha desce do fundo e abre na clareira.
GROUND = [
    "########..######",
    "########..######",
    "#######..#######",
    "######...#######",
    "####.......#####",
    "##............##",
    "#..............#",
    "#.............##",
    "###..........###",
    "######....######",
]

# objetos (nome, x e y do pé na cena pequena, espelhado). O fundo é uma parede de troncos; o meio fica livre para a luta.
OBJECTS = [
    ("pinheiro-grande", 6, 30, False),
    ("pinheiro-grande", 62, 26, True),
    ("pinheiro-grande", 104, 24, False),
    ("pinheiro-grande", 172, 25, True),
    ("pinheiro-grande", 226, 28, False),
    ("pinheiro-pequeno", 88, 38, False),
    ("pinheiro-pequeno", 166, 42, True),
    ("pinheiro-grande", 34, 54, False),
    ("pinheiro-grande", 204, 56, True),
    ("arbusto", 66, 50, False),
    ("arbusto", 234, 66, True),
    ("tronco", 30, 72, False),
    ("pedra", 190, 66, False),
    ("arbusto", 10, 130, True),
    ("pedra", 34, 132, True),
    ("arbusto", 222, 133, False),
]
# o acampamento goblin: a mesma clareira, fechada no fundo pela paliçada, com o sino roubado no meio
CAMP_GROUND = [
    "################",
    "################",
    "####........####",
    "###..........###",
    "##............##",
    "#..............#",
    "#..............#",
    "#..............#",
    "##............##",
    "####........####",
]
CAMP_OBJECTS = [
    ("pinheiro-grande", 14, 32, False),
    ("pinheiro-grande", 58, 24, True),
    ("pinheiro-grande", 112, 20, False),
    ("pinheiro-grande", 158, 23, True),
    ("pinheiro-grande", 206, 25, False),
    ("palicada", 66, 42, False),
    ("palicada", 110, 40, True),
    ("palicada", 154, 40, False),
    ("palicada", 198, 42, True),
    ("palicada", 240, 47, False),
    ("sino", 128, 60, False),
    ("tenda", 32, 76, False),
    ("totem", 78, 60, False),
    ("tambor", 14, 100, True),
    ("tambor", 188, 62, False),
    ("fogueira", 216, 88, False),
    ("arbusto", 10, 133, True),
    ("pedra", 226, 132, False),
]
# cena: (chão, objetos, fogo que ilumina em volta)
SCENES = {
    "floresta-px": (GROUND, OBJECTS, None),
    "floresta-chefe-px": (CAMP_GROUND, CAMP_OBJECTS, (216, 82)),
}
# claros (ou escuros) demais ao lado do pinheiro grande: quanto do brilho fica
DIM = {"pinheiro-pequeno": 0.78, "arbusto": 0.82, "palicada": 0.7, "totem": 0.85, "sino": 1.45}


def load_tiles() -> dict[str, Image.Image]:
    """As 16 peças pela chave dos cantos NW NE SW SE, com '#' (grama) e '.' (terra)."""
    sheet = Image.open(RAW / "tileset.png").convert("RGBA")
    meta = json.loads((RAW / "tileset.json").read_text(encoding="utf-8"))
    tiles = {}
    for tile in meta["tileset_data"]["tiles"]:
        key = "".join("#" if tile["corners"][c] == "upper" else "." for c in ("NW", "NE", "SW", "SE"))
        box = tile["bounding_box"]
        tiles[key] = sheet.crop((box["x"], box["y"], box["x"] + box["width"], box["y"] + box["height"]))
    return tiles


def compose(tiles: dict[str, Image.Image], ground: list[str]) -> Image.Image:
    scene = Image.new("RGBA", (WIDTH, HEIGHT))
    for row in range(len(ground) - 1):
        for col in range(len(ground[0]) - 1):
            tile = tiles[ground[row][col : col + 2] + ground[row + 1][col : col + 2]]
            scene.alpha_composite(tile, (col * T, row * T))
    return scene


def night(image: Image.Image, keep: float) -> Image.Image:
    """O verde veio vivo demais para a noite: só os pixels verdes perdem saturação (`keep` é quanto fica) e puxam para o
    frio. Terra, madeira e pedra não mudam."""
    rgba = np.asarray(image.convert("RGBA"), dtype=np.float32).copy()
    rgb = rgba[..., :3]
    green = (rgb[..., 1] > rgb[..., 0])[..., None]
    gray = (rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None]
    cool = (gray + (rgb - gray) * keep) * np.array([0.82, 0.95, 1.08], dtype=np.float32)
    rgba[..., :3] = np.where(green, cool, rgb)
    return Image.fromarray(rgba.clip(0, 255).astype(np.uint8), "RGBA")


def hang(bell: Image.Image) -> Image.Image:
    """O sino veio sem suporte: pendura numa trave entre dois postes."""
    bell = bell.crop((0, bell.height // 3, bell.width, bell.height))
    out = Image.new("RGBA", (bell.width + 22, bell.height + 18))
    draw = ImageDraw.Draw(out)
    dark, mid, lit = "#2a1a22", "#6b3f2c", "#96603a"
    for x in (2, out.width - 8):
        draw.rectangle((x, 0, x + 5, out.height - 1), fill=mid, outline=dark)
        draw.line((x + 1, 1, x + 1, out.height - 2), fill=lit)
    draw.rectangle((0, 3, out.width - 1, 8), fill=mid, outline=dark)
    draw.line((1, 4, out.width - 2, 4), fill=lit)
    out.alpha_composite(bell, (11, 8))
    return out


def load_object(name: str, flip: bool) -> Image.Image:
    """O objeto recortado rente ao desenho: o pé é o meio da borda de baixo."""
    image = Image.open(RAW / "objetos" / f"{name}.png").convert("RGBA")
    rgba = np.asarray(image).copy()
    if name == "arbusto":  # veio com uma mancha roxa de sombra no pé; a sombra é a de `plant`
        r, g, b = (rgba[..., i].astype(int) for i in range(3))
        rgba[(b > g + 20) & (r > g + 10)] = 0
    if name == "tenda":  # veio sobre uma borda de grama clara; o chão é o da cena
        r, g, b = (rgba[..., i].astype(int) for i in range(3))
        low = np.arange(rgba.shape[0])[:, None] > rgba.shape[0] * 0.68
        rgba[low & (g > r + 12) & (g > b + 12)] = 0
    rgba[..., :3] = (rgba[..., :3] * DIM.get(name, 1.0)).clip(0, 255).astype(np.uint8)
    image = Image.fromarray(rgba, "RGBA")
    image = night(image.crop(image.getbbox()), 0.6)
    if name == "sino":
        image = hang(image)
    return image.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if flip else image


def plant(scene: Image.Image, objects: list[tuple[str, int, int, bool]]) -> Image.Image:
    """Põe os objetos na cena: primeiro todas as sombras no chão, depois os desenhos, do fundo para a frente."""
    items = [(load_object(name, flip), x, y) for name, x, y, flip in sorted(objects, key=lambda o: o[2])]
    ys, xs = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    shade = np.ones((HEIGHT, WIDTH), dtype=np.float32)
    for image, x, y in items:
        rx = image.width * 0.6
        ry = min(rx * 0.32, 9)
        d = np.hypot((xs - x - 2) / rx, (ys - y + 1) / ry)
        shade = np.minimum(shade, np.where(d < 0.75, 0.5, np.where(d < 1, 0.7, 1)))
    rgb = np.asarray(scene.convert("RGB"), dtype=np.float32) * shade[..., None]
    out = Image.fromarray(rgb.astype(np.uint8), "RGB").convert("RGBA")
    for image, x, y in items:
        out.paste(image, (x - image.width // 2, y - image.height), image)
    return out


def light(scene: Image.Image, fire: tuple[int, int] | None) -> Image.Image:
    """Luar em faixas: claro no meio da clareira, escuro nos cantos e no fundo. Só o brilho muda, sem filtro de cor;
    o calor fica só em volta da fogueira, quando há uma."""
    rgb = np.asarray(scene.convert("RGB"), dtype=np.float32)
    ys, xs = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    cx, cy = (STANDS["hero"][0] + STANDS["enemy"][0]) / 2, (STANDS["hero"][1] + STANDS["enemy"][1]) / 2
    level = 0.62 + 0.7 * np.clip(1 - np.hypot((xs - cx) / 1.7, ys - cy) / 85, 0, 1)
    level = np.round(level / 0.05) * 0.05
    rgb = rgb * level[..., None]
    if fire:
        glow = np.clip(1 - np.hypot((xs - fire[0]) / 1.5, ys - fire[1]) / 40, 0, 1)
        glow = np.round(glow / 0.2) * 0.2
        rgb = rgb * (1 + glow[..., None] * np.array([0.75, 0.4, 0.1], dtype=np.float32))
    return Image.fromarray(rgb.clip(0, 255).astype(np.uint8), "RGB")


def main() -> int:
    if not (RAW / "tileset.png").is_file():
        sys.exit(f"erro: tileset não encontrado em {RAW} (veja o topo deste arquivo)")
    OUT.mkdir(parents=True, exist_ok=True)
    tiles = load_tiles()
    for scene_name, (ground, objects, fire) in SCENES.items():
        scene = light(plant(night(compose(tiles, ground), 0.5), objects), fire)
        scene = scene.resize((WIDTH * SCALE, HEIGHT * SCALE), Image.Resampling.NEAREST)
        scene.save(OUT / f"{scene_name}.webp", "WEBP", lossless=True, quality=100, method=6)
        meta = {
            "sheet": f"/sprites/scenes/{scene_name}.webp",
            "width": scene.width,
            "height": scene.height,
            "stands": {name: [v * SCALE for v in point] for name, point in STANDS.items()},
        }
        (OUT / f"{scene_name}.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        print(f"CENA {scene_name} {scene.width}x{scene.height} com o tileset do PixelLab a {SCALE}x")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
