"""Prepara a arte da Cozinha (/home).

Uso (na pasta Frontend):  python scripts/kitchen-scene/build_kitchen.py

Entrada:  art-source/scenes/Cozinha-expandido.png   (arte final, 5460x3072, gerada no app do Gemini e ampliada
          no Firefly; fica fora do Git)
Saída:    public/imagens/Cozinha-expandido.webp       (3840 px de largura: o que a tela carrega)

A placa da semana veio com seis etiquetas; aqui as seis são estreitadas e uma delas é repetida, para ficarem sete.
As posições do quadro e dos objetos estão em features/home/components/KitchenRoom.css (frações da imagem).
"""

from pathlib import Path

from PIL import Image, ImageStat

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[2]
PNG = ROOT / 'art-source' / 'scenes' / 'Cozinha-expandido.png'
WEBP = ROOT / 'public' / 'imagens' / 'Cozinha-expandido.webp'
WIDTH = 3840

TAGS = (1257, 1180, 1650, 1340)  # as seis etiquetas, em px da arte de 5460
ORDER = (0, 1, 2, 3, 1, 4, 5)  # a segunda etiqueta aparece de novo no meio


def seven_tags(art: Image.Image) -> None:
    x0, y0, x1, y1 = TAGS
    cell = (x1 - x0) / 6
    cells = [art.crop((round(x0 + i * cell), y0, round(x0 + (i + 1) * cell), y1)) for i in range(6)]
    for slot, source in enumerate(ORDER):
        left = x0 + round(slot * (x1 - x0) / 7)
        right = x0 + round((slot + 1) * (x1 - x0) / 7)
        piece = cells[source].resize((right - left, y1 - y0), Image.LANCZOS)
        # a luz muda ao longo da placa: a etiqueta repetida pega o tom do lugar onde entra
        if slot == 4:
            piece = relight(piece, wood(cells[source]), wood(cells[4]))
        art.paste(piece, (left, y0))


def wood(cell: Image.Image) -> list[float]:
    """Cor média da madeira logo acima da etiqueta."""
    return ImageStat.Stat(cell.crop((0, 0, cell.width, cell.height // 10))).mean


def relight(piece: Image.Image, was: list[float], now: list[float]) -> Image.Image:
    bands = [band.point(lambda v, k=now[i] / was[i]: min(255, round(v * k))) for i, band in enumerate(piece.split())]
    return Image.merge('RGB', bands)


def main():
    source = Image.open(PNG).convert('RGB')
    seven_tags(source)
    height = round(WIDTH * source.height / source.width)
    source.resize((WIDTH, height), Image.LANCZOS).save(WEBP, quality=88, method=6)
    print('ok', WEBP, (WIDTH, height), f'{WEBP.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
