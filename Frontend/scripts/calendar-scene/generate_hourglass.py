"""Gera quadros da ampulheta com a areia em outro estado, dentro do recorte real da sala (Gemini).

Uso (na pasta Frontend):  python scripts/calendar-scene/generate_hourglass.py top|half|bottom SAIDA.png

Cada chamada gasta 1 imagem do modelo barato. Os quadros escolhidos ficam em scripts/calendar-scene/art/.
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

ART = HERE.parents[1] / 'public' / 'imagens' / 'Calendar-expandido.webp'
PLATE = (365, 995, 575, 1205)  # quadrado de 210 px em volta da ampulheta
SCALE = 8

STATES = {
    'top': 'ALL of the sand is in the UPPER glass bulb: the upper bulb is nearly full of sand with a flat '
    'surface, the lower bulb is empty (clean glass), and a thin continuous thread of sand falls through the '
    'narrow neck.',
    'half': 'The sand is split about half and half: the upper bulb holds about half of the sand with a flat '
    'surface and a funnel shape, a thin thread of sand falls through the neck, and a small cone-shaped pile '
    'of sand sits at the bottom of the lower bulb.',
    'bottom': 'ALL of the sand is in the LOWER glass bulb as a wide mound, the upper bulb is empty (clean '
    'glass), and there is no falling thread.',
}

PROMPT = (
    'This image is a crop of a hand-drawn 2D illustration of a medieval fantasy guild room. It shows a brass '
    'and wood hourglass on a wooden shelf in front of a stone wall. '
    'Edit it: change ONLY the sand inside the glass. {state} '
    'The sand keeps exactly the same colour, shading and outline style as the original sand. The glass shape, '
    'the brass plates, the wooden columns, the shelf and the stone wall stay EXACTLY the same, pixel for pixel. '
    'Same illustration style, outline thickness, cel shading and warm palette. No text, no new objects.'
)


def main():
    state, out = sys.argv[1], Path(sys.argv[2])
    manifest = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))
    model = manifest['draftModel']
    base = Image.open(ART).convert('RGB').crop(PLATE)
    base = base.resize((base.width * SCALE, base.height * SCALE), Image.LANCZOS)
    print(f'gerando 1 imagem ({state}) com {model}...')
    png = C.call_gemini_edit(C.load_env_key(), model, PROMPT.format(state=STATES[state]), [base], '1:1')
    image = Image.open(io.BytesIO(png)).convert('RGB')
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print('ok', out, image.size)


if __name__ == '__main__':
    main()
