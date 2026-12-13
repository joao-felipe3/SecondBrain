"""
Cabeça do herói desenhada em pixel art (direção de arte de 13/12/2026). O corpo vem do render 3D reduzido; a cabeça,
onde cada pixel importa, é desenhada aqui, pixel a pixel, em 8 direções. `pixelate.py` cola a direção certa sobre o
pescoço em cada quadro, pelo ângulo que o render grava.

    python scripts/action-sprites/head_pixel.py            # grava as cabeças e uma folha de conferência

As formas são inteiras (sem suavização): crânio, cabelo cacheado, orelhas, óculos redondos com lente clara e pupila,
sobrancelhas, nariz, bigode e cavanhaque. Os traços do rosto deslizam com o ângulo (de frente → de perfil) e somem de
costas. Cores da paleta do jogo (ENDESGA 32). Saída: `assets-raw/heads/aprendiz.png` (tira de 8 direções, de 0° a
315°, 0° = de frente para a câmera, 90° = virado para a direita da tela) e `aprendiz.json` (tamanho e âncora).
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "assets-raw" / "heads"
W, H = 28, 34
CX, CY = 14, 20  # meio do crânio: é a âncora que o render grava (meio da cabeça)
YAWS = [0, 45, 90, 135, 180, 225, 270, 315]

C = {
    "K": (24, 20, 37),  # contorno
    "D": (62, 39, 49),  # cabelo, sobrancelha, barba
    "H": (115, 62, 57),  # brilho do cabelo
    "S": (184, 111, 80),  # pele
    "s": (194, 133, 105),  # pele na luz
    "x": (115, 62, 57),  # pele na sombra
    "L": (192, 203, 220),  # lente
    "W": (255, 255, 255),  # brilho da lente
}

# o desenho: medidas em pixels, para ajustar o rosto sem mexer no resto
SKULL = (9.0, 10.6)  # meio-eixos do crânio
JAW = 0.3  # quanto o queixo afina em relação às têmporas
PROFILE_DEPTH = 0.08  # de lado, quanto a cabeça fica mais comprida
PROFILE_SQUARE = 1.6  # de lado, quanto o contorno fica retangular
TOP_HEIGHT = 4.6  # meia-altura do volume de cima (american fade)
TOP_LINE = CY - 6  # até onde o volume de cima desce
FADE_END = CY - 2  # onde o degradê das laterais vira pele
FACE = (6.4, 9.6)  # meio-eixos da janela do rosto (onde o cabelo não cobre), de frente
BROW_Y, EYE_Y, LENS_R = CY - 3, CY, 1.9
EYE_GAP = 3.9  # do meio do rosto ao meio de cada lente, de frente
FACE_SHIFT = 5.4  # quanto os traços andam para o lado quando a cabeça vira 90°
MUSTACHE_Y, GOATEE_Y = CY + 5, CY + 7
NECK_Y = CY + 8  # a linha da cabeça que vai sobre o pescoço do corpo (a base do crânio no render)


def blank() -> list[list[str]]:
    return [["." for _ in range(W)] for _ in range(H)]


def inside_ellipse(x: float, y: float, cx: float, cy: float, rx: float, ry: float) -> bool:
    return ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0


def inside_box(x: float, y: float, cx: float, cy: float, rx: float, ry: float, power: float) -> bool:
    """Superelipse: `power` 2 é a elipse; maior que 2 vai ficando um retângulo de cantos arredondados."""
    return abs((x + 0.5 - cx) / rx) ** power + abs((y + 0.5 - cy) / ry) ** power <= 1.0


def in_skull(x: float, y: float, rx: float, ry: float, side: float = 0.0) -> bool:
    """O formato da cabeça: oval de frente afinando para o queixo; de lado, mais comprida e mais quadrada (a cabeça
    é mais funda do que larga)."""
    t = max(0.0, (y + 0.5 - CY) / ry)
    turn = abs(side)
    width = rx * (1 + PROFILE_DEPTH * turn) * (1 - JAW * (1 - 0.5 * turn) * t ** 1.6)
    return inside_box(x, y, CX, CY, width, ry, 2 + PROFILE_SQUARE * turn)


def draw_head(yaw_deg: float) -> list[list[str]]:
    a = math.radians(yaw_deg)
    front = math.cos(a)  # 1 de frente, 0 de perfil, -1 de costas
    side = math.sin(a)  # para onde o rosto vai na tela
    g = blank()
    rx, ry = SKULL

    # pescoço (o corpo 3D termina num toco: o pescoço desenhado cobre a emenda)
    for y in range(CY + 7, H - 1):
        for x in range(CX - 2, CX + 3):
            g[y][x] = "x" if y == CY + 7 else "S"

    # crânio e rosto
    for y in range(H):
        for x in range(W):
            if in_skull(x, y, rx, ry, side):
                g[y][x] = "S"
    # queixo e nariz de perfil: o rosto ganha volume para o lado em que olha
    if abs(side) > 0.3 and front > -0.3:
        tip = CX + side * (rx * (1 + PROFILE_DEPTH * abs(side)) + 0.4)
        g[EYE_Y + 3][int(round(tip))] = "S"
        g[EYE_Y + 2][int(round(tip - side * 0.6))] = "S"

    # orelhas: de frente nas duas laterais; virando, a de trás some e a da frente vai para o meio
    for ear_side in (-1, 1):
        ex = CX + rx * math.sin(a + ear_side * math.pi / 2) * 1.0
        depth = math.cos(a + ear_side * math.pi / 2)  # > 0 → do lado da câmera
        if depth < -0.35:
            continue
        # pequena: 3 linhas; de frente só 1 px para fora do crânio, de lado fica dentro do contorno
        outward = abs(ex - CX) > 7
        for y in range(EYE_Y, EYE_Y + 3):
            if outward and y == EYE_Y + 2:
                continue
            px = int(round(ex)) + (0 if outward else 0)
            if 0 <= px < W:
                g[y][px] = "x"

    # luz e sombra no rosto: luz em cima à esquerda, sombra no lado direito e embaixo
    for y in range(H):
        for x in range(W):
            if g[y][x] != "S":
                continue
            nx, ny = (x + 0.5 - CX) / rx, (y + 0.5 - CY) / ry
            # a sombra fica no lado de trás quando a cabeça vira de lado (o rosto, na frente, fica claro)
            back = -nx if side > 0.5 else nx
            if back > 0.68 or ny > 0.78:
                g[y][x] = "x"
            elif nx < -0.35 and ny < 0.2:
                g[y][x] = "s"

    # traços do rosto (só com o rosto virado para a câmera)
    if front > -0.15:
        fx = CX + side * FACE_SHIFT
        for lens_side in (-1, 1):
            lx = fx + lens_side * EYE_GAP * max(front, 0.0) + lens_side * 0.4 * (1 - abs(front))
            far = lens_side * side < 0  # a lente do lado de lá some quando a cabeça vira
            if far and abs(side) > 0.75:
                continue
            squeeze = 1.0 if not far else max(0.45, front)
            # aro fino de 5×4 com os cantos cortados (redondo nessa escala); dentro, a pele aparece pela lente
            # aro de 6×5 (4×5 na lente do lado de lá), cantos cortados
            wide = squeeze > 0.7
            left = int(round(lx)) - (3 if wide else 2)
            right = int(round(lx)) + (2 if wide else 1)
            top, bottom = EYE_Y - 2, EYE_Y + 2
            for y in range(top, bottom + 1):
                for x in range(left, right + 1):
                    edge = x in (left, right) or y in (top, bottom)
                    corner = x in (left, right) and y in (top, bottom)
                    if edge and not corner and g[y][x] != ".":
                        g[y][x] = "K"
            # o olho: um pixel escuro olhando para o lado em que a cabeça vira; um reflexo pequeno no vidro
            # o olho: branco com a pupila de 1×2 virada para onde a cabeça olha
            px = min(right - 1, max(left + 1, int(round(lx - 0.5 + side * 0.8))))
            white = px - 1 if side >= 0 else px + 1
            for y in (EYE_Y - 1, EYE_Y):
                if left < white < right:
                    g[y][white] = "W" if y == EYE_Y - 1 else "L"
                g[y][px] = "K"
            if right - left >= 5 and g[top + 1][right - 1] in "Ssx":
                g[top + 1][right - 1] = "L"  # reflexo no vidro
            # sobrancelha: um traço de 3, um pouco inclinado para fora
            for i in (-1, 0, 1):
                bx = int(round(lx + i * squeeze))
                by = BROW_Y + (1 if i == lens_side else 0)
                if g[by][bx] in "Ssx":
                    g[by][bx] = "D"
        if abs(side) < 0.95:  # ponte dos óculos
            for x in range(int(round(fx - 1)), int(round(fx + 2))):
                if g[EYE_Y - 1][x] in "Ssx":
                    g[EYE_Y - 1][x] = "K"
        # nariz: uma sombra de 2 px puxada para o lado da luz que não chega
        nx = int(round(fx + side * 1.6 + 0.5))
        g[EYE_Y + 3][nx] = "x"
        # bigode, boca e cavanhaque
        for dx in range(-3, 4):
            x = int(round(fx + side * 1.2 + dx * max(0.55, front)))
            if g[MUSTACHE_Y][x] != ".":
                g[MUSTACHE_Y][x] = "D"
        for dx in (-1, 0, 1):
            x = int(round(fx + side * 0.8 + dx * max(0.6, front)))
            for y in (GOATEE_Y, GOATEE_Y + 1):
                if g[y][x] != ".":
                    g[y][x] = "D"
        mx = int(round(fx + side * 1.0))
        if g[MUSTACHE_Y + 1][mx] in "Ssx":
            g[MUSTACHE_Y + 1][mx] = "x"

    # cabelo em american fade: volume texturizado só em cima; nas laterais e na nuca o cabelo é raspado em degradê
    # (escuro em cima, pontilhado no meio, pele embaixo). O volume vai um pouco para trás quando a cabeça vira.
    fx = CX + side * FACE_SHIFT * 0.95
    fw = FACE[0] * (0.8 + 0.2 * max(front, 0.0))
    top_x = CX + side * 0.8  # o volume vai para a frente: de perfil, a testa e o cabelo fazem uma frente reta
    for y in range(H):
        for x in range(W):
            window = front > -0.2 and inside_ellipse(x, y, fx, CY + 2.4, fw, FACE[1])
            on_head = g[y][x] != "."
            top = inside_box(x, y, top_x, CY - 8.2, rx - 1.2 + abs(side) * 0.8, TOP_HEIGHT, 3.2 + PROFILE_SQUARE * abs(side)) and y <= TOP_LINE + (0 if window else 1)
            if top:
                g[y][x] = "D"
            elif on_head and not window and g[y][x] in "Ssx" and y <= FADE_END:
                if y <= FADE_END - 3:
                    g[y][x] = "D"
                elif y <= FADE_END - 1:
                    g[y][x] = "D" if (x + y) % 2 == 0 else "x"  # o degradê, pontilhado
                else:
                    g[y][x] = "x"
    # textura de cachos curtos em cima: pontos de brilho espaçados, mais na luz (esquerda)
    for y in range(H):
        for x in range(W):
            if g[y][x] == "D" and y <= TOP_LINE - 1 and (x * 3 + y * 5) % 7 == 0 and x < top_x + 4:
                g[y][x] = "H"
    if front > -0.2:
        # sorriso: boca clara sob o bigode, no meio da barba
        for dx in (-1, 0, 1):
            mx = int(round(fx + side * 1.0 + dx * max(0.6, front)))
            if g[MUSTACHE_Y + 1][mx] != ".":
                g[MUSTACHE_Y + 1][mx] = "x"

    # contorno de 1 px por fora de tudo
    solid = [[c != "." for c in row] for row in g]
    for y in range(H):
        for x in range(W):
            if solid[y][x]:
                continue
            if any(0 <= y + dy < H and 0 <= x + dx < W and solid[y + dy][x + dx] for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1))):
                g[y][x] = "K"
    # o contorno não fecha embaixo do pescoço: ele entra no corpo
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
        strip.alpha_composite(to_image(draw_head(yaw)), (i * W, 0))
    strip.save(OUT / "aprendiz.png")
    meta = {"width": W, "height": H, "anchor": [CX, CY], "neck": [CX, NECK_Y], "yaws": YAWS}
    (OUT / "aprendiz.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    sheet = Image.new("RGBA", strip.size, (66, 57, 52, 255))
    sheet.alpha_composite(strip)
    sheet.resize((strip.width * 10, strip.height * 10), Image.Resampling.NEAREST).save(OUT / "aprendiz-conferencia.png")
    print(f"CABEÇAS {len(YAWS)} direções de {W}×{H} em {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
