"""Gera a arte da Taverna da Guilda (/shop), a sala atrás da porta do fundo do saguão (Gemini).

Uso (na pasta Frontend):  python scripts/shop-scene/generate_shop.py SAIDA.png [--draft]

Cada chamada gasta 1 imagem (modelo bom; --draft usa o barato). Referências de estilo: o saguão e a Sala de
Campanhas. A arte escolhida vai para art-source/scenes/Shop-expandido.png (fora do Git) e o build_shop.py prepara
o que a tela carrega.
"""

import io
import json
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / 'hall-life'))
import common as C  # noqa: E402

Image.MAX_IMAGE_PIXELS = None
ROOT = HERE.parents[1]
HALL = ROOT / 'public' / 'imagens' / 'Entrada-expandida.webp'
ROOM = ROOT / 'public' / 'imagens' / 'Calendar-expandido.webp'
REF_WIDTH = 1600

PROMPT = (
    'The first image is a hand-drawn 2D illustration of a medieval fantasy adventurers guild hall; the second is '
    'another room of the same guild, drawn by the same artist. Draw a NEW room of the same guild, in EXACTLY the '
    'same illustration style: same outline thickness, cel shading, warm candle and torch light, stone walls, '
    'dark wooden beams, same level of detail and the same palette. '
    'The new room is the GUILD TAVERN AND MERCHANT SHOP, behind the small door at the back of the hall: a cozy '
    'room where adventurers trade the coins they earned for rewards. Show a long wooden merchant counter in the '
    'lower part, shelves behind it with goods (bottles, mugs, sweets in jars, small chests, scrolls, books, a '
    'lute), a stone fireplace with a warm fire on one side, a coin scale and a small pile of gold coins on the '
    'counter, hanging lanterns and a few banners. '
    'In the CENTRE of the back wall, at eye level and large (about one third of the image width and half of its '
    'height), hang a big EMPTY price board: a large blank parchment sheet nailed onto a wooden board with a '
    'carved frame, facing the viewer straight on, flat and evenly lit, with NOTHING written or drawn on it. '
    'Nothing may cover the board: no people, no objects, no shadows across it. '
    'No people in the room. No text, no letters and no numbers anywhere in the image. Wide horizontal view, the '
    'same eye height and perspective as the guild hall.'
)


def reference(path: Path) -> Image.Image:
    image = Image.open(path).convert('RGB')
    return image.resize((REF_WIDTH, round(REF_WIDTH * image.height / image.width)), Image.LANCZOS)


def main():
    out = Path(sys.argv[1])
    manifest = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))
    model = manifest['draftModel' if '--draft' in sys.argv else 'model']
    refs = [reference(HALL), reference(ROOM)]
    print(f'gerando 1 imagem com {model} (16:9, 4K)...')
    png = C.call_gemini_edit(C.load_env_key(), model, PROMPT, refs, '16:9', '4K')
    image = Image.open(io.BytesIO(png)).convert('RGB')
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print('ok', out, image.size)


if __name__ == '__main__':
    main()
