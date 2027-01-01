"""Prepara a arte do Mercado (/market).

Uso (na pasta Frontend):  python scripts/market-scene/build_market.py

Entrada:  art-source/scenes/Mercado-expandido.jpg   (gerada no app do Gemini, com upscale; fica fora do Git)
Saída:    public/imagens/Mercado-expandido.webp       (o que a tela carrega)

As posições do quadro e dos objetos estão em features/market/components/MarketRoom.css (frações da imagem).
"""

from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art-source' / 'scenes' / 'Mercado-expandido.jpg'
WEBP = ROOT / 'public' / 'imagens' / 'Mercado-expandido.webp'
WIDTH = 3840


def main():
    source = Image.open(SOURCE).convert('RGB')
    height = round(WIDTH * source.height / source.width)
    art = source.resize((WIDTH, height), Image.LANCZOS)
    art.save(WEBP, quality=88, method=6)
    print('ok', WEBP, art.size, f'{WEBP.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
