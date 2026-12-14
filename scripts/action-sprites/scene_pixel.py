"""
Renderiza a sala de masmorra no Blender e a reduz a pixel art (prova da direção de arte de 12/12/2026).

    python scripts/action-sprites/scene_pixel.py

Chama `scene_dungeon.py`, reduz o render (4×) pela média, tira uma paleta curta sem pontilhado e grava em
`Frontend/public/sprites/scenes/`: `masmorra.webp` e `masmorra.json`, com o tamanho e o ponto do chão onde o herói e o
inimigo ficam (em pixels da cena, calculados pela mesma câmera da sala).
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
from build import find_blender  # noqa: E402
from pixelate import load_palette, to_palette  # noqa: E402

OUT = REPO / "Frontend" / "public" / "sprites" / "scenes"
RAW = REPO / "assets-raw" / "scenes" / "masmorra-4x.png"
# os mesmos números de scene_dungeon.py
PX_PER_M, WIDTH, HEIGHT, SUPER = 38, 360, 200, 4
ELEVATION = math.radians(30)
TARGET = (0.0, 1.3, 0.5)
# onde cada um pisa, em metros no chão da sala (x para a direita, y para o fundo)
STANDS = {"hero": (-1.7, 0.7), "enemy": (1.7, 1.2)}


def to_screen(x: float, y: float, z: float = 0.0) -> tuple[int, int]:
    """Ponto da sala → pixel da cena (câmera ortográfica 30° acima, olhando para o fundo)."""
    dx, dy, dz = x - TARGET[0], y - TARGET[1], z - TARGET[2]
    up = dy * math.sin(ELEVATION) + dz * math.cos(ELEVATION)
    return round(WIDTH / 2 + dx * PX_PER_M), round(HEIGHT / 2 - up * PX_PER_M)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    RAW.parent.mkdir(parents=True, exist_ok=True)
    render = subprocess.run(
        [find_blender(), "-b", "--factory-startup", "--python-exit-code", "1",
         "-P", str(HERE / "scene_dungeon.py"), "--", str(RAW)],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )  # fmt: skip
    if render.returncode != 0:
        print("\n".join((render.stdout + render.stderr).splitlines()[-30:]), file=sys.stderr)
        return render.returncode

    big = Image.open(RAW).convert("RGB")
    small = big.resize((WIDTH, HEIGHT), Image.Resampling.BOX)
    # a mesma paleta dos atores, cor a cor (agrupa primeiro, para não manchar)
    grouped = small.quantize(colors=36, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGBA")
    flat = to_palette(grouped, load_palette(HERE / "palette.json")).convert("RGB")
    OUT.mkdir(parents=True, exist_ok=True)
    flat.save(OUT / "masmorra.webp", "WEBP", lossless=True, quality=100, method=6)
    meta = {
        "sheet": "/sprites/scenes/masmorra.webp",
        "width": WIDTH,
        "height": HEIGHT,
        "pxPerM": PX_PER_M,
        "stands": {name: list(to_screen(x, y)) for name, (x, y) in STANDS.items()},
    }
    (OUT / "masmorra.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"CENA {WIDTH}x{HEIGHT}, pés em {meta['stands']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
