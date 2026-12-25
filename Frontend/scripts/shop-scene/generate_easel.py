"""Pinta o cavalete de descanso DENTRO de um recorte da Taverna (Gemini): recebe a luz, a perspectiva e a sombra da sala.

Uso (na pasta Frontend):  python scripts/shop-scene/generate_easel.py SAIDA.png [--draft]

Cada chamada gasta 1 imagem. A escolhida vai para art-source/scenes/Shop-cavalete-expandido.png (fora do Git).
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

ROOM = HERE.parents[1] / 'public' / 'imagens' / 'Shop-expandido.webp'
#: recorte 16:9 da sala (px da arte de 3840): a ponta do balcão, o chão e a lareira
PLATE = (1900, 1052, 3840, 2143)

PROMPT = (
    'Edit the attached image. Keep the same camera, framing, size, line work and colors. Change nothing except '
    'adding ONE new object. '
    'ADD: a small tavern menu easel (A-frame chalkboard stand) standing on the stone floor, in front of the RIGHT '
    'panel of the wooden counter, just left of the fireplace. It is painted by the same artist, as if it had '
    'always been part of this room. '
    'SIZE AND PLACE: about one third of the image width. Its top edge sits just below the counter top and does '
    'not cover the open book. Its feet rest on the floor, in front of the counter and above the bottom edge of '
    'the image. The whole easel is visible, including the feet. It is a human-sized object, a bit lower than the '
    'counter. '
    'SHAPE: landscape slate board, wider than tall, facing the viewer almost straight on, leaning back very '
    'slightly. Thick hand-made wooden frame, slightly uneven, with worn corners and visible pegs. Two sturdy '
    'front legs and one back leg. A narrow wooden ledge under the slate holds a stub of white chalk and a small '
    'folded cloth. The slate is large, flat and EMPTY. '
    'MATERIALS: the frame is the same dark reddish-brown wood as the counter, with the same grain and the same '
    'dark outlines. It must not look orange or new. The slate is dark charcoal with a faint purple tint and soft '
    'smudges of old chalk. '
    'LIGHT: the fireplace on the right is the light source. A thin warm highlight on the right edges of the frame '
    'and legs, and a faint warm glow on the right side of the slate. The left side is in cool purple shadow. The '
    'feet touch the floor with dark contact shadows, and a soft shadow falls to the left, over the floor and the '
    'counter panel. '
    'DO NOT: no text, letters, numbers, drawings or symbols on the slate. No metal corners. No people. No glow or '
    'outline around the easel. Do not add an orange filter: the stone stays purple-gray, and only surfaces near '
    'the fire are warm. Do not move, redraw or recolor the counter, book, barrels, rug, floor or fireplace.'
)


def main():
    out = Path(sys.argv[1])
    manifest = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))
    model = manifest['draftModel' if '--draft' in sys.argv else 'model']
    plate = Image.open(ROOM).convert('RGB').crop(PLATE)
    print(f'gerando 1 imagem com {model} (16:9, 2K)...')
    png = C.call_gemini_edit(C.load_env_key(), model, PROMPT, [plate], '16:9', '2K')
    image = Image.open(io.BytesIO(png)).convert('RGB')
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print('ok', out, image.size)


if __name__ == '__main__':
    main()
