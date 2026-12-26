"""Recortes da porta no alto da escada do Saguão (GuildStairDoorPortal.vue), tirados das próprias pinturas.

Gera em public/imagens/:
  Escada-folha.webp      a folha da porta, com o contorno do vão
  Escada-luz.webp        batente e degraus iluminados pela sala aberta (a mesma pintura, mais clara e quente)
  Chronicles-porta.webp  o que se vê lá dentro: um pedaço do Salão de Crônicas

Rode de novo se o Saguão ou o Salão mudarem: python scripts/hall-stair-door.py
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parent.parent / "public" / "imagens"
# caixas em px da arte de 5056x3392, as mesmas do componente
VIEW = (2230, 1430, 170, 330)
OPENING = (2299, 1470, 30, 180)
SS = 8


def bezier(p0, p1, p2, p3, n=24):
    t = np.linspace(0, 1, n)[:, None]
    pts = (1 - t) ** 3 * np.array(p0) + 3 * (1 - t) ** 2 * t * np.array(p1)
    pts = pts + 3 * (1 - t) * t**2 * np.array(p2) + t**3 * np.array(p3)
    return [tuple(p) for p in pts]


LEAF = [
    (2299.5, 1650),
    *bezier((2299.5, 1508), (2300, 1492), (2304, 1480), (2311, 1471.5)),
    *bezier((2311, 1471.5), (2320, 1476), (2328, 1490), (2328.5, 1508)),
    (2328.5, 1650),
]
# face do batente de lá, entre a folha e o arco de pedra: recebe a luz de frente
JAMB = [
    (2330, 1650),
    *bezier((2330, 1508), (2330, 1490), (2323, 1477), (2313, 1470)),
    *bezier((2313, 1470), (2316, 1467), (2319, 1466), (2322, 1467)),
    *bezier((2322, 1467), (2333, 1472), (2341, 1490), (2342, 1512)),
    (2342, 1650),
]
# patamar e primeiros degraus, até o corrimão
STEPS = [(2292, 1651), (2351, 1651), (2316, 1735), (2256, 1735)]
# borda de fora do arco, que pega um resto da luz
ARCH = [(2342, 1650), *bezier((2342, 1512), (2341, 1490), (2333, 1472), (2322, 1467))]
ARCH += [*bezier((2324, 1450), (2340, 1456), (2353, 1482), (2354, 1512)), (2354, 1650)]


def mask(points, box, blur=0.0):
    x, y, w, h = box
    m = Image.new("L", (w * SS, h * SS), 0)
    ImageDraw.Draw(m).polygon([((px - x) * SS, (py - y) * SS) for px, py in points], fill=255)
    if blur:
        m = m.filter(ImageFilter.GaussianBlur(blur * SS))
    return np.asarray(m.resize((w, h), Image.BOX), dtype=float) / 255


def cut(image, box):
    x, y, w, h = box
    return np.asarray(image.crop((x, y, x + w, y + h)), dtype=float)


def save(rgb, alpha, name):
    out = np.dstack([rgb, alpha * 255]).clip(0, 255).round().astype("uint8")
    Image.fromarray(out).save(ART / name, quality=92, method=6, exact=True)


hall = Image.open(ART / "Entrada-expandida.webp").convert("RGB")
save(cut(hall, OPENING), mask(LEAF, OPENING), "Escada-folha.webp")

x, y, w, h = VIEW
yy, xx = np.mgrid[y : y + h, x : x + w].astype(float)
down = ((yy - 1651) / 84).clip(0, 1)
reach = np.maximum.reduce(
    [
        mask(JAMB, VIEW, 0.4) * (1 - 0.35 * ((xx - 2330) / 12).clip(0, 1)),
        mask(ARCH, VIEW, 0.8) * 0.4,
        mask(STEPS, VIEW, 4) * (yy > 1649) * (1 - down) ** 0.9,
    ]
)
# clareia multiplicando, para os traços e as juntas continuarem escuros; o tom é o da pedra ao lado das tochas
lit = cut(hall, VIEW) * np.array([2.5, 1.92, 1.25])
save(255 * (1 - np.exp(-((lit / 210) ** 1.5))), reach, "Escada-luz.webp")

room = Image.open(ART / "Chronicles-expandido.webp").convert("RGB")
room = room.crop((448, 300, 694, 1640)).resize((154, 840), Image.LANCZOS)
warm = (np.asarray(room, dtype=float) * np.array([1.3, 1.18, 1.0])).clip(0, 255).astype("uint8")
Image.fromarray(warm).save(ART / "Chronicles-porta.webp", quality=86, method=6)
