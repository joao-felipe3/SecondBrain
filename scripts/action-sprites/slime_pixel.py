#!/usr/bin/env python
"""
Slime da Procrastinação desenhado direto em pixel art, quadro a quadro: não tem esqueleto, então o esticar e
amassar sai por fórmula. Dentro do corpo boia um relógio de bolso engolido.

É desenhado como o jogador o vê, olhando para a esquerda (para o herói), e gravado espelhado, como os outros
monstros: o palco espelha o inimigo.

    python scripts/action-sprites/slime_pixel.py

Grava os quadros em `assets-raw/frames/slime-px/` (fora do git), empacota em `monsters/slime-px` e mede a âncora.
"""
from __future__ import annotations

import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SIZE, CX, GROUND = 104, 58, 88
HALF, HEIGHT = 23, 35  # meio-largura e altura parado

# cores da paleta do jogo (ENDESGA 32)
LIGHT, MID, DEEP, EDGE = "63c74d", "3e8948", "265c42", "193c3e"
INK, WHITE, PALE, GOLD, FACE, TONGUE = "181425", "ffffff", "c0cbdc", "feae34", "ead4aa", "e43b44"

ACTIONS = {"idle": (12, 8), "attack": (14, 12), "hit": (10, 12), "flee": (12, 12), "defeat": (12, 12)}


def rgba(color: str) -> tuple:
    return (*bytes.fromhex(color), 255)


