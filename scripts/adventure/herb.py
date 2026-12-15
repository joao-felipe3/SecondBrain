"""Erva de mana e poção em pixel art, desenhadas aqui (sem IA): a coleta no foco e a bolsa do acampamento.

Uso (na raiz do repositório): python scripts/adventure/herb.py
"""
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'Frontend' / 'public' / 'sprites' / 'adventure' / 'erva-mana.png'

# Cores da floresta pintada (azul-violeta, apagada): folhas em verde-azulado, botões que brilham como mana.
COLORS = {
    '.': (0, 0, 0, 0),
    'o': (14, 20, 36, 255),  # contorno
    'd': (27, 64, 62, 255),  # folha na sombra
    'g': (45, 108, 94, 255),  # folha
    'l': (88, 164, 128, 255),  # folha na luz
    'b': (36, 124, 214, 255),  # botão de mana
    'c': (110, 228, 246, 255),
    'w': (240, 255, 255, 255),
}

W, H = 32, 26
LEAF = [
    '..oooo..',
    '.ollllo.',
    'ollgggdo',
    '.oggddo.',
    '..oddo..',
]
BUD = [
    '..ooo..',
    '.obcbo.',
    'obcwcbo',
    '.obbbo.',
    '..ogo..',
]
BUD_SMALL = [
    '.ooo.',
    'obcbo',
    '.ogo.',
]


def canvas() -> list[list[str]]:
    return [['.'] * W for _ in range(H)]


def stamp(c: list[list[str]], x: int, y: int, pattern: list[str], flip: bool = False) -> None:
    for dy, row in enumerate(pattern):
        for dx, ch in enumerate(row[::-1] if flip else row):
            if ch != '.' and 0 <= x + dx < W and 0 <= y + dy < H:
                c[y + dy][x + dx] = ch


def stem(c: list[list[str]], x: int, top: int, bottom: int) -> None:
    for y in range(top, bottom + 1):
        c[y][x] = 'g'
        c[y][x + 1] = 'd'


def base(c: list[list[str]]) -> None:
    """o montinho de musgo de onde tudo nasce, mais estreito embaixo para a erva não parecer num prato"""
    for x in range(9, 23):
        c[H - 1][x] = 'o'
    for x in range(8, 24):
        c[H - 2][x] = 'd' if 9 <= x <= 22 else 'o'
    for x in range(11, 21):
        c[H - 3][x] = 'g'
    stamp(c, 3, 17, LEAF, flip=True)
    stamp(c, 21, 17, LEAF)


def full() -> list[str]:
    c = canvas()
    base(c)
    stem(c, 8, 11, 21)
    stem(c, 15, 6, 21)
    stem(c, 22, 9, 21)
    stamp(c, 9, 14, LEAF)
    stamp(c, 8, 18, LEAF, flip=True)
    stamp(c, 5, 6, BUD)
    stamp(c, 12, 1, BUD)
    stamp(c, 19, 4, BUD)
    return [''.join(row) for row in c]


def sprout() -> list[str]:
    c = canvas()
    base(c)
    stem(c, 15, 15, 21)
    stamp(c, 14, 12, BUD_SMALL)
    stamp(c, 17, 16, LEAF)
    stamp(c, 7, 16, LEAF, flip=True)
    return [''.join(row) for row in c]


def stub() -> list[str]:
    """o tufo que sobra depois da colheita"""
    c = canvas()
    for x in range(8, 24):
        c[H - 1][x] = 'o'
        c[H - 2][x] = 'd'
    for x, top in ((10, 20), (13, 18), (16, 19), (19, 20), (21, 21)):
        for y in range(top, H - 2):
            c[y][x] = 'g'
    stamp(c, 8, 19, ['.oo', 'ogd', 'odd'])
    return [''.join(row) for row in c]


ART = full()

POTION = [
    '....oooo....',
    '....okko....',
    '....okko....',
    '...oooooo...',
    '....owco....',
    '....occo....',
    '...occcco...',
    '..occcccco..',
    '.obwcccccbo.',
    '.obwbbbbbbo.',
    'obbwbbbbbbbo',
    'obbbbbbbbbbo',
    'obbbbbbbbbbo',
    '.obbbbbbbbo.',
    '..oooooooo..',
]
COLORS['k'] = (184, 111, 80, 255)  # rolha


def draw(art: list[str], out: Path) -> None:
    image = Image.new('RGBA', (len(art[0]), len(art)))
    image.putdata([COLORS[pixel] for row in art for pixel in row])
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print(out, image.size)


draw(ART, OUT)
draw(sprout(), OUT.with_name('erva-mana-broto.png'))
draw(stub(), OUT.with_name('erva-mana-tufo.png'))
draw(POTION, OUT.with_name('pocao.png'))
