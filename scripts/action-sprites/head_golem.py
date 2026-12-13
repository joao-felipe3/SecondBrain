"""
Cabeça do golem desenhada em pixel art, no mesmo esquema da do herói e da do goblin: o corpo vem do render 3D
reduzido e `pixelate.py` cola sobre o peito a direção certa em cada quadro.

    python scripts/action-sprites/head_golem.py

Um bloco de pedra baixo, com o cenho pesado avançando sobre duas frestas acesas, queixo quadrado, uma rachadura e um
tufo de musgo. Saída: `assets-raw/heads/golem.png` (8 direções, 0° = de frente, 90° = virado para a direita da tela),
`golem.json` e `golem-conferencia.png`.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "assets-raw" / "heads"
W, H = 34, 28
CX, CY = 17, 13  # meio do crânio
NECK_Y = CY + 6  # a linha que vai sobre o pescoço: o queixo cobre o alto do peito
YAWS = [0, 45, 90, 135, 180, 225, 270, 315]

C = {
    "K": (24, 20, 37),  # contorno
    "L": (192, 203, 220),  # pedra na luz
    "S": (139, 155, 180),  # pedra
    "D": (90, 105, 136),  # pedra na sombra
    "V": (58, 68, 102),  # fendas
    "G": (99, 199, 77),  # musgo
    "g": (62, 137, 72),  # musgo na sombra
    "O": (247, 118, 34),  # brasa
    "Y": (254, 231, 97),  # centro do olho
}

SKULL = (11.0, 9.0)  # meio-eixos do bloco
CORNERS = 3.2  # quanto maior, mais quadrado
FACE_SHIFT = 6.0  # quanto os traços andam para o lado quando a cabeça vira 90°


def put(g, x, y, ch, only=None) -> None:
    x, y = int(round(x)), int(round(y))
    if 0 <= x < W and 0 <= y < H and (only is None or g[y][x] in only):
        g[y][x] = ch


def block(x: float, y: float, cx: float, cy: float, rx: float, ry: float) -> bool:
    return abs((x + 0.5 - cx) / rx) ** CORNERS + abs((y + 0.5 - cy) / ry) ** CORNERS <= 1.0


def draw_golem(yaw_deg: float) -> list[list[str]]:
    a = math.radians(yaw_deg)
    front, side = math.cos(a), math.sin(a)
    g = [["." for _ in range(W)] for _ in range(H)]
    rx, ry = SKULL

    for y in range(H):
        for x in range(W):
            if not block(x, y, CX, CY, rx, ry):
                continue
            nx, ny = (x + 0.5 - CX) / rx, (y + 0.5 - CY) / ry
            g[y][x] = "L" if ny < -0.55 and nx < 0.5 else "D" if nx > 0.55 or ny > 0.6 else "S"

    # queixo: um bloco mais largo embaixo, separado por uma fenda
    jx = CX + side * 2.0
    for y in range(CY + 4, CY + 10):
        for x in range(W):
            if block(x, y, jx, CY + 6.5, rx * 0.82, 3.4):
                g[y][x] = "D" if x + 0.5 - jx > rx * 0.4 or y >= CY + 8 else "S"
    for x in range(W):  # a fenda entre o bloco e o queixo sobe e desce
        put(g, x, CY + 4 + (0, 0, 1, 1, 0, -1, 0)[x % 7], "V", only="SDL")
    for dx, dy in ((-8, -1), (-7, 2), (8, 1), (6, -6), (-6, -6), (9, 6), (-8, 7), (7, 3)):  # grãos da pedra
        put(g, CX + dx, CY + dy, "D", only="SL")

    if front > -0.2:
        fx = CX + side * FACE_SHIFT
        half = 8.0 * max(front, 0.55)
        # cenho pesado: uma barra clara em cima e a sombra embaixo dela
        for dx in range(int(-half) - 1, int(half) + 2):
            droop = 1 if abs(dx) < 2 else 0  # o meio desce: cara fechada
            put(g, fx + dx, CY - 4 + droop, "L", only="SDL")
            put(g, fx + dx, CY - 3 + droop, "D", only="SDL")
            put(g, fx + dx, CY - 2 + droop, "V", only="SDL")
        # olhos: frestas acesas de 3×2
        for eye in (-1, 1):
            if eye * side < 0 and abs(side) > 0.75:
                continue
            ex = int(round(fx + eye * 4.2 * max(front, 0.35) - 1))
            for dx in range(3):
                put(g, ex + dx, CY - 1, "O")
                put(g, ex + dx, CY, "O" if dx != 1 else "Y")
            put(g, ex + 1, CY - 1, "Y")
            for dx in range(-1, 4):
                put(g, ex + dx, CY + 1, "V", only="SDL")
        # boca: uma fenda irregular no queixo
        for i, dx in enumerate(range(-3, 4)):
            put(g, jx + side * 2 + dx * max(front, 0.5), CY + 6 + (i % 3 == 1), "V", only="SDL")

    # rachadura que desce do alto e muda de lado com o ângulo
    cx = CX - 4 * math.cos(a + 0.7)
    for i, (dx, dy) in enumerate([(0, -8), (0, -7), (1, -6), (1, -5), (0, -4)]):
        put(g, cx + dx, CY + dy, "V", only="SDL")
    if front <= -0.2:
        for dx, dy in [(3, -3), (4, -2), (4, -1), (3, 0), (-4, 1), (-5, 2), (-4, 3)]:
            put(g, CX + dx, CY + dy, "V", only="SDL")

    # musgo: um tufo no alto, escorrendo de um lado
    mx = CX + 3 * math.cos(a) - 1
    for dx in range(-4, 5):
        top = CY - int(ry) - (1 if dx % 3 == 0 else 0)
        for dy in range(0, 3 - abs(dx) // 3):
            put(g, mx + dx, top + dy, "G" if dy == 0 and dx < 2 else "g")
    for dy in range(3, 6):
        put(g, mx + 3, CY - int(ry) + dy - 1, "g", only="SDL")

    # lascas: pedaços arrancados das quinas, para não parecer uma caixa lisa
    for dx, dy in ((-10, -7), (-9, -8), (-10, -6), (-8, -8), (10, -4), (10, -3), (9, -4), (-11, 2), (-10, 2), (8, 9), (7, 9), (8, 8)):
        put(g, CX + dx, CY + dy, ".")

    solid = [[c != "." for c in row] for row in g]
    for y in range(H):
        for x in range(W):
            if not solid[y][x] and any(
                0 <= y + dy < H and 0 <= x + dx < W and solid[y + dy][x + dx]
                for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1))
            ):
                g[y][x] = "K"
    return g


def to_image(grid: list[list[str]]) -> Image.Image:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in C:
                img.putpixel((x, y), (*C[ch], 255))
    return img


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    strip = Image.new("RGBA", (W * len(YAWS), H), (0, 0, 0, 0))
    for i, yaw in enumerate(YAWS):
        strip.alpha_composite(to_image(draw_golem(yaw)), (i * W, 0))
    strip.save(OUT / "golem.png")
    meta = {"width": W, "height": H, "anchor": [CX, CY], "neck": [CX, NECK_Y], "yaws": YAWS}
    (OUT / "golem.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    sheet = Image.new("RGBA", strip.size, (66, 57, 52, 255))
    sheet.alpha_composite(strip)
    sheet.resize((strip.width * 6, strip.height * 6), Image.Resampling.NEAREST).save(OUT / "golem-conferencia.png")
    print(f"CABEÇAS golem {len(YAWS)} direções de {W}×{H} em {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
