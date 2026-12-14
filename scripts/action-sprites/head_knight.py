"""
Elmo do Cavaleiro Vazio em pixel art, no mesmo esquema das outras cabeças: o corpo vem do render 3D e `pixelate.py`
cola sobre o pescoço a direção certa em cada quadro.

    python scripts/action-sprites/head_knight.py

Um elmo fechado com crista de ouro, dois chifres, uma viseira em T sem rosto atrás (só dois pontos de chama) e um
penacho de fogo azul. A tira tem três linhas com a chama tremulando e uma quarta apagada, para a derrota. Saída:
`assets-raw/heads/knight.png` (8 direções, 0° = de frente, 90° = virado para a direita da tela), `knight.json` e
`knight-conferencia.png`.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "assets-raw" / "heads"
W, H = 52, 58
CX, CY = 26, 36  # meio do elmo
NECK_Y = CY + 11
YAWS = [0, 45, 90, 135, 180, 225, 270, 315]
FLICKER = 3  # quadros da chama

C = {
    "K": (24, 20, 37),  # contorno e fundo da viseira
    "L": (139, 155, 180),  # aço na luz
    "S": (90, 105, 136),  # aço
    "D": (58, 68, 102),  # aço na sombra
    "V": (38, 43, 68),  # fendas
    "A": (254, 174, 52),  # ouro
    "a": (215, 118, 67),  # ouro na sombra
    "H": (192, 203, 220),  # chifre
    "W": (255, 255, 255),  # núcleo da chama
    "F": (44, 232, 245),  # chama
    "f": (0, 153, 219),  # borda da chama
    "d": (18, 78, 137),  # ponta da chama
}


def put(g, x, y, ch, only=None) -> None:
    x, y = int(round(x)), int(round(y))
    if 0 <= x < W and 0 <= y < H and (only is None or g[y][x] in only):
        g[y][x] = ch


def helmet(x: float, y: float) -> bool:
    """Cúpula redonda em cima, laterais retas e queixo em bico."""
    nx, dy = (x + 0.5 - CX) / 12.5, (y + 0.5 - CY) / 1.22
    if dy < 0:
        return abs(nx) ** 2.4 + abs(dy / 10.5) ** 2.4 <= 1.0
    if dy <= 4:
        return abs(nx) <= 1.0
    return abs(nx) <= 1.0 - (dy - 4) / 9.0 and dy <= 9.5


def outline(g, skip="FfdW") -> None:
    solid = [[c != "." and c not in skip for c in row] for row in g]
    for y in range(H):
        for x in range(W):
            if g[y][x] == "." and any(
                0 <= y + dy < H and 0 <= x + dx < W and solid[y + dy][x + dx]
                for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1))
            ):
                g[y][x] = "K"


def draw_flame(g, side: float, frame: int) -> None:
    """Penacho: línguas de fogo saindo do alto do elmo e puxadas para trás."""
    base = CY - 11
    tongues = ((0, 21, 6.2), (-5, 14, 4.0), (5, 11, 3.5))
    for index, (offset, height, width) in enumerate(tongues):
        tall = height + (0, 2, -1)[(frame + index) % 3]
        for step in range(tall):
            t = step / tall
            sway = math.sin(t * 4.2 + frame * 2.1 + index) * 1.6 * t - side * 6.0 * t * t
            half = width * (1 - t) ** 0.8 * (1 + 0.25 * math.sin(math.pi * t))
            cx = CX + offset * (1 - t * 0.6) + sway
            y = base - step
            for x in range(int(cx - half - 1), int(cx + half + 2)):
                d = abs(x + 0.5 - cx)
                if d <= half:
                    ch = "d" if t > 0.8 else "f" if d > half * 0.6 or t > 0.55 else "W" if d < half * 0.25 and t < 0.3 else "F"
                    put(g, x, y, ch, only=".fd")
    for dx, dy in (((-9, -17), (10, -11)), ((-11, -10), (7, -19)), ((9, -16), (-7, -21)))[frame]:  # faíscas
        put(g, CX + dx - side * 3, base + dy + 6, "F", only=".")


def draw_knight(yaw_deg: float, frame: int, dead: bool = False) -> list[list[str]]:
    a = math.radians(yaw_deg)
    front, side = math.cos(a), math.sin(a)
    g = [["." for _ in range(W)] for _ in range(H)]

    for y in range(H):
        for x in range(W):
            if helmet(x, y):
                nx, ny = (x + 0.5 - CX) / 12.5, (y + 0.5 - CY) / 12.5
                g[y][x] = "D" if nx > 0.5 else "L" if ny < -0.45 and nx < 0.15 or -0.75 < nx < -0.55 else "S"

    # crista de ouro: de frente é um friso no meio; de lado vira um arco por cima
    ridge = CX + side * 3.0
    if abs(side) < 0.9:
        top, bottom = CY - 13, CY - 5 if front > 0 else CY + 9
        for y in range(top, bottom + 1):
            put(g, ridge, y, "A", only="SDL.")
            put(g, ridge + 1, y, "a", only="SDL.")
    if abs(side) > 0.5:
        for x in range(CX - 10, CX + 11):
            y = CY - 12.8 + ((x - CX) / 11.0) ** 2 * 3.6
            put(g, x, y, "A")
            put(g, x, y + 1, "a", only="SDL.")

    # faixa de ouro na altura dos olhos e rebites no queixo
    for x in range(W):
        put(g, x, CY - 4, "A" if x < CX + 4 else "a", only="SDL")

    if front > -0.2:
        fx = CX + side * 7.5
        half = 9.0 * max(front, 0.5)
        # viseira em T: a fenda dos olhos e o corte que desce
        for x in range(int(round(fx - half)), int(round(fx + half)) + 1):
            for y in range(CY - 3, CY + 2):
                put(g, x, y, "K", only="SDLAa")
        for y in range(CY + 2, CY + 11):
            for dx in (-2, -1, 0, 1) if y < CY + 4 else (-1, 0):
                put(g, fx + dx, y, "K", only="SDLAa")
        if not dead:
            for eye in (-1, 1):
                if eye * side < 0 and abs(side) > 0.75:
                    continue
                ex = int(round(fx + eye * 5.0 * max(front, 0.35) - 2))
                for dx in range(4):
                    put(g, ex + dx, CY - 1, "F")
                put(g, ex + 1, CY - 1, "W")
                put(g, ex + 2, CY - 1, "W")
                put(g, ex + 1, CY, "F")
                put(g, ex + 2, CY, "f")
                put(g, ex + (0 if eye < 0 else 3), CY - 2, "F")  # canto de fora erguido: olhar bravo
        # furos de respiro
        for dx, dy in ((4, 4), (6, 4), (5, 6)):
            put(g, fx + dx * max(front, 0.4), CY + dy, "V", only="SD")
            if front > 0.8:
                put(g, fx - dx - 1, CY + dy, "V", only="SL")
    else:
        for x in range(W):  # nuca: a emenda das placas
            put(g, x, CY + 5, "V", only="SDL")

    # chifres grossos: saem das têmporas, abrem e sobem; de lado só aparece o do lado de cá, virado para trás
    for horn in (-1, 1):
        if horn * side < 0 and abs(side) > 0.75:
            continue
        root = CX + horn * 11.0 * front - side * (1.0 if abs(front) < 0.5 else 0.0)
        reach = horn * front - side * 0.6
        away = 1 if reach > 0 else -1
        points = [(0, -3, 5), (2, -4, 5), (4, -5, 4), (6, -7, 4), (7, -9, 3), (8, -11, 3), (8, -13, 2), (7, -15, 2), (6, -17, 1)]
        for dx, dy, thick in points:
            for off in range(thick):
                for down in (0, 1):
                    put(g, root + dx * reach - off * away, CY + dy + down, "H" if off == 0 else "L" if off < 3 else "S")

    outline(g)

    if not dead:
        draw_flame(g, side, frame)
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
    strip = Image.new("RGBA", (W * len(YAWS), H * (FLICKER + 1)), (0, 0, 0, 0))
    for row in range(FLICKER + 1):
        for i, yaw in enumerate(YAWS):
            strip.alpha_composite(to_image(draw_knight(yaw, row % FLICKER, dead=row == FLICKER)), (i * W, row * H))
    strip.save(OUT / "knight.png")
    meta = {"width": W, "height": H, "anchor": [CX, CY], "neck": [CX, NECK_Y], "yaws": YAWS,
            "variants": FLICKER, "out": FLICKER}
    (OUT / "knight.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    sheet = Image.new("RGBA", strip.size, (66, 57, 52, 255))
    sheet.alpha_composite(strip)
    sheet.resize((strip.width * 4, strip.height * 4), Image.Resampling.NEAREST).save(OUT / "knight-conferencia.png")
    print(f"ELMOS cavaleiro {len(YAWS)} direções × {FLICKER + 1} linhas de {W}×{H} em {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
