"""O chefe da floresta (Grolm): variação das folhas do goblin, sem chamada paga.

Uso (na raiz do repositório): python scripts/adventure/chief.py

Troca o verde pelo oliva do retrato, escurece o couro, põe uma coroa de ferro presa aos olhos e aumenta o corpo.
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MONSTERS = ROOT / 'Frontend' / 'public' / 'sprites' / 'monsters'
# a folha de `idle` tem 62 quadros em uma linha e o WebP vai até 16383 px de largura
SCALE_UP = {'goblin-focus-px': 256 / 214, 'goblin-px': 1.2}

CROWN = [
    'o.....o.....o',
    'io...oio...oi',
    'iio.oiiio.oii',
    'iiioiiiiioiii',
    'iiiiiirriiiii',
    'ooooooooooooo',
]
CROWN_COLORS = {'o': (38, 30, 34, 255), 'i': (196, 168, 96, 255), 'r': (168, 44, 40, 255)}


def recolor(image: Image.Image) -> Image.Image:
    pixels = []
    for r, g, b, a in image.get_flattened_data():
        if g > r * 1.15 and g > b * 1.15:  # pele
            r, g, b = round(g * 0.63), round(g * 0.64), round(g * 0.28)
        elif r > g * 1.35 and r > b * 1.35:  # couro
            r, g, b = round(r * 0.72), round(g * 0.5), round(b * 0.62)
        pixels.append((r, g, b, a))
    out = Image.new('RGBA', image.size)
    out.putdata(pixels)
    return out


def eyes(frame: Image.Image) -> list[tuple[int, int]]:
    px = frame.load()
    w, h = frame.size
    return [
        (x, y)
        for y in range(h)
        for x in range(w)
        if px[x, y][3] > 200 and px[x, y][0] > 220 and px[x, y][1] > 200 and px[x, y][2] < 130
    ]


def size_of_standing(frame: Image.Image) -> int:
    """Altura mínima do desenho de pé; caído ele fica bem mais baixo (o quadro tem 214 ou 135 px)."""
    return round(frame.height * 0.37)


def crown_spot(frame: Image.Image) -> tuple[int, int] | None:
    """Centro e topo da cabeça, achados a partir dos olhos; sem olhos à vista (ou caído), sem coroa."""
    found = eyes(frame)
    box = frame.getbbox()
    if not found or box is None or box[3] - box[1] < size_of_standing(frame):
        return None
    xs = [x for x, _ in found]
    eye_y = min(y for _, y in found)
    # de perfil a cabeça se estende para trás dos olhos; de frente, fica em volta deles
    center = round((min(xs) + max(xs)) / 2) + (0 if max(xs) - min(xs) > 9 else 5)
    px = frame.load()
    top = eye_y
    while top > 0 and px[center, top - 1][3] > 40:
        top -= 1
    return center, top


def crowned(frame: Image.Image) -> Image.Image:
    spot = crown_spot(frame)
    if spot is None:
        return frame
    crown = Image.new('RGBA', (len(CROWN[0]), len(CROWN)))
    for y, row in enumerate(CROWN):
        for x, key in enumerate(row):
            if key != '.':
                crown.putpixel((x, y), CROWN_COLORS[key])
    crown = crown.resize((crown.width * 2, crown.height * 2), Image.NEAREST)
    frame = frame.copy()
    frame.alpha_composite(crown, (spot[0] - crown.width // 2, max(0, spot[1] - crown.height + 4)))
    return frame


def build(name: str, factor: float) -> None:
    source = MONSTERS / name
    target = MONSTERS / name.replace('goblin', 'chief')
    target.mkdir(exist_ok=True)
    manifest = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))
    size = manifest['frameSize']
    bigger = round(size * factor)
    manifest['actorId'] = manifest['actorId'].replace('goblin', 'chief')
    manifest['frameSize'] = bigger
    for action in manifest['actions'].values():
        file = action['sheet'].rsplit('/', 1)[1]
        sheet = recolor(Image.open(source / file).convert('RGBA'))
        columns = sheet.width // size
        out = Image.new('RGBA', (columns * bigger, sheet.height // size * bigger))
        for index in range(action['frames']):
            x, y = index % columns, index // columns
            frame = sheet.crop((x * size, y * size, (x + 1) * size, (y + 1) * size))
            out.paste(crowned(frame).resize((bigger, bigger), Image.NEAREST), (x * bigger, y * bigger))
        out.save(target / file, 'WEBP', lossless=True, method=6)
        action['sheet'] = action['sheet'].replace(name, target.name)
    ratio = bigger / size
    manifest['anchor'] = {key: round(value * ratio) for key, value in manifest['anchor'].items()}
    (target / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(target, bigger)


if __name__ == '__main__':
    for actor, factor in SCALE_UP.items():
        build(actor, factor)
