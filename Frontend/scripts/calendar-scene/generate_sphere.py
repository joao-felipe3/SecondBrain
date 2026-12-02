"""Gera quadros do astrolábio com os anéis girados, dentro do recorte real da sala (Gemini).

Uso (na pasta Frontend):  python scripts/calendar-scene/generate_sphere.py ANGULO SAIDA.png [--from REF.png]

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
PLATE = (190, 1210, 750, 1770)  # quadrado de 560 px em volta da esfera e do suporte
SCALE = 3

PROMPT = (
    'This image is a crop of a hand-drawn 2D illustration of a medieval fantasy guild room. It shows a brass '
    'armillary sphere (astrolabe) with several crossing rings on a brass stand, in front of a stone wall. '
    'Edit it: ROTATE the whole set of rings and the small central globe by about {angle} degrees around the '
    'vertical axis, as if the sphere had turned. The rings must change position and perspective accordingly: '
    'the tilted equatorial ring swings so that a different side of it comes toward the viewer, and the '
    'crossing meridian rings land in new places. The ring set keeps exactly the same size, the same brass '
    'colour, thickness and number of rings, and the same outline style. '
    'The vertical rod, the finial on top, the base, the wooden pedestal, the scrolls, the shelf brackets and '
    'the stone wall stay EXACTLY the same, pixel for pixel. Same illustration style, outline thickness, cel '
    'shading and warm palette. No text, no new objects.'
)


def main():
    angle, out = sys.argv[1], Path(sys.argv[2])
    ref = Path(sys.argv[sys.argv.index('--from') + 1]) if '--from' in sys.argv else None
    manifest = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))
    model = manifest['draftModel']
    base = Image.open(ref).convert('RGB') if ref else Image.open(ART).convert('RGB').crop(PLATE)
    if not ref:
        base = base.resize((base.width * SCALE, base.height * SCALE), Image.LANCZOS)
    print(f'gerando 1 imagem ({angle} graus) com {model}...')
    png = C.call_gemini_edit(C.load_env_key(), model, PROMPT.format(angle=angle), [base], '1:1')
    image = Image.open(io.BytesIO(png)).convert('RGB')
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print('ok', out, image.size)


if __name__ == '__main__':
    main()
