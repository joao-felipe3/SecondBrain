"""A mesa do mapa só com o Bram, para o final em que a Nara não volta. Recorte local, sem chamada paga.

Uso (na raiz do repositório): python scripts/adventure/table_bram.py

Parte da vinheta `planners-table`: apaga a metade da Nara (o fundo do Saguão não tem ninguém pintado) e rasga o mapa ao
meio. Rode de novo se a vinheta original for exportada outra vez, porque o export reescreve o `hall-life.json`.
"""
import json
import shutil
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
HALL = ROOT / 'Frontend' / 'public' / 'vfx' / 'hall-life'
SOURCE = HALL / 'planners-table'
TARGET = HALL / 'planners-table-bram'
DATA = ROOT / 'Frontend' / 'features' / 'hall' / 'data' / 'hall-life.json'

# em pixels do repouso `a.webp` (289 x 242); a tela da marionete é 3 vezes isso
SCALE = 3
TORN = [(150, 79), (156, 87), (149, 95), (157, 103), (150, 111), (155, 119), (151, 127)]
KEEP = TORN[:1] + [(170, 72), (170, 0), (289, 0), (289, 242), (165, 242), (165, 150), (200, 140), (200, 129)] + TORN[::-1]
INK = (70, 38, 20)


def canvas_layers(size: tuple[int, int]) -> tuple[Image.Image, Image.Image]:
    """Máscara do que fica e o traço escuro da borda rasgada, na tela da marionete."""
    mask = Image.new('L', size, 0)
    ImageDraw.Draw(mask).polygon([(x * SCALE, y * SCALE) for x, y in KEEP], fill=255)
    edge = Image.new('L', size, 0)
    ImageDraw.Draw(edge).line([(x * SCALE, y * SCALE) for x, y in TORN], fill=210, width=5, joint='curve')
    return mask.filter(ImageFilter.GaussianBlur(1)), edge.filter(ImageFilter.GaussianBlur(0.8))


def cut(image: Image.Image, mask: Image.Image, edge: Image.Image) -> Image.Image:
    alpha = image.getchannel('A')
    painted = image.convert('RGB')
    painted.paste(INK, (0, 0), edge)
    painted.putalpha(ImageChops.multiply(alpha, mask))
    return painted


def main() -> None:
    shutil.rmtree(TARGET, ignore_errors=True)
    shutil.copytree(SOURCE, TARGET)
    puppet = json.loads((TARGET / 'puppet' / 'puppet.json').read_text(encoding='utf-8'))
    size = tuple(puppet['size'])
    mask, edge = canvas_layers(size)

    def save(image: Image.Image, path: Path) -> None:
        image.save(path, 'WEBP', quality=92, method=6)

    rest = Image.open(SOURCE / 'a.webp').convert('RGBA')
    save(cut(rest, mask.resize(rest.size, Image.LANCZOS), edge.resize(rest.size, Image.LANCZOS)), TARGET / 'a.webp')
    for file, x, y, w, h in puppet['images'].values():
        path = TARGET / 'puppet' / file
        image = Image.open(SOURCE / 'puppet' / file).convert('RGBA')
        if file.startswith('rosto_r_'):  # as expressões da Nara somem
            image.putalpha(0)
        elif file in ('base.webp', 'figura.webp'):
            box = (x, y, x + w, y + h)
            image = cut(image, mask.crop(box).resize(image.size), edge.crop(box).resize(image.size))
        else:
            continue  # rostos e braço do Bram ficam inteiros
        save(image, path)

    text = DATA.read_text(encoding='utf-8')
    data = json.loads(text)
    if 'planners-table-bram' not in data:
        entry = json.loads(json.dumps(data['planners-table']).replace('/planners-table/', '/planners-table-bram/'))
        entry['tooltip'] = '🗺️ Bram olhando a metade do mapa'
        data['planners-table-bram'] = entry
        DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(TARGET)


if __name__ == '__main__':
    main()
