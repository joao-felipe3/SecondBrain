"""Ferimentos do herói (Fase 14, requisito 6), desenhados por código: sem Gemini e sem crédito.

    python Frontend/scripts/hero-avatar/wounds.py            # -> public/imagens/hero/wounds/

O rosto fica no mesmo pixel nos cinco tiers, então cada recorte serve em todos. Os desenhos usam as coordenadas de um
recorte do rosto (370 px da tela do herói) ampliado para 900. Os recortes saem com a caixa BOX da tela 1024x1536, a
mesma de `HERO_WOUND_BOX` em `features/hero/composables/useHeroAvatar.ts`.

- machucado.webp  curativo na bochecha e arranhões
- ferido.webp     o mesmo, com a faixa na cabeça
- abatido.webp    o rosto cansado do boneco (`olhos_cansados`) cortado no queixo, para os tiers sem boneco
- coroa.webp      a coroa do lendário, recortada da pintura dele: volta por cima do rosto cansado
"""

import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERO = Path(__file__).resolve().parents[2] / "public" / "imagens" / "hero"
OUT = HERO / "wounds"

BOX = (330, 150, 700, 520)
SIDE = BOX[2] - BOX[0]
N = SIDE * 8  # desenha 8x maior e reduz
F = N / 900
INK = (52, 24, 20, 255)
SEAM = (150, 104, 74, 255)


def scaled(points):
    return [(x * F, y * F) for x, y in points]


def curve(p0, p1, p2, steps=160):
    """Bézier quadrática, em pontos."""
    out = []
    for i in range(steps + 1):
        t = i / steps
        a, b, c = (1 - t) ** 2, 2 * t * (1 - t), t * t
        out.append((a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]))
    return out


def canvas():
    return Image.new("RGBA", (N, N), (0, 0, 0, 0))


def gradient(left, right, x0, x1):
    """Tecido claro do lado da tocha (esquerda) e na sombra do outro."""
    row = Image.new("RGBA", (N, 1))
    for x in range(N):
        t = min(1, max(0, (x / F - x0) / (x1 - x0)))
        row.putpixel((x, 0), tuple(int(a + (b - a) * t) for a, b in zip(left, right)) + (255,))
    return row.resize((N, N))


def shape(layer, outline, texture, ink):
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).polygon(scaled(outline), fill=255)
    layer.paste(texture, (0, 0), mask)
    closed = scaled(outline + outline[:2])
    ImageDraw.Draw(layer).line(closed, fill=INK, width=int(ink * F), joint="curve")
    return mask


def stroke(layer, points, color, width):
    """Traço que afina nas pontas."""
    draw = ImageDraw.Draw(layer)
    last = len(points) - 1
    for i, (x, y) in enumerate(points):
        r = width * F / 2 * (0.2 + 0.8 * math.sin(math.pi * i / last))
        draw.ellipse([x * F - r, y * F - r, x * F + r, y * F + r], fill=color)


def plaster():
    layer = canvas()
    cx, cy, angle = 527, 668, math.radians(-32)
    w, h = 37, 14

    def at(x, y):
        return (
            cx + x * math.cos(angle) - y * math.sin(angle),
            cy + x * math.sin(angle) + y * math.cos(angle),
        )

    outline = []
    for side, start in ((1, -90), (-1, 90)):
        for i in range(25):
            t = math.radians(start + i * 7.5)
            outline.append(at(side * (w - h) + h * math.cos(t), h * math.sin(t)))
    shape(layer, outline, gradient((226, 196, 150), (196, 158, 120), 490, 565), 4)
    draw = ImageDraw.Draw(layer)
    pad = scaled([at(-12, -10), at(12, -10), at(12, 10), at(-12, 10)])
    draw.polygon(pad, fill=(240, 222, 190, 255))
    draw.line(pad + pad[:1], fill=SEAM, width=int(2 * F))
    for x in (-22, 22):
        for y in (-4, 4):
            px, py = at(x, y)
            r = 1.7
            draw.ellipse([(px - r) * F, (py - r) * F, (px + r) * F, (py + r) * F], fill=SEAM)
    return layer


def scratches():
    layer = canvas()
    for a, b, c, width in (
        ((322, 655), (328, 672), (341, 686), 6),
        ((334, 650), (340, 664), (351, 675), 5),
    ):
        line = curve(a, b, c)
        stroke(layer, line, (122, 38, 30, 235), width)
        stroke(layer, [(x - 1, y - 1) for x, y in line], (186, 74, 54, 200), width * 0.45)
    return layer


