"""Recortes da porta dupla do mezanino do Saguão (GuildCalendarDoor.vue), tirados das próprias pinturas.

Gera em public/imagens/:
  Mezanino-folhas.webp   as duas folhas fechadas, com a parte tampada pelo corrimão completada
  Mezanino-luz.webp      moldura e arco de pedra iluminados pela sala aberta (a mesma pintura, mais clara e quente)
  Calendar-porta.webp    o que se vê lá dentro: o quadro do Calendário, com a folha do mês riscada

Rode de novo se o Saguão ou o Calendário mudarem: python scripts/hall-calendar-door.py
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parent.parent / "public" / "imagens"
# caixas em px da arte de 5056x3392, as mesmas do componente
VIEW = (2510, 1444, 220, 200)
OPENING = (2548, 1490, 143, 152)
SS = 8
RAIL_TOP = 1577

LEAF = [
    (2549, 1642), (2549, 1566), (2552, 1541), (2561, 1519), (2573, 1507), (2589, 1497), (2604, 1492), (2616, 1491),
    (2631, 1492), (2646, 1497), (2661, 1506), (2673, 1518), (2683, 1536), (2688, 1555), (2690, 1575), (2690, 1642),
]  # fmt: skip
# contorno de fora da moldura escura, onde começa o arco de pedra
FRAME = [
    (2538, 1642), (2538, 1560), (2541, 1540), (2546, 1520), (2555, 1503), (2570, 1488), (2584, 1480), (2604, 1474),
    (2616, 1473), (2632, 1474), (2650, 1479), (2669, 1489), (2684, 1504), (2693, 1521), (2698, 1541), (2699, 1562),
    (2699, 1642),
]  # fmt: skip
# contorno de fora do arco de pedra
ARCH = [
    (2520, 1642), (2520, 1548), (2524, 1528), (2530, 1510), (2541, 1491), (2553, 1478), (2573, 1465), (2600, 1455),
    (2620, 1452), (2634, 1454), (2658, 1461), (2680, 1474), (2699, 1492), (2711, 1512), (2716, 1535), (2718, 1560),
    (2718, 1642),
]  # fmt: skip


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

# as tábuas são verticais: atrás do corrimão elas seguem espelhadas a partir da linha dele
leaf = cut(hall, OPENING)
rail = RAIL_TOP - OPENING[1]
below = leaf.shape[0] - rail
leaf[rail:] = leaf[rail - below : rail][::-1]
save(leaf, mask(LEAF, OPENING), "Mezanino-folhas.webp")

x, y, w, h = VIEW
yy, xx = np.mgrid[y : y + h, x : x + w].astype(float)
leaf_m, frame_m, arch_m = mask(LEAF, VIEW, 0.3), mask(FRAME, VIEW, 0.4), mask(ARCH, VIEW, 0.8)
# distância até o vão: a pedra pega menos luz quanto mais longe da borda
near = np.asarray(
    Image.fromarray((mask(LEAF, VIEW) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(9)), dtype=float
)
near = (near / 128).clip(0, 1)
# a moldura é a face de dentro da parede: a luz é forte na borda do vão e cai até o traço que a separa do arco
reach = (frame_m * (0.45 + 0.55 * ((near - 0.45) / 0.55).clip(0, 1)) + (arch_m - frame_m).clip(0, 1) * 0.8 * near) * (
    1 - leaf_m
)
reach *= yy < RAIL_TOP
# clareia multiplicando, para os traços e as juntas continuarem escuros; o tom é o da pedra ao lado das tochas
lit = cut(hall, VIEW) * np.array([3.1, 1.85, 0.95])
save(255 * (1 - np.exp(-((lit / 210) ** 1.5))), reach, "Mezanino-luz.webp")

room = Image.open(ART / "Calendar-expandido.webp").convert("RGB")
k = room.width / 1600
# riscos do mês na folha em branco: 7 dias por 5 semanas
pen = ImageDraw.Draw(room, "RGBA")
left, right, top, bottom = 512, 1040, 330, 622
ink = (92, 48, 22, 190)
for i in range(8):
    px = left + (right - left) * i / 7
    pen.line([(px * k, top * k), (px * k, bottom * k)], fill=ink, width=round(4 * k))
for i in range(6):
    py = top + (bottom - top) * i / 5
    pen.line([(left * k, py * k), (right * k, py * k)], fill=ink, width=round(4 * k))
room = room.crop(tuple(round(v * k) for v in (390, 112, 1160, 893))).resize((572, 608), Image.LANCZOS)
warm = np.asarray(room, dtype=float) * np.array([1.06, 0.97, 0.86])
# o vão tem espessura: a sala escurece perto da borda de cima e dos lados
edge = Image.fromarray((mask(LEAF, OPENING) * 255).astype("uint8")).resize(room.size, Image.BILINEAR)
edge = np.pad(np.asarray(edge), 60)
edge[-60:] = edge[-61]
edge = np.asarray(Image.fromarray(edge).filter(ImageFilter.GaussianBlur(26)), dtype=float)[60:-60, 60:-60] / 255
warm *= (0.3 + 0.7 * ((edge - 0.5) / 0.45).clip(0, 1))[..., None]
Image.fromarray(warm.clip(0, 255).astype("uint8")).save(ART / "Calendar-porta.webp", quality=86, method=6)
