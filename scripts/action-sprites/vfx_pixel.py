"""
Efeitos do palco em pixel art (prova da direção de arte de 12/12/2026): arco do golpe, faísca de impacto e os
algarismos do dano. Tudo desenhado aqui, pixel a pixel, sem fonte nem imagem de terceiros.

    python scripts/action-sprites/vfx_pixel.py

Grava em `Frontend/public/sprites/vfx/`: `slash.webp` e `spark.webp` (tiras de quadros quadrados), `digits.webp`
(algarismos 0-9 e o sinal de menos, uma linha branca e uma amarela para o crítico) e `vfx.json` com as medidas.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image

from pixelate import load_palette, to_palette

OUT = Path(__file__).resolve().parents[2] / "Frontend" / "public" / "sprites" / "vfx"
INK = (24, 16, 22, 255)


def save(image: Image.Image, name: str) -> None:
    image = to_palette(image, load_palette(Path(__file__).resolve().parent / "palette.json"))
    image.save(OUT / name, "WEBP", lossless=True, quality=100, method=6)


# ---------- arco do golpe: lua crescente que varre de cima para baixo e some ----------
def slash(frames: int = 6, size: int = 48) -> Image.Image:
    sheet = Image.new("RGBA", (size * frames, size), (0, 0, 0, 0))
    cx, cy, outer = size * 0.38, size * 0.5, size * 0.46
    for f in range(frames):
        t = f / (frames - 1)
        head = -100 + 200 * min(1.0, t * 1.6)  # ângulo da ponta, em graus
        tail = head - 140 * (1 - t) - 30  # o rastro encurta no fim
        thickness = 7 * (1 - t) + 2
        for y in range(size):
            for x in range(size):
                dx, dy = x + 0.5 - cx, y + 0.5 - cy
                r = math.hypot(dx, dy)
                angle = math.degrees(math.atan2(dy, dx))
                if not (tail <= angle <= head) or not (outer - thickness <= r <= outer):
                    continue
                along = (angle - tail) / max(1.0, head - tail)  # 0 no rastro, 1 na ponta
                depth = (outer - r) / thickness  # 0 na borda de fora
                if along < 0.25 and (x + y) % 2:  # rastro pontilhado
                    continue
                if depth < 0.35 and along > 0.3:
                    color = (255, 255, 255, 255)
                elif along > 0.15:
                    color = (170, 225, 255, 255)
                else:
                    color = (90, 150, 230, 255)
                sheet.putpixel((f * size + x, y), color)
    return sheet


# ---------- faísca: estrela que abre e pedaços que voam ----------
def spark(frames: int = 5, size: int = 24) -> Image.Image:
    sheet = Image.new("RGBA", (size * frames, size), (0, 0, 0, 0))
    c = size // 2
    rays = [(math.cos(a), math.sin(a)) for a in (i * math.pi / 4 + 0.2 for i in range(8))]
    for f in range(frames):
        reach = 3 + f * 2.4
        core = max(0, 3 - f)
        for i, (ux, uy) in enumerate(rays):
            length = reach * (1.0 if i % 2 == 0 else 0.6)
            start = max(1.0, length - 5) if f > 1 else 0.0
            steps = int(length * 2)
            for s in range(steps + 1):
                d = start + (length - start) * s / max(1, steps)
                x, y = round(c + ux * d), round(c + uy * d)
                if 0 <= x < size and 0 <= y < size:
                    hot = d > length - 2
                    sheet.putpixel((f * size + x, y), (255, 236, 150, 255) if hot else (255, 255, 255, 255))
        for y in range(-core, core + 1):
            for x in range(-core, core + 1):
                if abs(x) + abs(y) <= core:
                    sheet.putpixel((f * size + c + x, c + y), (255, 255, 255, 255))
    return sheet


# ---------- algarismos 5×7 ----------
GLYPHS = {
    "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
}
ORDER = "0123456789-"
CELL_W, CELL_H = 7, 9  # o glifo de 5×7 mais 1 px de contorno de cada lado
STYLES = [
    ((255, 255, 255, 255), (196, 206, 224, 255)),  # dano comum: branco, base acinzentada
    ((255, 230, 90, 255), (240, 150, 40, 255)),  # crítico: amarelo, base laranja
]


def digits() -> Image.Image:
    sheet = Image.new("RGBA", (CELL_W * len(ORDER), CELL_H * len(STYLES)), (0, 0, 0, 0))
    for row, (top, bottom) in enumerate(STYLES):
        for col, ch in enumerate(ORDER):
            ox, oy = col * CELL_W + 1, row * CELL_H + 1
            on = {(x, y) for y, line in enumerate(GLYPHS[ch]) for x, bit in enumerate(line) if bit == "1"}
            for x, y in on:
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        if (x + dx, y + dy) not in on:
                            sheet.putpixel((ox + x + dx, oy + y + dy), INK)
            for x, y in on:
                sheet.putpixel((ox + x, oy + y), top if y < 4 else bottom)
    return sheet


def shield(frames: int = 6, size: int = 36) -> Image.Image:
    """Barreira azulada em arco para defesa/bloqueio."""
    sheet = Image.new("RGBA", (size * frames, size), (0, 0, 0, 0))
    cx, cy = size * 0.5, size * 0.5
    for f in range(frames):
        pulse = 0.7 + 0.3 * math.sin((f / max(1, frames - 1)) * math.pi)
        r_outer = (size * 0.44) * pulse
        r_inner = max(2.0, r_outer - 3.5)
        for y in range(size):
            for x in range(size):
                dx, dy = x + 0.5 - cx, y + 0.5 - cy
                r = math.hypot(dx, dy)
                if r_inner <= r <= r_outer and dx >= -4:
                    edge = r > r_outer - 1.4
                    sheet.putpixel(
                        (f * size + x, y),
                        (210, 245, 255, 255) if edge else (90, 175, 245, 255),
                    )
    return sheet


def dust(frames: int = 5, size: int = 24) -> Image.Image:
    """Poeira nos pés para corrida/fuga."""
    sheet = Image.new("RGBA", (size * frames, size), (0, 0, 0, 0))
    for f in range(frames):
        t = f / max(1, frames - 1)
        puffs = [
            (size * 0.65 - t * 9, size * 0.72 - t * 3, 4.2 * (1 - t * 0.5)),
            (size * 0.45 - t * 6, size * 0.78 - t * 1.5, 3.2 * (1 - t * 0.4)),
        ]
        for y in range(size):
            for x in range(size):
                for px, py, rad in puffs:
                    if math.hypot(x + 0.5 - px, y + 0.5 - py) <= rad:
                        sheet.putpixel(
                            (f * size + x, y),
                            (220, 200, 175, 255) if y < py else (165, 140, 120, 255),
                        )
    return sheet


def aura(frames: int = 6, size: int = 36) -> Image.Image:
    """Estrelas douradas subindo na vitória."""
    sheet = Image.new("RGBA", (size * frames, size), (0, 0, 0, 0))
    seeds = [(8, 28), (18, 30), (27, 26), (13, 22), (23, 20)]
    for f in range(frames):
        t = f / max(1, frames - 1)
        for idx, (sx, sy) in enumerate(seeds):
            py = round(sy - t * 18 - (idx % 2) * 3)
            px = round(sx + math.sin(t * math.pi * 2 + idx) * 1.5)
            if 1 <= px < size - 1 and 1 <= py < size - 1:
                col = (255, 245, 170, 255) if (f + idx) % 2 == 0 else (245, 185, 60, 255)
                for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
                    sheet.putpixel((f * size + px + dx, py + dy), col)
    return sheet


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    save(slash(), "slash.webp")
    save(spark(), "spark.webp")
    save(digits(), "digits.webp")
    save(shield(), "shield.webp")
    save(dust(), "dust.webp")
    save(aura(), "aura.webp")
    meta = {
        "slash": {"sheet": "/sprites/vfx/slash.webp", "frames": 6, "size": 48, "fps": 20},
        "spark": {"sheet": "/sprites/vfx/spark.webp", "frames": 5, "size": 24, "fps": 18},
        "digits": {"sheet": "/sprites/vfx/digits.webp", "order": ORDER, "cellW": CELL_W, "cellH": CELL_H, "advance": 6},
        "shield": {"sheet": "/sprites/vfx/shield.webp", "frames": 6, "size": 36, "fps": 14},
        "dust": {"sheet": "/sprites/vfx/dust.webp", "frames": 5, "size": 24, "fps": 14},
        "aura": {"sheet": "/sprites/vfx/aura.webp", "frames": 6, "size": 36, "fps": 12},
    }
    path = OUT / "vfx.json"
    if path.exists():  # guarda os efeitos de outros scripts, como o `focus_moments.py`
        meta = {**json.loads(path.read_text(encoding="utf-8")), **meta}
    path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"VFX em {OUT}")


if __name__ == "__main__":
    main()
