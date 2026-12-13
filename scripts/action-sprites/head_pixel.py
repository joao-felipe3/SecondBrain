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
W, H = 26, 30
CX, CY = 13, 17  # meio do crânio: é a âncora que o render grava (meio da cabeça)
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

# o desenho: medidas em pixels (proporção equilibrada ~4,1 cabeças no corpo de 68 px, com respiro nos óculos)
SKULL = (7.6, 8.8)  # meio-eixos do crânio (~15x17 px)
JAW = 0.32  # queixo mais fino para acompanhar o retrato
PROFILE_DEPTH = 0.08  # de lado, quanto a cabeça fica mais comprida
PROFILE_SQUARE = 1.0  # contorno menos quadrado nas laterais e no topo
TOP_HEIGHT = 3.4  # volume de cima intermediário e arredondado (cabelo cacheado curto)
TOP_LINE = CY - 5  # até onde o volume de cima desce
FADE_END = CY - 2  # onde o degradê das laterais vira pele (deixa têmpora e haste limpas)
FACE = (6.3, 8.2)  # meio-eixos da janela do rosto (mais aberta nas têmporas e testa)
BROW_Y, EYE_Y, LENS_R = CY - 3, CY, 1.7
EYE_GAP = 3.7  # do meio do rosto ao meio de cada lente, mantendo a ponte visível
FACE_SHIFT = 4.6  # quanto os traços andam para o lado quando a cabeça vira 90°
MUSTACHE_Y, GOATEE_Y = CY + 4, CY + 6
NECK_Y = CY + 7  # a linha da cabeça que vai sobre o pescoço do corpo (a base do crânio no render)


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
    for y in range(CY + 6, H - 1):
        for x in range(CX - 2, CX + 3):
            g[y][x] = "x" if y == CY + 6 else "S"

    # crânio e rosto
    for y in range(H):
        for x in range(W):
            if in_skull(x, y, rx, ry, side):
                g[y][x] = "S"
    # queixo e nariz de perfil: o rosto ganha volume suave para o lado em que olha
    if abs(side) > 0.3 and front > -0.3:
        tip = CX + side * (rx * (1 + PROFILE_DEPTH * abs(side)) + 0.2)
        g[EYE_Y + 1][int(round(tip))] = "S"
        g[EYE_Y + 2][int(round(tip))] = "S"

    # orelhas: de frente nas duas laterais; virando, a de trás some e a da frente vai para o meio
    for ear_side in (-1, 1):
        ex = CX + rx * math.sin(a + ear_side * math.pi / 2) * 1.0
        depth = math.cos(a + ear_side * math.pi / 2)  # > 0 → do lado da câmera
        if depth < -0.35:
            continue
        for y in (EYE_Y, EYE_Y + 1):
            px = int(round(ex))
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
        is_profile = abs(side) > 0.75
        lenses: list[tuple[int, int, int]] = []
        for lens_side in (-1, 1):
            spread = max(front, 0.0) ** 0.75 if front > 0 else 0.0
            lx = fx + lens_side * EYE_GAP * spread + lens_side * 0.3 * (1 - abs(front))
            front_edge = lens_side * side > 0  # em 3/4, a lente na borda frontal do rosto
            near_ear = lens_side * side < 0  # em 3/4, a lente próxima à orelha visível
            if near_ear and is_profile:
                continue
            if is_profile:
                lx += side * 1.1
            squeeze = 1.0 if (not front_edge or abs(side) < 0.2) else max(0.65, front)
            # óculos redondos simétricos: 5×4 (span=4) de frente, 4×4 (span=3) no 3/4, 3×4 (span=2) no perfil
            if is_profile:
                span = 2
            elif abs(side) < 0.2:
                span = 4
            else:
                span = 3
            left = int(round(lx - span / 2))
            right = left + span
            top, bottom = EYE_Y - 2, EYE_Y + 1
            lenses.append((lens_side, left, right))

            # haste do óculos saindo APENAS para fora (em direção à orelha), nunca atravessando outra lente
            draw_arm = (is_profile and front_edge) or (abs(side) > 0.35 and not is_profile and near_ear)
            if draw_arm:
                ear_x = int(round(CX - side * 5.2))
                arm_start = (left - 1) if side > 0 else (right + 1)
                step = -1 if side > 0 else 1
                if (step < 0 and arm_start >= ear_x) or (step > 0 and arm_start <= ear_x):
                    for ax in range(arm_start, ear_x + step, step):
                        if 0 <= ax < W and g[EYE_Y - 1][ax] != ".":
                            g[EYE_Y - 1][ax] = "K"

            for y in range(top, bottom + 1):
                for x in range(left, right + 1):
                    edge = x in (left, right) or y in (top, bottom)
                    corner = x in (left, right) and y in (top, bottom)
                    if edge and not corner and 0 <= x < W and 0 <= y < H and g[y][x] != ".":
                        g[y][x] = "K"

            # olho dentro da lente transparente: reflexo W/L + pupila K
            if right - left >= 4:
                px = min(right - 1, max(left + 1, int(round(lx + side * 0.6))))
                white = px - 1 if side >= 0 else px + 1
                for y in (EYE_Y - 1, EYE_Y):
                    if left < white < right and g[y][white] != ".":
                        g[y][white] = "W" if y == EYE_Y - 1 else "L"
                if g[EYE_Y][px] != ".":
                    g[EYE_Y][px] = "K"
                if g[EYE_Y - 1][px] != ".":
                    g[EYE_Y - 1][px] = "K"
            elif right - left >= 3:
                px = right - 1 if side >= 0 else left + 1
                white = left + 1 if side >= 0 else right - 1
                if g[EYE_Y - 1][white] != ".":
                    g[EYE_Y - 1][white] = "W"
                if g[EYE_Y][white] != ".":
                    g[EYE_Y][white] = "L"
                if g[EYE_Y][px] != ".":
                    g[EYE_Y][px] = "K"
                if g[EYE_Y - 1][px] != ".":
                    g[EYE_Y - 1][px] = "L"
            else:
                cx_eye = left + 1
                if left < cx_eye < right:
                    if g[EYE_Y - 1][cx_eye] != ".":
                        g[EYE_Y - 1][cx_eye] = "W"
                    if g[EYE_Y][cx_eye] != ".":
                        g[EYE_Y][cx_eye] = "K"
            # sobrancelha arqueada acima do aro
            for i in (-1, 0, 1):
                bx = int(round(lx + i * squeeze))
                by = BROW_Y + (1 if i == lens_side and abs(front) > 0.4 else 0)
                if 0 <= bx < W and 0 <= by < H and g[by][bx] in "Ssx":
                    g[by][bx] = "D"
        if len(lenses) == 2:  # ponte dos óculos exatamente no vão entre os dois aros
            lenses_sorted = sorted(lenses, key=lambda item: item[1])
            bridge_start = lenses_sorted[0][2] + 1
            bridge_end = lenses_sorted[1][1] - 1
            for bx in range(bridge_start, bridge_end + 1):
                if 0 <= bx < W and g[EYE_Y - 1][bx] != ".":
                    g[EYE_Y - 1][bx] = "K"
        # nariz com brilho sutil na ponte e sombra na ponta
        nx = int(round(fx + side * 1.1))
        if 0 <= nx < W:
            if g[EYE_Y + 1][nx] in "Ssx":
                g[EYE_Y + 1][nx] = "s"
            if g[EYE_Y + 2][nx] in "Ssx":
                g[EYE_Y + 2][nx] = "x"
        # bigode em arco, sorriso branco centralizado e cavanhaque (no perfil, só na frente do rosto)
        m_range = range(0, 3) if (is_profile and side > 0) else range(-2, 1) if (is_profile and side < 0) else range(-2, 3)
        for dx in m_range:
            x = int(round(fx + side * 0.9 + dx * max(0.55, front)))
            by = MUSTACHE_Y + (1 if abs(dx) == 2 and front > 0.85 else 0)
            if 0 <= x < W and 0 <= by < H and g[by][x] != ".":
                g[by][x] = "D"
        g_range = range(0, 2) if (is_profile and side > 0) else range(-1, 1) if (is_profile and side < 0) else range(-1, 2)
        for dx in g_range:
            x = int(round(fx + side * 0.9 + dx * max(0.55, front)))
            if 0 <= x < W and 0 <= GOATEE_Y < H and g[GOATEE_Y][x] != ".":
                g[GOATEE_Y][x] = "D"
        gx = int(round(fx + side * 0.9))
        if 0 <= gx < W and g[GOATEE_Y + 1][gx] != ".":
            g[GOATEE_Y + 1][gx] = "D"
        if 0 <= gx < W and g[MUSTACHE_Y + 1][gx] in "Ssx":
            g[MUSTACHE_Y + 1][gx] = "W" if front > 0.65 else "x"

    # cabelo em american fade: volume texturizado só em cima; nas laterais e na nuca o cabelo é raspado em degradê
    # (escuro em cima, pontilhado no meio, pele embaixo). O volume vai um pouco para trás quando a cabeça vira.
    fx = CX + side * FACE_SHIFT * 0.95
    fw = FACE[0] * (0.8 + 0.2 * max(front, 0.0))
    top_x = CX + side * 0.8  # o volume vai para a frente: de perfil, a testa e o cabelo fazem uma frente reta
    for y in range(H):
        for x in range(W):
            window = front > -0.2 and inside_ellipse(x, y, fx, CY + 2.4, fw, FACE[1])
            on_head = g[y][x] != "."
            top = (
                inside_box(
                    x,
                    y,
                    top_x,
                    CY - 6.6,
                    rx - 1.0 + abs(side) * 0.5,
                    TOP_HEIGHT,
                    2.3 + PROFILE_SQUARE * abs(side),
                )
                and y <= TOP_LINE + (0 if window else 1)
            )
            if top:
                g[y][x] = "D"
            elif on_head and not window and g[y][x] in "Ssx" and y <= FADE_END:
                if y <= FADE_END - 2:
                    g[y][x] = "D"
                elif y <= FADE_END - 1:
                    g[y][x] = "D" if (x + y) % 2 == 0 else "x"  # o degradê, pontilhado
                else:
                    g[y][x] = "x"
    # textura de cachos curtos em cima: pontos de brilho espaçados e sombra entre cachos
    for y in range(H):
        for x in range(W):
            if g[y][x] == "D" and y <= TOP_LINE - 1:
                if (x * 3 + y * 5) % 6 == 0 and x < top_x + 4:
                    g[y][x] = "H"
                elif (x * 5 + y * 3) % 11 == 0 and x > top_x - 2:
                    g[y][x] = "K"
    if front > -0.2:
        # sorriso branco sob o bigode, alinhado ao centro do bigode
        mx = int(round(fx + side * 0.9))
        if 0 <= mx < W and g[MUSTACHE_Y + 1][mx] != ".":
            g[MUSTACHE_Y + 1][mx] = "W" if front > 0.65 else "x"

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
