"""Cenário PROVISÓRIO do acampamento na floresta, desenhado por código até a arte definitiva (plano, passo 9).

Uso (na raiz do repositório): python scripts/adventure/camp_scene.py
"""
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[2] / 'Frontend/public/sprites/adventure/acampamento-floresta.webp'
W, H = 1920, 1080
rng = random.Random(7)


def gradient(top, bottom, height):
    column = Image.new('RGB', (1, height))
    for y in range(height):
        k = y / (height - 1)
        column.putpixel((0, y), tuple(round(a + (b - a) * k) for a, b in zip(top, bottom)))
    return column.resize((W, height))


def layer(draw_on, blur=0.0):
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw_on(ImageDraw.Draw(img))
    return img.filter(ImageFilter.GaussianBlur(blur)) if blur else img


def pine(d, x, base, height, color):
    d.rectangle([x - height * 0.02, base - height * 0.2, x + height * 0.02, base], fill=color)
    for i in range(7):
        top = base - height + i * height * 0.11
        half = height * (0.055 + i * 0.028)
        jag = height * 0.012
        d.polygon(
            [(x, top), (x + half, top + height * 0.2 + rng.uniform(-jag, jag)),
             (x + half * 0.35, top + height * 0.17), (x - half * 0.35, top + height * 0.18),
             (x - half, top + height * 0.2 + rng.uniform(-jag, jag))],
            fill=color,
        )


def forest(base, low, high, step, color):
    def draw(d):
        x = -40
        while x < W + 40:
            pine(d, x, base + rng.uniform(-15, 25), rng.uniform(low, high), color)
            x += rng.uniform(step * 0.6, step * 1.4)
        d.rectangle([0, base, W, H], fill=color)

    return layer(draw, 0.6)


def glow(center, radius, color, alpha):
    x, y = center
    rx, ry = radius
    return layer(lambda d: d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=color + (alpha,)), min(rx, ry) * 0.45)


scene = gradient((9, 12, 30), (38, 52, 74), H).convert('RGBA')
scene.alpha_composite(layer(lambda d: [
    d.ellipse([x, y, x + s, y + s], fill=(220, 228, 255, rng.randint(60, 200)))
    for x, y, s in ((rng.randrange(W), rng.randrange(430), rng.choice((2, 2, 3))) for _ in range(240))
]))
scene.alpha_composite(glow((1560, 170), (150, 150), (170, 190, 230), 90))
scene.alpha_composite(layer(lambda d: d.ellipse([1510, 120, 1610, 220], fill=(232, 236, 244, 255)), 1.2))
scene.alpha_composite(forest(340, 90, 290, 62, (30, 44, 62, 255)))
scene.alpha_composite(glow((700, 345), (900, 70), (130, 160, 185), 85))  # névoa
scene.alpha_composite(forest(405, 140, 260, 118, (20, 31, 42, 255)))
scene.alpha_composite(glow((1300, 430), (800, 60), (110, 138, 160), 70))
# clareira
scene.alpha_composite(layer(lambda d: d.ellipse([-500, 405, W + 500, 1900], fill=(24, 22, 24, 255)), 2))
for side in (-1, 1):
    scene.alpha_composite(layer(lambda d, s=side: [
        pine(d, W / 2 + s * (W / 2 - rng.uniform(-40, 230)), rng.uniform(650, 760), rng.uniform(520, 700), (8, 13, 17, 255))
        for _ in range(3)
    ]))
# fogueira: a luz é local, cada material pega a cor dela
fire = (1620, 680)
scene.alpha_composite(glow((fire[0], fire[1] + 20), (560, 210), (214, 108, 40), 120))
scene.alpha_composite(glow((fire[0], fire[1] - 20), (230, 150), (255, 156, 60), 120))


def props(d):
    fire = (960, 870)
    for x, y, w, h in ((730, 905, 190, 48), (1010, 915, 200, 46)):  # troncos para sentar
        d.rounded_rectangle([x, y, x + w, y + h], 22, fill=(78, 46, 30, 255), outline=(30, 18, 14, 255), width=4)
        end = x + w - 40 if x < fire[0] else x
        d.ellipse([end, y + 3, end + 40, y + h - 3], fill=(150, 98, 60, 255), outline=(40, 22, 14, 255), width=3)
    for i in range(11):  # pedras em volta do fogo
        x = fire[0] - 110 + i * 22
        y = fire[1] + 28 + (14 if 2 < i < 8 else 0) + rng.uniform(-4, 4)
        d.ellipse([x - 17, y - 11, x + 17, y + 13], fill=(96, 78, 70, 255), outline=(34, 26, 24, 255), width=3)
    for a, b in (((900, 885), (1005, 850)), ((915, 848), (1022, 888))):  # lenha
        d.line([a, b], fill=(52, 30, 20, 255), width=20)
    for cx, height, width, color in (  # chama parada; o movimento vem do CSS
        (960, 135, 46, (232, 92, 28, 255)), (930, 85, 30, (232, 110, 30, 255)), (992, 95, 30, (240, 120, 30, 255)),
        (960, 92, 30, (255, 176, 52, 255)), (958, 52, 17, (255, 232, 140, 255)),
    ):
        d.polygon([(cx, 862 - height), (cx + width * 0.55, 862 - height * 0.45), (cx + width, 848),
                   (cx + width * 0.55, 872), (cx - width * 0.55, 872), (cx - width, 848),
                   (cx - width * 0.5, 862 - height * 0.5)], fill=color)


def raised(draw, lift, shift):
    """Camada desenhada no chão original e levada para os lados da caixa de diálogo, que ocupa o centro."""
    moved = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    moved.paste(layer(draw, 0.7), (shift, -lift))
    return moved


scene.alpha_composite(raised(props, 190, 660))
# barraca
scene.alpha_composite(raised(lambda d: (
    d.polygon([(250, 930), (430, 700), (620, 940)], fill=(92, 66, 46, 255), outline=(36, 24, 18, 255)),
    d.polygon([(430, 700), (620, 940), (520, 946)], fill=(132, 90, 56, 255), outline=(36, 24, 18, 255)),
    d.polygon([(362, 934), (430, 776), (478, 940)], fill=(26, 18, 16, 255)),
    d.line([(430, 690), (430, 712)], fill=(36, 24, 18, 255), width=8),
), 190, -130))

OUT.parent.mkdir(parents=True, exist_ok=True)
scene.convert('RGB').save(OUT, quality=82, method=6)
print(OUT.name, OUT.stat().st_size // 1024, 'KB')
