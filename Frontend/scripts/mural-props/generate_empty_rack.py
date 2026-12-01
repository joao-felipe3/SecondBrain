"""Desenha a parede e o suporte sem as espadas e sem o escudo (Gemini: 1 imagem por chamada).

Uso (na pasta Frontend):  python scripts/mural-props/generate_empty_rack.py SAIDA.png

A imagem escolhida é guardada em scripts/mural-props/art/empty-rack.webp; o build_mural.py a usa como
fundo e para achar o contorno dos objetos, então não é preciso gerar de novo.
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

ART = HERE.parents[1] / 'public' / 'imagens' / 'Mural-expandido.webp'
PLATE = (60, 1400, 940, 2964)  # 9:16
PLATE_ASPECT = '9:16'
SCALE = 2

PROMPT = (
    'This image is a crop of a hand-drawn 2D illustration of a medieval fantasy guild hall. '
    'Edit it: REMOVE all three swords from the wooden weapon rack, and REMOVE the large shield with the '
    'crossed axes from the wall, together with every shadow cast by the swords and by the shield. '
    'Where they were, continue naturally what is behind them: the stone blocks and mortar lines of the '
    'wall, the two horizontal wooden crossbars of the rack with their metal pegs, and the dark space '
    'under the rack. The rack stays EMPTY. '
    'Paint in EXACTLY the same illustration style: same dark outline thickness, same cel shading and '
    'warm palette. Keep EVERYTHING else pixel-identical: do not move, recolor, redraw, crop, zoom or '
    'reframe the torch bracket, the rack posts, the crates, the barrel or the big wooden post on the '
    'right. No new objects, no text.'
)


def main():
    out = Path(sys.argv[1])
    manifest = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))
    model = manifest['draftModel']
    plate = Image.open(ART).convert('RGB').crop(PLATE)
    plate = plate.resize((plate.width * SCALE, plate.height * SCALE), Image.LANCZOS)
    print(f'gerando 1 imagem com {model}...')
    png = C.call_gemini_edit(C.load_env_key(), model, PROMPT, [plate], PLATE_ASPECT)
    image = Image.open(io.BytesIO(png)).convert('RGB')
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print('ok', out, image.size)


if __name__ == '__main__':
    main()