def smooth(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def motion(action: str, p: float) -> dict:
    """Pose do quadro: `sz` estica (>1) ou amassa (<1), `dx` anda (negativo = na direção do herói), `lift` salta."""
    m = {"sz": 1.0, "dx": 0.0, "lift": 0.0, "lean": 0.0, "eyes": "open", "mouth": "smirk", "drops": 0.0}
    if action == "idle":
        m["sz"] = 1 + 0.08 * math.sin(2 * math.pi * p)
        m["lean"] = 2.0 * math.sin(2 * math.pi * p - 1.2)
        if 0.72 < p < 0.86:
            m["eyes"] = "closed"
    elif action == "attack":  # encolhe, salta no herói de boca aberta e volta
        m["eyes"] = "angry"
        if p < 0.35:
            m["sz"] = 1 - 0.4 * smooth(p / 0.35)
            m["dx"] = 4 * smooth(p / 0.35)
            m["lean"] = 4 * smooth(p / 0.35)
        elif p < 0.62:
            u = (p - 0.35) / 0.27
            m.update(sz=0.6 + 0.75 * smooth(u), dx=4 - 26 * smooth(u), lift=10 * math.sin(math.pi * u),
                     lean=-7 * math.sin(math.pi * u), mouth="open")
        else:
            u = (p - 0.62) / 0.38
            m.update(sz=1.35 - 0.35 * smooth(u) - 0.3 * math.sin(math.pi * min(1, u * 2)),
                     dx=-22 * (1 - smooth(u)), mouth="open" if u < 0.3 else "smirk")
    elif action == "hit":  # amassa de repente e balança
        decay = math.exp(-3.2 * p)
        m.update(sz=1 - 0.42 * decay * math.cos(2 * math.pi * 2.0 * p), dx=9 * decay, lean=7 * decay,
                 eyes="hurt" if p < 0.6 else "open", mouth="open" if p < 0.4 else "smirk",
                 drops=p if p < 0.7 else 0.0)
    elif action == "flee":  # dois pulinhos para longe
        u = (p * 2) % 1
        lift = math.sin(math.pi * u)
        m.update(sz=0.72 + 0.5 * math.sqrt(lift), lift=14 * lift, dx=12 * p, lean=-3 * lift,
                 eyes="hurt", mouth="open")
    else:  # derrete até virar poça
        k = smooth(p * 1.15)
        m.update(sz=1 - 0.8 * k, eyes="dead" if p > 0.25 else "hurt", mouth="wavy", drops=p if p < 0.6 else 0.0)
    return m


def half_width(t: float) -> float:
    """Perfil da gota: `t` vai de 0 (chão) a 1 (topo); fração da meio-largura."""
    if t < 0.2:
        return 1 - 0.1 * ((0.2 - t) / 0.2) ** 2
    return math.sqrt(max(0.0, 1 - ((t - 0.2) / 0.8) ** 2.1))


def draw(action: str, index: int, count: int) -> Image.Image:
    p = index / count if action not in ("defeat", "attack") else index / (count - 1)
    m = motion(action, p)
    image = Image.new("RGBA", (SIZE, SIZE))
    px = image.load()
    sz = m["sz"]
    half = min(36.0, HALF / math.sqrt(sz))
    height = max(6.0, HEIGHT * sz)
    cx, ground = CX + m["dx"], GROUND - m["lift"]
    body: set = set()

    def put(x, y, color, clip=True):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < SIZE and 0 <= y < SIZE and (not clip or (x, y) in body):
            px[x, y] = rgba(color)

    def shear(t: float) -> float:
        return m["lean"] * t * t

    # corpo, com a luz vinda de cima e da esquerda
    lx, ly, lz = -0.5, 0.68, 0.54
    for y in range(int(ground - height) - 1, int(ground) + 1):
        t = (ground - y - 0.5) / height
        if not 0 <= t <= 1:
            continue
        mid = cx + shear(t)
        reach = half * half_width(t)
        for x in range(int(mid - reach) - 1, int(mid + reach) + 2):
            if abs(x + 0.5 - mid) > reach:
                continue
            nx = (x + 0.5 - mid) / half
            ny = (t - 0.3) / 0.7
            nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
            lit = nx * lx + ny * ly + nz * lz
            color = LIGHT if lit > 0.42 else MID if lit > 0.02 else DEEP
            bounce = ((nx - 0.36) / 0.44) ** 2 + ((t - 0.06) / 0.2) ** 2  # luz que atravessa a geleia e sai embaixo
            if bounce <= 1 and color != LIGHT:
                color = LIGHT if bounce <= 0.3 else MID
            body.add((x, y))
            px[x, y] = rgba(color)

    # biquinho no topo, atrasado em relação ao corpo
    if sz > 0.45:
        top = ground - height
        sway = shear(1) + m["lean"] * 0.5
        for dx, dy, color in ((0, 0, LIGHT), (1, 0, LIGHT), (-1, 0, LIGHT), (0, -1, LIGHT), (1, -1, MID),
                              (1, -2, LIGHT), (2, -2, MID), (2, -3, LIGHT), (3, -3, MID)):
            x, y = int(round(cx + sway + dx)), int(round(top + dy + 1))
            body.add((x, y))
            put(x, y, color)

    def watch(wx, wy, clip=True):
        for dy in range(-6, 7):
            for dx in range(-6, 7):
                d = math.hypot(dx, dy)
                if d <= 5.4:
                    color = GOLD if d > 3.9 else FACE
                    if dy > 1 and (dx + dy) % 2 == 0:  # meio submerso: a geleia passa na frente
                        color = LIGHT if d <= 3.9 else MID
                    put(wx + dx, wy + dy, color, clip)
        for dx, dy in ((0, 0), (0, -1), (0, -2), (1, 0), (2, 0)):
            put(wx + dx, wy + dy, INK, clip)
        for dx, dy, color in ((0, -6, GOLD), (-1, -7, GOLD), (0, -7, GOLD), (1, -7, GOLD), (-3, -3, WHITE)):
            put(wx + dx, wy + dy, color, clip)

    bob = math.sin(2 * math.pi * p + 2.0) * 1.5
    if sz > 0.45:
        watch(cx + half * 0.5 + shear(0.3), ground - height * 0.3 + bob)

    # bolhas subindo
    for seed, (bx, offset) in enumerate(((-0.62, 0.0), (0.25, 0.45), (-0.3, 0.7))):
        rise = (p + offset) % 1
        t = 0.1 + rise * 0.45
        x, y = cx + half * bx * half_width(t) + shear(t) + math.sin(rise * 6 + seed), ground - height * t
        put(x, y, PALE)
        put(x + 1, y + 1, DEEP)

    # brilho molhado
    if sz > 0.4:
        gx, gy = cx - half * 0.48 + shear(0.78), ground - height * 0.78
        for dx, dy in ((0, 0), (1, 0), (2, -1), (3, -1), (4, -2), (0, 1), (1, -1), (2, -2), (3, -2)):
            put(gx + dx, gy + dy, WHITE)
        put(gx - 1, gy + 4, WHITE)
        put(gx - 1, gy + 5, PALE)

    # rosto, virado para o herói
    face_x = cx - half * 0.2 + shear(0.55)
    eye_y = ground - height * (0.56 if sz > 0.45 else 0.62)
    ry = max(2.0, min(4.6, 4.2 * sz))
    for side in (-1, 1):
        ex = face_x + side * 7.5 - 0.5
        if m["eyes"] in ("open", "angry"):
            for dy in range(-6, 7):
                for dx in range(-4, 5):
                    d = (dx / 3.6) ** 2 + (dy / ry) ** 2
                    if d <= 1.45:
                        put(ex + dx, eye_y + dy, WHITE if d <= 1.0 else EDGE)
            ph = max(1, int(ry) - 1)
            for dy in range(-ph + 1, ph + 1):
                for dx in (-3, -2, -1):
                    put(ex + dx, eye_y + dy, INK)
            put(ex - 2, eye_y - ph + 1, WHITE)
            if m["eyes"] == "angry":  # sobrancelha pesada, mais baixa no meio
                for i in range(-5, 6):
                    y = eye_y - ry - 0.5 + (-side * i) * 0.4
                    for dy in (0, 1):
                        put(ex + i, y + dy, EDGE)
        elif m["eyes"] == "closed":
            for dx in range(-3, 4):
                put(ex + dx, eye_y + (1 if abs(dx) < 2 else 0), EDGE)
        elif m["eyes"] == "hurt":  # > <
            for i in range(-3, 4):
                x = ex - side * (abs(i) - 1.5)
                put(x, eye_y + i, INK)
                put(x - side, eye_y + i, INK)
        else:  # X
            for i in range(-3, 4):
                for x in (ex + i, ex + i + 1):
                    put(x, eye_y + i, INK)
                    put(x, eye_y - i, INK)

    mouth_y = eye_y + max(4.0, 8.0 * sz)
    if m["mouth"] == "smirk":
        for dx, dy in ((-5, -1), (-4, 0), (-3, 1), (-2, 1), (-1, 1), (0, 1), (1, 1), (2, 0), (3, 0), (4, -1), (5, -2)):
            put(face_x + dx, mouth_y + dy, EDGE)
        put(face_x - 2, mouth_y + 2, WHITE)  # dentinho
    elif m["mouth"] == "open":
        for dy in range(-3, 6):
            for dx in range(-6, 7):
                if (dx / 5.5) ** 2 + ((dy - 1) / 4.2) ** 2 <= 1 and dy >= -1:
                    put(face_x + dx, mouth_y + dy, TONGUE if dy >= 3 and abs(dx) <= 3 else INK)
        for dx in (-3, 3):
            put(face_x + dx, mouth_y - 1, WHITE)
            put(face_x + dx, mouth_y, WHITE)
    else:
        for i, dx in enumerate(range(-6, 7)):
            put(face_x + dx, mouth_y + (0, 0, 1, 1)[i % 4], INK)

    # poça: o relógio fica para trás
    if sz <= 0.45:
        watch(cx + half * 0.55, ground - height - 1, clip=False)
        body.update((x, y) for y in range(SIZE) for x in range(SIZE) if px[x, y][3])

    # gotas que espirram
    if m["drops"]:
        u = m["drops"]
        for vx, vy, r in ((-30, -34, 2), (26, -40, 2), (40, -18, 1), (-44, -12, 1)):
            x, y = cx + vx * u, ground - height * 0.7 + vy * u + 60 * u * u
            if y < GROUND:
                for dy in range(-r, r + 1):
                    for dx in range(-r, r + 1):
                        if dx * dx + dy * dy <= r * r:
                            xy = (int(x + dx), int(y + dy))
                            body.add(xy)
                            put(*xy, LIGHT if dy <= 0 else MID)

    # contorno colorido; embaixo, quase preto, para assentar no chão
    solid = {(x, y) for y in range(SIZE) for x in range(SIZE) if px[x, y][3]}
    for x, y in solid:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (x + dx, y + dy)
            if n not in solid and 0 <= n[0] < SIZE and 0 <= n[1] < SIZE:
                px[n] = rgba(INK if dy == 1 else EDGE)
    return image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    frames = REPO / "assets-raw" / "frames" / "slime-px"
    shutil.rmtree(frames, ignore_errors=True)
    for action, (count, fps) in ACTIONS.items():
        folder = frames / action
        folder.mkdir(parents=True)
        for index in range(count):
            draw(action, index, count).save(folder / f"frame_{index + 1:04d}.png")
        (folder / "meta.json").write_text(json.dumps({"fps": fps}), encoding="utf-8")
    for command in (
        ["pack_sprites.py", "--frames", str(frames), "--actor", "monsters/slime-px", "--require", ",".join(ACTIONS),
         "--size", str(SIZE), "--loop", "hit", "--lossless"],
        ["bounds.py", "monsters/slime-px"],
    ):
        code = subprocess.run([sys.executable, str(HERE / command[0]), *command[1:]]).returncode
        if code:
            return code
    return 0


if __name__ == "__main__":
    sys.exit(main())
