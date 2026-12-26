"""Arte da escada em caracol do Saguão (GuildSpiralStairPortal.vue), tirada das próprias pinturas.

Gera em public/imagens/:
  Caracol-luz.webp        a mesma escada acesa. Só a madeira recebe a luz cheia; a pedra entre os degraus pega um resto
  Caracol-lampiao.webp    o lampião da biblioteca, que pende do corrimão: apagado à esquerda, aceso à direita

Rode de novo se a pintura do Saguão mudar: python scripts/hall-spiral-stairs.py
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parent.parent / "public" / "imagens"
# caixa em px da arte de 5056x3392, a mesma do componente
VIEW = (3980, 600, 680, 2100)
SCALE = 0.75

# silhueta da escada: corrimão de cima, coluna e o lance de baixo (sem a tocha, o escudo e os arcos de pedra)
STAIRS = [
    (4020, 600), (4052, 690), (4110, 765), (4240, 830), (4380, 912), (4500, 992), (4590, 1072), (4634, 1150),
    (4640, 1220), (4632, 1440), (4628, 1540), (4585, 1625), (4500, 1690), (4450, 1750), (4400, 1815), (4340, 1835),
    (4340, 2070), (4390, 2138), (4480, 2212), (4592, 2286), (4596, 2340), (4545, 2352), (4548, 2630), (4370, 2625),
    (4342, 2655), (4230, 2655), (4230, 2480), (4160, 2425), (4104, 2350), (4103, 2282), (4125, 2258), (4068, 2228), (4070, 1880), (4082, 1785),
    (4150, 1688), (4230, 1602), (4230, 1185), (4150, 1160), (4060, 1085), (4010, 985), (4010, 600),
]  # fmt: skip

x, y, w, h = VIEW
hall = Image.open(ART / "Entrada-expandida.webp").convert("RGB").crop((x, y, x + w, y + h))
rgb = np.asarray(hall, dtype=float)
red, blue = rgb[..., 0], rgb[..., 2]

shape = Image.new("L", (w, h), 0)
ImageDraw.Draw(shape).polygon([(px - x, py - y) for px, py in STAIRS], fill=255)
inside = np.asarray(shape.filter(ImageFilter.GaussianBlur(1.5)), dtype=float) / 255

# a madeira é bem mais vermelha que a pedra roxa da parede
wood = (((red - blue) / (red + 1) - 0.46) / 0.12).clip(0, 1)
# o que já está claro (a coluna, junto da lareira) quase não muda, e o traço escuro do desenho continua escuro
wood_light = wood * (1 - 0.6 * ((red - 150) / 90).clip(0, 1)) * ((red - 45) / 40).clip(0, 1)
stone_light = 0.5 * (1 - wood)
light = wood_light + stone_light
reach = inside * light * (1 - 0.35 * np.linspace(0, 1, h)[:, None])

# clareia multiplicando, para os veios e as juntas aparecerem; cada material com o seu tom
warm_wood = 255 * (1 - np.exp(-((rgb * np.array([2.75, 2.3, 1.5]) / 210) ** 1.5)))
warm_stone = rgb * np.array([1.4, 1.2, 1.02])
part = (wood_light / np.maximum(light, 1e-6))[..., None]
lit = warm_wood * part + warm_stone * (1 - part)
reach[reach < 0.02] = 0
out = np.dstack([lit, reach * 255]).clip(0, 255).round().astype("uint8")
image = Image.fromarray(out).resize((round(w * SCALE), round(h * SCALE)), Image.LANCZOS)
image.save(ART / "Caracol-luz.webp", quality=76, alpha_quality=70, method=6)

# O lampião da biblioteca, pintado logo ao lado da escada (contornos em px da arte do Saguão, por fora do traço)
LAMP_VIEW = (3920, 1628, 96, 164)
FRAME = [
    (3963, 1660), (3973, 1660), (3974, 1676), (3979, 1686), (3995, 1699), (4004, 1709), (4002, 1714), (3995, 1721),
    (3996, 1769), (4001, 1774), (4005, 1782), (4003, 1787), (3932, 1787), (3930, 1782), (3936, 1772), (3937, 1768),
    (3937, 1722), (3930, 1711), (3930, 1707), (3937, 1700), (3954, 1684), (3962, 1677),
]  # fmt: skip
# o vão entre as duas hastes da alça
GAP = [(3967, 1684), (3957, 1691), (3946, 1700), (3968, 1698), (3987, 1700), (3981, 1695), (3973, 1690)]
PANES = [
    [(3947, 1718), (3964, 1715), (3964, 1767), (3948, 1768)],
    [(3974, 1715), (3988, 1718), (3989, 1767), (3974, 1767)],
]
# apagado: ferro escuro, como a armação dos escudos. Aceso: o ferro pega um pouco da chama
IRON_DARK, IRON, IRON_WARM = (27, 13, 24), (122, 88, 84), (198, 122, 72)
FINE = 8

lx, ly, lw, lh = LAMP_VIEW
lamp = Image.open(ART / "Entrada-expandida.webp").convert("RGB").crop((lx, ly, lx + lw, ly + lh))
paint = np.asarray(lamp, dtype=float)


def mask(*shapes, blur=0.5, grow=0):
    big = Image.new("L", (lw * FINE, lh * FINE), 0)
    for points in shapes:
        ImageDraw.Draw(big).polygon([((px - lx) * FINE, (py - ly) * FINE) for px, py in points], fill=255)
    # `grow` em px da arte: positivo engorda a forma, negativo afina
    if grow:
        big = big.filter((ImageFilter.MaxFilter if grow > 0 else ImageFilter.MinFilter)(2 * abs(grow) * FINE + 1))
    small = big.filter(ImageFilter.GaussianBlur(blur * FINE)).resize((lw, lh), Image.BOX)
    return np.asarray(small, dtype=float)[..., None] / 255


frame = (mask(FRAME) - mask(GAP)).clip(0, 1)
# traço por fora, da grossura do desenho em volta (o lampião aparece menor que o original)
ink = 1 - (mask(FRAME, grow=-4) - mask(GAP, grow=2)).clip(0, 1)
glass = mask(*PANES, blur=0.7)
shade = ((paint @ np.array([0.45, 0.4, 0.15]) - 45) / 75).clip(0, 1)[..., None]
gy, gx = np.mgrid[ly : ly + lh, lx : lx + lw].astype(float)


def hook(tone):
    """O gancho de ferro que abraça o corrimão e segura a alça."""
    big = Image.new("RGBA", (lw * FINE, lh * FINE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(big)
    at = lambda *pts: [((px - lx) * FINE, (py - ly) * FINE) for px, py in pts]  # noqa: E731
    draw.line(at((3968, 1636), (3968, 1668)), fill=(*IRON_DARK, 255), width=10 * FINE)
    draw.line(at((3968, 1636), (3968, 1668)), fill=(*tone, 255), width=4 * FINE)
    draw.ellipse(at((3960.5, 1630), (3975.5, 1645)), fill=(*IRON_DARK, 255))
    draw.ellipse(at((3963, 1632.5), (3973, 1642.5)), fill=(*tone, 255))
    return np.asarray(big.resize((lw, lh), Image.BOX), dtype=float)


def lantern(tone, panes):
    body = np.array(IRON_DARK) + (np.array(tone) - IRON_DARK) * shade * (1 - ink)
    body = body * (1 - glass) + panes * glass
    top = hook(tone)
    over = top[..., 3:] / 255 * (1 - frame)
    alpha = frame + over
    color = (body * frame + top[..., :3] * over) / np.maximum(alpha, 1e-6)
    return np.dstack([color, alpha * 255])


# vidro empoeirado, com um reflexo na diagonal e o toco de vela atrás
dusty = np.array([60, 45, 62]) + np.array([34, 24, 20]) * ((1768 - gy) / 54).clip(0, 1)[..., None]
glint = np.exp(-(((gx - 3954 + (gy - 1740) * 0.45) / 4) ** 2))[..., None]
stub = (((np.abs(gx - 3979) < 5) & (gy > 1751)) * 1.0)[..., None]
dusty = dusty * (1 - stub) + np.array([158, 126, 104]) * stub
dusty = dusty + (np.array([150, 126, 134]) - dusty) * glint * 0.6
# aceso: o miolo da chama quase branco, como o das tochas, e o vidro de âmbar em vez de amarelo puro
amber = paint * np.array([1, 0.88, 1]) + np.array([0, 0, 12])
flame = np.exp(-(((gx - 3978) / 9) ** 2) - ((gy - 1746) / 20) ** 2)[..., None]
amber = amber + (np.array([255, 242, 150]) - amber) * flame
pair = np.hstack([lantern(IRON, dusty), lantern(IRON_WARM, amber)])
Image.fromarray(pair.clip(0, 255).round().astype("uint8")).save(
    ART / "Caracol-lampiao.webp", quality=92, method=6
)
