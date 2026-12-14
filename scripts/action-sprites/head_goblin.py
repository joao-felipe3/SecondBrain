"""
Cabeça do goblin desenhada em pixel art, no mesmo esquema da cabeça do herói (`head_pixel.py`): o corpo vem do render
3D reduzido e `pixelate.py` cola sobre o pescoço a direção certa em cada quadro.

    python scripts/action-sprites/head_goblin.py

Cabeça larga e baixa, queixo largo, orelhas compridas apontando para fora, olhos amarelos com cenho franzido, nariz
comprido e torto, boca larga com duas presas para cima. Luz em cima à esquerda, como na sala. Cores da paleta do jogo
(ENDESGA 32). Saída: `assets-raw/heads/goblin.png` (8 direções, 0° = de frente, 90° = virado para a direita da tela),
`goblin.json` e `goblin-conferencia.png`.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "assets-raw" / "heads"
W, H = 38, 25
CX, CY = 19, 14  # meio do crânio
NECK_Y = CY + 8  # a linha que vai sobre o pescoço do corpo
YAWS = [0, 45, 90, 135, 180, 225, 270, 315]

C = {
    "K": (24, 20, 37),  # contorno
    "G": (99, 199, 77),  # pele
    "g": (62, 137, 72),  # pele na sombra
    "l": (162, 222, 112) if False else (99, 199, 77),
    "d": (38, 92, 66),  # verde escuro (cenho, dentro da orelha, nariz)
    "Y": (254, 231, 97),  # olho
    "W": (255, 255, 255),  # presas
    "M": (62, 39, 49),  # boca
    "L": (192, 203, 220),  # brilho
}

# medidas em pixels, para ajustar sem mexer no resto
SKULL = (8.6, 7.2)  # meio-eixos do crânio
JAW_WIDEN = 0.18  # o queixo alarga embaixo (cabeça de goblin)
EAR_LEN, EAR_W = 12.0, 5.0  # orelha: comprimento e largura na base
EAR_LIFT = 0.35  # quanto a orelha sobe (0 = reta para o lado)
EAR_BACK = 0.9  # quanto a orelha aponta para trás
EYE_Y, EYE_GAP = CY - 1, 3.4
FACE_SHIFT = 5.0  # quanto os traços andam para o lado quando a cabeça vira 90°
MOUTH_Y = CY + 4


def blank() -> list[list[str]]:
    return [["." for _ in range(W)] for _ in range(H)]


def put(g, x, y, ch, only=None) -> None:
    x, y = int(round(x)), int(round(y))
    if 0 <= x < W and 0 <= y < H and (only is None or g[y][x] in only):
        g[y][x] = ch


def in_skull(x: float, y: float, side: float) -> bool:
    rx, ry = SKULL
    t = max(0.0, (y + 0.5 - CY) / ry)
    width = rx * (1 + 0.1 * abs(side)) * (1 + JAW_WIDEN * t)
    power = 2.4 + 0.8 * abs(side)
    return abs((x + 0.5 - CX) / width) ** power + abs((y + 0.5 - CY) / ry) ** power <= 1.0


def draw_ear(g, base_x: float, direction: float, depth: float) -> None:
    """Orelha em triângulo: da base no lado da cabeça até a ponta, para fora e um pouco para cima. `direction` ±1 é o
    lado da tela; `depth` (0 a 1) encurta a orelha quando ela aponta para a câmera ou para longe."""
    length = EAR_LEN * (0.45 + 0.55 * depth)
    for i in range(int(length) + 1):
        t = i / max(length, 1)
        x = base_x + direction * i
        y_mid = EYE_Y - 1 - EAR_LIFT * i
        half = EAR_W * (1 - t) / 2 + 0.3
        for y in range(int(math.floor(y_mid - half)), int(math.ceil(y_mid + half)) + 1):
            if abs(y + 0.5 - (y_mid + 0.5)) <= half:
                inner = abs(y + 0.5 - (y_mid + 0.7)) < half - 1 and 1 < i < length - 1
                put(g, x, y, "d" if inner else "G")


def draw_goblin(yaw_deg: float) -> list[list[str]]:
    a = math.radians(yaw_deg)
    front = math.cos(a)
    side = math.sin(a)
    g = blank()

    # pescoço grosso e curto: só o que liga o queixo ao corpo
    for y in range(CY + 6, min(H - 1, CY + 10)):
        for x in range(CX - 3, CX + 4):
            g[y][x] = "g"

    # orelhas atrás do crânio (desenhadas antes: o crânio cobre a base)
    # a orelha sai do lado da cabeça para fora e um pouco para trás; girada pelo ângulo, ela se encurta na tela
    for ear_side in (-1, 1):
        base = CX + ear_side * (SKULL[0] - 2.5) * math.cos(a) - 3.0 * math.sin(a)  # a orelha fica um pouco atrás do meio
        reach = ear_side * math.cos(a) - EAR_BACK * math.sin(a)  # componente da orelha na tela
        norm = math.hypot(1, EAR_BACK)
        draw_ear(g, base, 1 if reach >= 0 else -1, max(0.3, abs(reach) / norm))

    # crânio
    for y in range(H):
        for x in range(W):
            if in_skull(x, y, side):
                g[y][x] = "G"

    # sombra: lado direito e embaixo (luz em cima à esquerda)
    for y in range(H):
        for x in range(W):
            if g[y][x] != "G":
                continue
            nx, ny = (x + 0.5 - CX) / SKULL[0], (y + 0.5 - CY) / SKULL[1]
            if nx > 0.6 or ny > 0.7 or (nx > 0.3 and ny > 0.35):
                g[y][x] = "g"

    if front > -0.2:
        fx = CX + side * FACE_SHIFT
        # olhos: amarelos de 2×2 com a pupila virada para onde a cabeça olha; cenho franzido em cima, descendo
        # para o meio
        for eye_side in (-1, 1):
            far = eye_side * side < 0
            if far and abs(side) > 0.75:
                continue
            ex = fx + eye_side * EYE_GAP * max(front, 0.25)
            x0 = int(round(ex - 0.5))
            for dx in (0, 1):
                for dy in (0, 1):
                    put(g, x0 + dx, EYE_Y + dy, "Y")
            pupil = x0 + (1 if side > 0.2 else 0 if side < -0.2 else (1 if eye_side < 0 else 0))
            put(g, pupil, EYE_Y + 1, "K")
            put(g, pupil, EYE_Y, "K")
            # cenho: 3 px, o de dentro mais baixo
            inner = -eye_side
            for i, dx in enumerate((-1, 0, 1, 2)):
                bx = x0 + dx if eye_side < 0 else x0 + 1 - dx
                by = EYE_Y - 2 + (1 if (dx == 2) else 0)
                put(g, bx, by, "d", only="Gg")
            _ = inner
        # nariz comprido: de frente, um triângulo escuro no meio; virando, ele sai do contorno
        nose_x = fx + side * 1.5
        for i, y in enumerate(range(EYE_Y + 1, EYE_Y + 5)):
            put(g, nose_x, y, "g")
            if i >= 2:
                put(g, nose_x + (1 if side >= 0 else -1), y, "g")
        if abs(side) > 0.3:
            tip = CX + side * (SKULL[0] * 1.1 + 2.5)
            for i in range(4):
                put(g, tip - side * i * 0.9, EYE_Y + 3 - (1 if i == 0 else 0), "G")
                put(g, tip - side * i * 0.9, EYE_Y + 4, "g")
        # boca larga com presas para cima
        half = 3.5 * max(front, 0.45)
        mx = fx + side * 0.8
        for dx in range(int(-half), int(half) + 1):
            put(g, mx + dx, MOUTH_Y + 1, "M", only="Gg")
        for fang in (-1, 1):
            if fang * side < 0 and abs(side) > 0.6:
                continue
            fxx = mx + fang * (half - 1)
            put(g, fxx, MOUTH_Y, "W", only="GgM")
    else:
        # nuca: duas verrugas para não ficar liso
        put(g, CX - 2, CY - 3, "g")
        put(g, CX + 3, CY + 1, "g")

    # brilho no alto da cabeça
    put(g, CX - 4, CY - 6, "L", only="G")
    put(g, CX - 3, CY - 6, "G", only="G")

    # contorno de 1 px por fora de tudo
    solid = [[c != "." for c in row] for row in g]
    for y in range(H):
        for x in range(W):
            if solid[y][x]:
                continue
            if any(0 <= y + dy < H and 0 <= x + dx < W and solid[y + dy][x + dx] for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1))):
                g[y][x] = "K"
    for x in range(W):
        if g[H - 1][x] == "K":
            g[H - 1][x] = "."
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
        strip.alpha_composite(to_image(draw_goblin(yaw)), (i * W, 0))
    strip.save(OUT / "goblin.png")
    meta = {"width": W, "height": H, "anchor": [CX, CY], "neck": [CX, NECK_Y], "yaws": YAWS}
    (OUT / "goblin.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    sheet = Image.new("RGBA", strip.size, (66, 57, 52, 255))
    sheet.alpha_composite(strip)
    sheet.resize((strip.width * 10, strip.height * 10), Image.Resampling.NEAREST).save(OUT / "goblin-conferencia.png")
    print(f"CABEÇAS goblin {len(YAWS)} direções de {W}×{H} em {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
