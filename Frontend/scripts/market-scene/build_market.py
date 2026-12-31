"""Prepara a arte do Mercado (/market).

Uso (na pasta Frontend):  python scripts/market-scene/build_market.py

Entrada:  art-source/scenes/Mercado-expandido.jpg   (gerada no app do Gemini; fica fora do Git). A atual tem
          1344x756: falta o upscale no Firefly. Com a versão grande no mesmo caminho, é só rodar de novo.
Saída:    public/imagens/Mercado-expandido.webp       (o que a tela carrega)

As posições do quadro e dos objetos estão em features/market/components/MarketRoom.css (frações da imagem).
"""

from pathlib import Path

from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art-source' / 'scenes' / 'Mercado-expandido.jpg'
WEBP = ROOT / 'public' / 'imagens' / 'Mercado-expandido.webp'
WIDTH = 3840
SMALL = 2688  # o dobro da arte sem upscale: esticar mais só pesa o arquivo


def main():
    source = Image.open(SOURCE).convert('RGB')
    width = WIDTH if source.width >= WIDTH else SMALL
    height = round(width * source.height / source.width)
    art = source.resize((width, height), Image.LANCZOS)
    if source.width < width:
        art = art.filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=2))
    art.save(WEBP, quality=88, method=6)
    print('ok', WEBP, art.size, f'{WEBP.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
