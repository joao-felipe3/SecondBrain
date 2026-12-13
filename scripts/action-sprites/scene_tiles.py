"""
Sala da masmorra montada com as peças de 16×16 do pacote "16x16 DungeonTileset II" (0x72, CC0), na mesma grade de
pixels dos atores. Substitui a sala renderizada no Blender (`scene_dungeon.py`), que mesmo reduzida continuava com cara
de 3D. A luz das tochas é feita aqui: faixas de claro e escuro em volta de cada tocha (sem filtro de cor na cena toda),
e depois cada cor vai para a paleta do jogo.

    python scripts/action-sprites/scene_tiles.py

O pacote fica fora do git: baixe de https://0x72.itch.io/dungeontileset-ii e descompacte em
`assets-raw/packs/0x72-dungeon-v1.7/`. Grava `Frontend/public/sprites/scenes/masmorra.webp`, `masmorra.json` (tamanho,
onde cada lutador pisa e onde ficam as tochas) e `chama.webp` (a chama da tocha, 3 quadros, desenhada aqui).
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
from pixelate import load_palette, to_palette  # noqa: E402

PACK = REPO / "assets-raw" / "packs" / "0x72-dungeon-v1.7" / "0x72_DungeonTilesetII_v1.7"
OUT = REPO / "Frontend" / "public" / "sprites" / "scenes"
# a sala é montada em pixels do pacote (peças de 16) e depois ampliada SCALE vezes: a cena final tem 480×270 e os
# atores, com mais pixels, cabem nela com a altura de duas peças (decisão de 12/12/2026: aumentar a cena)
WIDTH, HEIGHT, T, SCALE = 240, 135, 16, 2
WALL_BOTTOM = 64  # onde a parede do fundo encontra o chão
STANDS = {"hero": [76, 104], "enemy": [164, 98]}  # em pixels do pacote; o json grava já ampliado
TORCHES = [[64, 30], [176, 30]]  # base da chama

rng = random.Random(72)
KEEP_PACK_COLORS = "--endesga" not in sys.argv


def load_tiles() -> dict[str, Image.Image]:
    atlas = Image.open(PACK / "0x72_DungeonTilesetII_v1.7.png").convert("RGBA")
    tiles = {}
    for line in (PACK / "tile_list_v1.7").read_text(encoding="utf-8").splitlines():
        parts = line.split()
        if len(parts) == 5:
            name, x, y, w, h = parts[0], *map(int, parts[1:])
            tiles[name] = atlas.crop((x, y, x + w, y + h))
    return tiles


def torch_bracket() -> Image.Image:
    """Suporte de ferro da tocha, 6×10: o cabo de madeira sai de uma argola presa na parede."""
    img = Image.new("RGBA", (6, 10))
    iron, iron_lit, wood, wood_dark = (38, 43, 68, 255), (90, 105, 136, 255), (184, 111, 80, 255), (115, 62, 57, 255)
    for y in range(0, 6):
        img.putpixel((2, y), wood)
        img.putpixel((3, y), wood_dark)
    for x in range(1, 5):
        img.putpixel((x, 0), iron_lit)
    for y in range(5, 10):
        img.putpixel((2, y), iron)
        img.putpixel((3, y), iron)
    img.putpixel((1, 7), iron)
    img.putpixel((4, 7), iron)
    return img


def flame_frames() -> Image.Image:
    """Chama de 8×12 em 3 quadros (base embaixo, no meio): miolo amarelo, borda laranja e vermelha que tremula."""
    shapes = [
        ["...r....", "...o....", "..ooo...", "..oyo...", ".ooyyo..", ".oyyyo..", ".oyyyo..", "..oyo...", "..ooo..."],
        ["....r...", "...oo...", "...oo...", "..oyo...", "..oyyo..", ".oyyyo..", ".oyyyo..", "..oyo...", "..ooo..."],
        ["..r.....", "..o.r...", "..oo....", "..oyo...", ".ooyo...", ".oyyyo..", ".oyyyo..", "..oyo...", "..ooo..."],
    ]
    colors = {"y": (254, 231, 97, 255), "o": (247, 118, 34, 255), "r": (190, 74, 47, 255)}
    strip = Image.new("RGBA", (8 * len(shapes), 12))
    for i, rows in enumerate(shapes):
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch in colors:
                    strip.putpixel((i * 8 + x, 12 - len(rows) + y), colors[ch])
    return strip


def compose(tiles: dict[str, Image.Image]) -> Image.Image:
    room = Image.new("RGBA", (WIDTH, HEIGHT), (24, 20, 37, 255))
    put = lambda name, x, y: room.alpha_composite(tiles[name], (x, y))  # noqa: E731
    cols = range(0, WIDTH, T)

    # chão: a laje lisa com algumas variações (rachadas, gastas) espalhadas
    for y in range(WALL_BOTTOM, HEIGHT, T):
        for x in cols:
            put(rng.choices(["floor_1", f"floor_{rng.randint(2, 8)}"], [0.72, 0.28])[0], x, y)

    # parede do fundo: o topo escuro e quatro fiadas de frente
    for x in cols:
        put("wall_top_mid", x, 0)
        for y in range(T, WALL_BOTTOM, T):
            put("wall_mid", x, y)

    # porta no meio, com moldura; colunas encostadas dos dois lados
    door = WIDTH // 2 - 16
    put("doors_frame_top", door, WALL_BOTTOM - 48)
    put("doors_leaf_closed", door, WALL_BOTTOM - 32)
    put("doors_frame_left", door - 16, WALL_BOTTOM - 32)
    put("doors_frame_right", door + 32, WALL_BOTTOM - 32)
    for x in (40, 184):
        put("column_wall", x, WALL_BOTTOM - 48)
    for x in (72, 152):
        put("wall_banner_red", x, 24)

    # tochas: o suporte fica na cena, a chama é animada por cima (chama.webp)
    for tx, ty in TORCHES:
        room.alpha_composite(torch_bracket(), (tx - 3, ty))

    # adereços: caixas no canto esquerdo, baú e caveiras à direita, colunas soltas na frente
    for x, y in ((4, WALL_BOTTOM - 10), (18, WALL_BOTTOM - 6), (6, WALL_BOTTOM + 6)):
        put("crate", x, y)
    put("chest_full_open_anim_f0", 208, WALL_BOTTOM + 2)
    put("skull", 196, WALL_BOTTOM + 14)
    put("skull", 44, 112)
    put("skull", 128, 120)
    for x in (0, 224):
        put("column", x, HEIGHT - 44)

    return room


def light(room: Image.Image) -> Image.Image:
    """Luz das tochas em faixas: claro perto delas, escuro nos cantos, um pouco mais de luz onde se luta. Só o
    brilho muda, e um leve tom quente perto da chama; a cor de cada coisa continua a dela."""
    rgb = np.asarray(room.convert("RGB"), dtype=np.float32)
    ys, xs = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    level = np.full((HEIGHT, WIDTH), 0.72, dtype=np.float32)
    warm = np.zeros((HEIGHT, WIDTH), dtype=np.float32)
    for tx, ty in TORCHES:
        d = np.hypot((xs - tx) / 1.0, (ys - ty) / 0.8)
        level += 0.55 * np.clip(1 - d / 75, 0, 1) ** 1.6
        warm += np.clip(1 - d / 48, 0, 1) ** 2
    cx, cy = (STANDS["hero"][0] + STANDS["enemy"][0]) / 2, (STANDS["hero"][1] + STANDS["enemy"][1]) / 2
    level += 0.35 * np.clip(1 - np.hypot((xs - cx) / 1.6, ys - cy) / 75, 0, 1)
    level -= 0.25 * np.clip((ys - 115) / 20, 0, 1)  # a frente afunda no escuro
    level = np.round(np.clip(level, 0.45, 1.3) / 0.15) * 0.15  # faixas, como luz pintada à mão
    lit = rgb * level[..., None]
    lit += np.clip(warm, 0, 1)[..., None] * np.array([38, 14, -10], dtype=np.float32) * level[..., None]
    out = Image.fromarray(lit.clip(0, 255).astype(np.uint8), "RGB").convert("RGBA")
    # o pacote já tem paleta própria, fria e coerente; levar para a ENDESGA puxava os cinzas para marrom
    return out if KEEP_PACK_COLORS else to_palette(out, load_palette(HERE / "palette.json"))


def main() -> int:
    if not PACK.is_dir():
        sys.exit(f"erro: pacote não encontrado em {PACK} (veja o topo deste arquivo)")
    big = lambda img: img.resize((img.width * SCALE, img.height * SCALE), Image.Resampling.NEAREST)  # noqa: E731
    up = lambda point: [v * SCALE for v in point]  # noqa: E731
    room = big(light(compose(load_tiles())))
    OUT.mkdir(parents=True, exist_ok=True)
    room.convert("RGB").save(OUT / "masmorra.webp", "WEBP", lossless=True, quality=100, method=6)
    big(flame_frames()).save(OUT / "chama.webp", "WEBP", lossless=True, quality=100, method=6)
    stands = {name: up(point) for name, point in STANDS.items()}
    meta = {
        "sheet": "/sprites/scenes/masmorra.webp",
        "width": room.width,
        "height": room.height,
        "stands": stands,
        "torches": [up(t) for t in TORCHES],
        "flame": {"sheet": "/sprites/scenes/chama.webp", "frames": 3, "width": 8 * SCALE, "height": 12 * SCALE},
    }
    (OUT / "masmorra.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"CENA {room.width}x{room.height} com peças do 0x72 a {SCALE}x, pés em {stands}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
