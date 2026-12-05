"""Prepara a arte da Taverna da Guilda (/shop).

Uso (na pasta Frontend):  python scripts/shop-scene/build_shop.py

Entrada:  art-source/scenes/Shop-expandido.png   (arte final, 5504x3072, do generate_shop.py; fica fora do Git)
Saída:    public/imagens/Shop-expandido.webp       (3840 px de largura: o que a tela carrega)

O pergaminho em branco do quadro de preços ocupa x 0,384–0,603 e y 0,294–0,521 da imagem (medido por cor a partir
do centro); a loja é encaixada nele por `SHOP_RECTS` em features/shop/composables/useShopScene.ts.
"""

from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[2]
PNG = ROOT / 'art-source' / 'scenes' / 'Shop-expandido.png'
WEBP = ROOT / 'public' / 'imagens' / 'Shop-expandido.webp'
WIDTH = 3840


def main():
    source = Image.open(PNG).convert('RGB')
    height = round(WIDTH * source.height / source.width)
    source.resize((WIDTH, height), Image.LANCZOS).save(WEBP, quality=88, method=6)
    print('ok', WEBP, (WIDTH, height), f'{WEBP.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
