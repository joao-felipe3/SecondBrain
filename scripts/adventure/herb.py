"""Erva de mana em pixel art, desenhada aqui (sem IA), para a coleta durante o foco.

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

image = Image.new('RGBA', (len(ART[0]), len(ART)))
image.putdata([COLORS[pixel] for row in ART for pixel in row])
OUT.parent.mkdir(parents=True, exist_ok=True)
image.save(OUT)
print(OUT, image.size)
