"""Ícones do app instalado (public/icons e public/favicon.ico), recortados do escudo pintado no Salão de Crônicas.

Rode de `Frontend/`:

    python scripts/app-icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ART = Path('public/imagens/Chronicles-expandido.webp')
OUT = Path('public/icons')
# onde o escudo está na arte, e o contorno dele neste recorte ampliado
BOX = (1493, 254, 1707, 496)
SIZE = (910, 1036)
OUTLINE = [
    (457, 64), (515, 98), (590, 135), (670, 165), (750, 188), (820, 202), (822, 260), (818, 400), (802, 560),
    (775, 655), (730, 755), (670, 838), (600, 903), (520, 958), (457, 980), (390, 953), (312, 898), (242, 833),
    (187, 753), (142, 658), (114, 558), (97, 400), (90, 260), (92, 202), (170, 186), (250, 162), (330, 132), (400, 98),
]  # fmt: skip
CENTER, EDGE = (92, 46, 22), (26, 15, 10)  # a borda é a cor de fundo do app
MASTER = 1024


def shield() -> Image.Image:
    image = Image.open(ART).convert('RGB').crop(BOX).resize(SIZE, Image.LANCZOS)
    mask = Image.new('L', SIZE, 0)
    ImageDraw.Draw(mask).polygon(OUTLINE, fill=255)
    image.putalpha(mask.filter(ImageFilter.GaussianBlur(1.5)))
    return image.crop(image.getbbox())


def icon(size: int, share: float, transparent: bool = False) -> Image.Image:
    """`share`: quanto da altura o escudo ocupa."""
    if transparent:
        base = Image.new('RGBA', (MASTER, MASTER), (0, 0, 0, 0))
    else:
        glow = Image.radial_gradient('L').resize((MASTER, MASTER))
        base = Image.composite(
            Image.new('RGB', glow.size, EDGE), Image.new('RGB', glow.size, CENTER), glow
        ).convert('RGBA')
    art = shield()
    height = round(MASTER * share)
    art = art.resize((round(art.width * height / art.height), height), Image.LANCZOS)
    base.alpha_composite(art, ((MASTER - art.width) // 2, (MASTER - height) // 2))
    return base.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    # a máscara do Android corta até 20% de cada lado: o escudo fica no miolo
    files = {
        'icon-192.png': icon(192, 0.8),
        'icon-512.png': icon(512, 0.8),
        'maskable-512.png': icon(512, 0.58),
        'apple-touch-icon.png': icon(180, 0.72),
    }
    for name, image in files.items():
        image.convert('RGB').quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(OUT / name, optimize=True)
        print(f'{name}: {(OUT / name).stat().st_size // 1024} KB')
    icon(64, 0.98, transparent=True).save('public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])


if __name__ == '__main__':
    main()
