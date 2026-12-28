"""O Salão de Crônicas do celular: a parede com papéis pregados no quadro e a textura de algodão das folhas.

Chamado por `phone-art.py`. O recorte (ROOM) é o mesmo de `PhoneChroniclesStage.vue`, que põe o Bardo, o Mestre e
o fogo das tochas por cima, nas posições do computador. Nada aqui usa IA: os papéis são a folha da sala, repetida.
"""

import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ART = Path('public/imagens')
OUT = ART / 'phone'
SCENE = (2560, 1440)
# o recorte na sala de 2560×1440
ROOM = (380, 205, 2300, 1420)

INK = (96, 58, 28, 180)
RED = (150, 30, 20, 255)
BLUE = (40, 62, 120, 255)
GREEN = (30, 100, 60, 255)
GOLD = (200, 150, 50, 255)
# centro x, centro y, largura, inclinação, desenho, cor do pino
SHEETS = [
    (890, 600, 205, 5, 'title', RED),
    (1105, 720, 170, -5, 'lines', BLUE),
    (1320, 585, 240, 2, 'map', GOLD),
    (1550, 720, 180, 6, 'title', GREEN),
    (1725, 575, 165, -6, 'lines', RED),
    (985, 900, 165, -7, 'map', GOLD),
    (1200, 930, 135, 3, 'lines', RED),
    (1440, 900, 175, -3, 'title', BLUE),
    (1640, 915, 140, 7, 'lines', GOLD),
]


def _paste(room, sheet, cx, cy, angle):
    """Prende `sheet` na parede com a sombra dela, que é o que evita a cara de colagem."""
    sheet = sheet.rotate(angle, expand=True, resample=Image.BICUBIC)
    shade = Image.new('RGBA', sheet.size, (30, 10, 0, 0))
    shade.putalpha(sheet.getchannel('A').point(lambda v: int(v * 0.6)))
    x, y = cx - sheet.width // 2, cy - sheet.height // 2
    layer = Image.new('RGBA', room.size)
    layer.paste(shade, (x + 9, y + 14))
    room.alpha_composite(layer.filter(ImageFilter.GaussianBlur(8)))
    room.alpha_composite(sheet, (x, y))


def _sheet(paper, rng, width, kind, pin):
    height = int(width * paper.height / paper.width)
    sheet = paper.resize((width, height), Image.LANCZOS)
    draw = ImageDraw.Draw(sheet)
    pen = max(2, width // 55)
    w, h = width, height

    def lines(start, count):
        for i in range(count):
            y = int(h * start) + i * int(h * 0.085)
            draw.line([(w * 0.16, y), (w * rng.uniform(0.62, 0.84), y)], fill=INK, width=pen)

    if kind == 'title':
        draw.line([(w * 0.25, h * 0.17), (w * 0.75, h * 0.17)], fill=(110, 25, 15, 230), width=pen * 3)
        lines(0.3, 6)
        draw.ellipse([w * 0.6, h * 0.74, w * 0.84, h * 0.74 + w * 0.24], fill=RED, outline=(70, 10, 5, 255), width=3)
    elif kind == 'map':
        path = [(0.18, 0.68), (0.33, 0.5), (0.45, 0.6), (0.62, 0.34), (0.76, 0.3)]
        for (ax, ay), (bx, by) in zip(path, path[1:]):
            for t in range(0, 10, 2):
                draw.line(
                    [
                        (w * (ax + (bx - ax) * t / 10), h * (ay + (by - ay) * t / 10)),
                        (w * (ax + (bx - ax) * (t + 1) / 10), h * (ay + (by - ay) * (t + 1) / 10)),
                    ],
                    fill=(120, 40, 20, 230),
                    width=pen + 1,
                )
        draw.line([(w * 0.72, h * 0.22), (w * 0.82, h * 0.36)], fill=RED, width=pen * 2)
        draw.line([(w * 0.82, h * 0.22), (w * 0.72, h * 0.36)], fill=RED, width=pen * 2)
        draw.polygon([(w * 0.2, h * 0.3), (w * 0.3, h * 0.14), (w * 0.4, h * 0.3)], outline=INK, width=pen)
    else:
        lines(0.24, 7)

    x, y = w // 2, 20
    draw.ellipse([x - 11, y - 11, x + 11, y + 11], fill=pin, outline=(50, 14, 6, 255), width=3)
    draw.ellipse([x - 6, y - 7, x - 1, y - 2], fill=(255, 235, 200, 220))
    return sheet


def room() -> Path:
    scene = Image.open(ART / 'Chronicles-expandido.webp').convert('RGBA').resize(SCENE, Image.LANCZOS)
    paper = Image.open(ART / 'chronicles' / 'folha.webp').convert('RGBA')
    rng = random.Random(7)
    for cx, cy, width, angle, kind, pin in SHEETS:
        _paste(scene, _sheet(paper, rng, width, kind, pin), cx, cy, angle)
    # um pergaminho enrolado na prateleira do quadro
    roll = Image.open(ART / 'chronicles' / 'rolo.webp').convert('RGBA')
    _paste(scene, roll.resize((200, int(200 * roll.height / roll.width)), Image.LANCZOS), 1560, 1010, 0)
    # a luz quente fica só em volta das tochas
    glow = Image.new('RGB', SCENE)
    for x in (507, 2055):
        ImageDraw.Draw(glow).ellipse([x - 170, 430, x + 170, 770], fill=(120, 66, 16))
    lit = ImageChops.screen(scene.convert('RGB'), glow.filter(ImageFilter.GaussianBlur(90)))
    target = OUT / 'chronicles-room.webp'
    lit.crop(ROOM).resize((1080, round(1080 * (ROOM[3] - ROOM[1]) / (ROOM[2] - ROOM[0]))), Image.LANCZOS).save(
        target, quality=80, method=6
    )
    return target


def cotton(size=512) -> Path:
    """Folha clara e lisa, com grão macio. O ruído é filtrado em frequência, então o ladrilho emenda sem marca."""
    rng = np.random.default_rng(5)
    fy = np.fft.fftfreq(size)[:, None]
    fx = np.fft.fftfreq(size)[None, :]

    def noise(cell):
        spectrum = np.fft.fft2(rng.standard_normal((size, size))) * np.exp(-((fx**2 + fy**2) * cell**2) * 2)
        value = np.fft.ifft2(spectrum).real
        return value / value.std()

    grain = noise(1.2) * 4.2 + noise(30) * 3.6 + noise(9) * 1.8
    pixels = np.array((249, 239, 212), 'float32') + grain[..., None] * np.array((1, 0.98, 0.92))
    target = OUT / 'cotton.webp'
    Image.fromarray(np.clip(pixels, 0, 255).astype('uint8')).save(target, quality=82, method=6)
    return target
