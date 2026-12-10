"""Prepara a arte do Gabinete do Estrategista (/day).

Uso (na pasta Frontend):  python scripts/day-scene/build_day.py

Entrada:  art-source/scenes/day-expandido.png ou .jpg   (arte final, 5440x3060, upscale do Gemini; fica fora do Git)
Saída:    public/imagens/Day-expandido.webp      (3840 px de largura: o que a tela carrega)

As engrenagens e o pêndulo da esquerda foram tiradas da pintura de propósito: vão ser desenhadas em 3D por cima
(como a esfera armilar do calendário). A região onde ficavam é x 0,00–0,14 e y 0,10–0,64 da imagem.
"""

from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[2]
SOURCES = [ROOT / 'art-source' / 'scenes' / f'day-expandido.{ext}' for ext in ('png', 'jpg')]
SOURCE = next((path for path in SOURCES if path.exists()), SOURCES[0])
WEBP = ROOT / 'public' / 'imagens' / 'Day-expandido.webp'
WIDTH = 3840


def main():
    source = Image.open(SOURCE).convert('RGB')
    height = round(WIDTH * source.height / source.width)
    source.resize((WIDTH, height), Image.LANCZOS).save(WEBP, quality=88, method=6)
    print('ok', WEBP, (WIDTH, height), f'{WEBP.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
