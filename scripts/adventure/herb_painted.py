"""Erva de mana pintada, no estilo da floresta do foco (contorno de tinta, verde-azulado apagado, botões que brilham).

Desenhada aqui, sem IA e sem custo: samambaia com botões de mana, em três estágios (erva, broto, tufo da colheita).
Saem em `Frontend/public/sprites/adventure/erva-pintada*.png`, lisas (a floresta não é pixel art).

Uso (na raiz do repositório): python scripts/adventure/herb_painted.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[2] / 'Frontend' / 'public' / 'sprites' / 'adventure'
W, H, SS = 160, 128, 4  # tamanho final e o fator de suavização

INK = (16, 22, 38, 255)
DARK = (28, 66, 66, 255)
MID = (48, 112, 98, 255)
LIGHT = (96, 168, 132, 255)
BUD = (60, 150, 225, 255)
BUD_HI = (140, 238, 255, 255)
CORE = (245, 255, 255, 255)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(4))


def leaflet(d: ImageDraw.ImageDraw, x, y, angle, length, width, shade):
    """uma folhinha pontuda: contorno de tinta por baixo, preenchimento e uma linha de luz no lado de cima"""
    def poly(scale):
        pts = []
        for k in range(9):
            t = k / 8
            along = length * t
            half = width * math.sin(math.pi * t) ** 0.8 * scale
            pts.append((along, -half))
        for k in range(8, -1, -1):
            t = k / 8
            along = length * t
            half = width * math.sin(math.pi * t) ** 0.8 * scale
            pts.append((along, half))
        ca, sa = math.cos(angle), math.sin(angle)
        return [(x + px * ca - py * sa, y + px * sa + py * ca) for px, py in pts]

    ink = poly(1.0)
    inner = poly(0.62)
    d.polygon([(px + 0, py) for px, py in poly(1.0)], fill=INK)
    d.line(ink + [ink[0]], fill=INK, width=SS * 2, joint='curve')
    d.polygon(inner, fill=lerp(DARK, MID, shade))
    ca, sa = math.cos(angle), math.sin(angle)
    hi = [(x + (length * t) * ca - (-width * 0.35) * sa, y + (length * t) * sa + (-width * 0.35) * ca) for t in (0.15, 0.5, 0.85)]
    d.line(hi, fill=lerp(MID, LIGHT, shade), width=SS)


def frond(d, base, ctrl, tip, leaves, size, bend=1.0):
    """um ramo curvo (curva de Bézier) com folhinhas em pares que diminuem até a ponta"""
    def point(t):
        x = (1 - t) ** 2 * base[0] + 2 * (1 - t) * t * ctrl[0] + t**2 * tip[0]
        y = (1 - t) ** 2 * base[1] + 2 * (1 - t) * t * ctrl[1] + t**2 * tip[1]
        return x, y

    def tangent(t):
        dx = 2 * (1 - t) * (ctrl[0] - base[0]) + 2 * t * (tip[0] - ctrl[0])
        dy = 2 * (1 - t) * (ctrl[1] - base[1]) + 2 * t * (tip[1] - ctrl[1])
        return math.atan2(dy, dx)

    spine = [point(i / 24) for i in range(25)]
    d.line(spine, fill=INK, width=int(SS * 3.4), joint='curve')
    d.line(spine, fill=MID, width=int(SS * 1.5), joint='curve')
    for i in range(leaves):
        t = 0.16 + 0.78 * i / max(1, leaves - 1)
        x, y = point(t)
        a = tangent(t)
        length = size * (1.05 - 0.7 * t)
        width = size * 0.2 * (1.0 - 0.45 * t)
        shade = 0.25 + 0.6 * t
        for side in (-1, 1):
            leaflet(d, x, y, a + side * math.radians(58 + 18 * t), length, width, shade)
    leaflet(d, *point(1.0), tangent(1.0), size * 0.5, size * 0.1, 0.9)
    return point(0.97)


def bud(layer: Image.Image, x, y, r):
    """botão de mana: miolo claro, borda azul, e um brilho suave em volta"""
    glow = Image.new('RGBA', layer.size, (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([x - r * 2.6, y - r * 2.6, x + r * 2.6, y + r * 2.6], fill=(80, 210, 245, 120))
    layer.alpha_composite(glow.filter(ImageFilter.GaussianBlur(r * 1.1)))
    d = ImageDraw.Draw(layer)
    d.ellipse([x - r - SS * 1.2, y - r - SS * 1.2, x + r + SS * 1.2, y + r + SS * 1.2], fill=INK)
    d.ellipse([x - r, y - r, x + r, y + r], fill=BUD)
    d.ellipse([x - r * 0.72, y - r * 0.8, x + r * 0.5, y + r * 0.5], fill=BUD_HI)
    d.ellipse([x - r * 0.38, y - r * 0.55, x + r * 0.1, y - r * 0.05], fill=CORE)


def grass(d, x, y, height, lean, shade=0.5):
    """uma folha de capim: lâmina fina e curva"""
    top = (x + lean, y - height)
    mid = (x + lean * 0.2, y - height * 0.55)
    left = [(x - SS * 1.6, y), (mid[0] - SS * 1.2, mid[1]), top, (mid[0] + SS * 1.2, mid[1]), (x + SS * 1.6, y)]
    d.polygon(left, fill=INK)
    inner = [(x - SS * 0.7, y), (mid[0] - SS * 0.4, mid[1]), (top[0], top[1] + SS * 2), (mid[0] + SS * 0.4, mid[1]), (x + SS * 0.7, y)]
    d.polygon(inner, fill=lerp(DARK, LIGHT, shade))


def tuft(d, cx, floor, spread=26, count=9, seed=3):
    for i in range(count):
        u = (i / (count - 1)) * 2 - 1
        grass(d, cx + u * spread * SS * 0.5, floor, SS * (14 + 9 * (1 - abs(u))) , u * SS * 7, 0.3 + 0.4 * (1 - abs(u)))


def mound(d, cx, floor):
    d.ellipse([cx - SS * 22, floor - SS * 7, cx + SS * 22, floor + SS * 3], fill=INK)
    d.ellipse([cx - SS * 20, floor - SS * 6, cx + SS * 20, floor + SS * 1.5], fill=(26, 40, 46, 255))
    d.ellipse([cx - SS * 13, floor - SS * 5.6, cx + SS * 8, floor - SS * 2.5], fill=(34, 62, 60, 255))


def finish(layer: Image.Image, name: str) -> None:
    img = layer.resize((W, H), Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / name)
    print(OUT / name, img.size)


def canvas() -> Image.Image:
    return Image.new('RGBA', (W * SS, H * SS), (0, 0, 0, 0))


def full() -> Image.Image:
    layer = canvas()
    d = ImageDraw.Draw(layer)
    floor, cx = (H - 7) * SS, (W // 2) * SS
    mound(d, cx, floor)
    tips = [
        frond(d, (cx - SS * 3, floor - SS * 4), (cx - SS * 38, floor - SS * 36), (cx - SS * 50, floor - SS * 72), 7, SS * 26),
        frond(d, (cx + SS * 3, floor - SS * 4), (cx + SS * 42, floor - SS * 32), (cx + SS * 54, floor - SS * 66), 7, SS * 25),
        frond(d, (cx, floor - SS * 4), (cx - SS * 4, floor - SS * 50), (cx + SS * 3, floor - SS * 96), 8, SS * 28),
    ]
    tuft(d, cx, floor, 44, 8)
    for (x, y), r in zip(tips, (SS * 6, SS * 6, SS * 7.5)):
        bud(layer, x, y - r * 0.4, r)
    return layer


def sprout() -> Image.Image:
    layer = canvas()
    d = ImageDraw.Draw(layer)
    floor, cx = (H - 7) * SS, (W // 2) * SS
    mound(d, cx, floor)
    tip = frond(d, (cx, floor - SS * 4), (cx - SS * 6, floor - SS * 30), (cx + SS * 2, floor - SS * 54), 4, SS * 15)
    frond(d, (cx + SS * 4, floor - SS * 4), (cx + SS * 24, floor - SS * 20), (cx + SS * 32, floor - SS * 36), 3, SS * 12)
    tuft(d, cx, floor, 36, 6)
    bud(layer, tip[0], tip[1] - SS * 2, SS * 4)
    return layer


def stub() -> Image.Image:
    layer = canvas()
    d = ImageDraw.Draw(layer)
    floor, cx = (H - 7) * SS, (W // 2) * SS
    mound(d, cx, floor)
    for dx, h, lean in ((-14, 14, -3), (-6, 20, -1), (2, 17, 2), (10, 21, 4), (17, 13, 3)):
        grass(d, cx + dx * SS, floor - SS, h * SS * 0.8, lean * SS, 0.35)
    return layer


if __name__ == '__main__':
    finish(full(), 'erva-pintada.png')
    finish(sprout(), 'erva-pintada-broto.png')
    finish(stub(), 'erva-pintada-tufo.png')
