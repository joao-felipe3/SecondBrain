"""Prepara a arte da Oficina do Alquimista (/evolution) para a tela.

Uso (na pasta Frontend):  python scripts/evolution-scene/build_evolution.py [ARTE.png]

A arte definitiva (3840x2160, com as cores acertadas pelas outras salas) fica fora do Git, em
art-source/scenes/evolution-definitivo-expandido.png. Gera a sala do computador e o recorte da mesa, que é o topo
da tela no celular. As medidas de useEvolutionScene.ts valem para uma arte com esta composição.
"""

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art-source' / 'scenes' / 'evolution-definitivo-expandido.png'
IMAGES = ROOT / 'public' / 'imagens'
SIZE = (3840, 2160)
# a mesa: alambique, frascos, ampulheta e vela
DESK = (86, 1131, 1063, 1829)


def main():
    art = Image.open(Path(sys.argv[1]) if len(sys.argv) > 1 else ART).convert('RGB').resize(SIZE, Image.LANCZOS)
    art.save(IMAGES / 'Evolution-expandido.webp', quality=86, method=6)
    art.crop(DESK).save(IMAGES / 'evolution' / 'mesa.webp', quality=86, method=6)


if __name__ == '__main__':
    main()