def headband():
    layer = canvas()
    cloth = gradient((244, 222, 180), (176, 150, 138), 300, 625)
    # as pontas do nó, atrás da cabeça
    shape(layer, curve((610, 462), (652, 468), (664, 512)) + curve((648, 519), (632, 490), (606, 484)), cloth, 4)
    shape(layer, curve((610, 468), (637, 494), (633, 540)) + curve((617, 537), (616, 504), (602, 486)), cloth, 4)

    # as bordas curvam nas pontas, acompanhando a cabeça
    outline = (
        curve((306, 474), (430, 471), (545, 458))
        + curve((545, 458), (592, 450), (617, 442))
        + curve((617, 442), (628, 460), (620, 482))
        + curve((620, 482), (595, 495), (548, 504))
        + curve((548, 504), (430, 520), (311, 511))
        + curve((311, 511), (300, 494), (306, 474))
    )
    mask = shape(layer, outline, cloth, 5)

    folds = canvas()
    for a, b, c in (
        ((308, 500), (420, 506), (530, 462)),
        ((372, 474), (470, 492), (560, 500)),
        ((540, 474), (585, 474), (618, 460)),
    ):
        stroke(folds, curve(a, b, c), (132, 96, 78, 255), 3)
    folds.putalpha(folds.getchannel("A").filter(ImageFilter.GaussianBlur(0.8 * F)).point(lambda v: v * 0.6))
    stain = canvas()
    draw = ImageDraw.Draw(stain)
    for x, y, rx, ry, alpha in ((365, 489, 20, 11, 150), (374, 492, 11, 7, 190), (352, 485, 8, 6, 130)):
        draw.ellipse([(x - rx) * F, (y - ry) * F, (x + rx) * F, (y + ry) * F], fill=(142, 44, 34, alpha))
    detail = Image.alpha_composite(stain.filter(ImageFilter.GaussianBlur(2.5 * F)), folds)
    detail.putalpha(ImageChops.multiply(detail.getchannel("A"), mask))
    layer = Image.alpha_composite(layer, detail)
    # o contorno volta por cima das dobras
    ImageDraw.Draw(layer).line(scaled(outline + outline[:2]), fill=INK, width=int(5 * F), joint="curve")
    return layer


def worn_face():
    """O retalho do boneco, sem o pescoço: nos tiers altos ele cobriria a gola da armadura."""
    puppet = HERO / "puppet" / "aprendiz"
    file, x, y, w, h = json.loads((puppet / "puppet.json").read_text("utf-8"))["images"]["olhos_cansados"]
    patch = Image.open(puppet / file).convert("RGBA").resize((round(w), round(h)))
    face = Image.new("RGBA", (SIDE, SIDE), (0, 0, 0, 0))
    face.paste(patch, (round(x) - BOX[0], round(y) - BOX[1]))
    chin = Image.new("L", (N, N), 0)
    ImageDraw.Draw(chin).polygon(
        scaled(
            [(265, 430), (645, 430), (645, 690), (566, 694), (556, 745), (488, 818)]
            + [(440, 832), (385, 826), (352, 770), (290, 690)]
        ),
        fill=255,
    )
    chin = chin.resize((SIDE, SIDE), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1))
    face.putalpha(ImageChops.multiply(face.getchannel("A"), chin))
    return face


def crown():
    """Coordenadas na própria caixa BOX (370 px)."""
    top = [(121, 191), (128, 187), (137, 182), (150, 184), (158, 182), (164, 176), (170, 181), (180, 177)]
    top += [(188, 180), (200, 176), (212, 183), (228, 186), (240, 188), (246, 184), (254, 192), (256, 206)]
    under = [(252, 212), (240, 213), (232, 203), (215, 201), (203, 202), (200, 203), (194, 198), (180, 197)]
    under += [(172, 202), (166, 207), (158, 203), (148, 199), (138, 203), (128, 205), (123, 204)]
    mask = Image.new("L", (SIDE * 8, SIDE * 8), 0)
    ImageDraw.Draw(mask).polygon([(x * 8, y * 8) for x, y in top + under], fill=255)
    art = Image.open(HERO / "tier-lendario.webp").convert("RGBA").crop(BOX)
    art.putalpha(mask.resize((SIDE, SIDE), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.7)))
    return art


def stack(*layers):
    out = canvas()
    for layer in layers:
        out = Image.alpha_composite(out, layer)
    return out.resize((SIDE, SIDE), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    art = {
        "machucado": stack(plaster(), scratches()),
        "ferido": stack(headband(), plaster(), scratches()),
        "abatido": worn_face(),
        "coroa": crown(),
    }
    for name, image in art.items():
        path = OUT / f"{name}.webp"
        image.save(path, quality=92, method=6)
        print(f"{path.name}: {path.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
