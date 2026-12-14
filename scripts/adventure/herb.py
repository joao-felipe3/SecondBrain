"""Erva de mana e poção em pixel art, desenhadas aqui (sem IA): a coleta no foco e a bolsa do acampamento.

Uso (na raiz do repositório): python scripts/adventure/herb.py
"""
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'Frontend' / 'public' / 'sprites' / 'adventure' / 'erva-mana.png'

COLORS = {
    '.': (0, 0, 0, 0),
    'o': (24, 20, 37, 255),  # contorno
    'd': (38, 92, 66, 255),  # folha na sombra
    'g': (62, 137, 72, 255),  # folha
    'l': (99, 199, 77, 255),  # folha na luz
    'b': (0, 149, 233, 255),  # botão de mana
    'c': (44, 232, 245, 255),
    'w': (255, 255, 255, 255),
}

ART = [
    '.........ooo............',
    '........obcbo...........',
    '...ooo..obwco....ooo....',
    '..obcbo.obcbo...obcbo...',
    '..obwco..obo....obwco...',
    '..obcbo...g.....obcbo...',
    '...obo....g......obo....',
    '....g.....g.......g.....',
    '....gg....g......gg.....',
    '.ooo.g....g.....g.ooo...',
    'ollgo.g...g....g.ogllo..',
    'oglggo.g..g...g.oggglo..',
    '.ogggdogg.g..ggodgggo...',
    '..oddddoggggggodddddo...',
    '...ooooodggggdooooooo...',
    '.ollggggodggdoggggglllo.',
    '..oggdddddddddddddggo...',
    '...ooooooddddddooooo....',
    '.........oooooo.........',
]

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
draw(POTION, OUT.with_name('pocao.png'))
