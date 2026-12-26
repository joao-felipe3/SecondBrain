"""Luz da escada em caracol do Saguão (GuildSpiralStairPortal.vue), tirada da própria pintura.

Gera public/imagens/Caracol-luz.webp: a mesma escada, clareada pela luz que vem da Sala de Evolução, lá em cima.
Só a madeira recebe a luz cheia; a pedra entre os degraus pega um resto.

Rode de novo se o Saguão mudar: python scripts/hall-spiral-stairs.py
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
