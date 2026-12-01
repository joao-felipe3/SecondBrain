"""Desenha uma tocha do mural apagada dentro do recorte real da parede (Gemini: 1 imagem por chamada).

Uso (na pasta Frontend):  python scripts/mural-props/generate_torch.py left|right SAIDA.png

A imagem escolhida é guardada em scripts/mural-props/art/torch-<lado>.webp; o build_mural.py recorta
dela só o lugar da chama, então não é preciso gerar de novo para refazer os recortes.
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
# recortes 3:4 em volta de cada tocha
PLATES = {'left': (260, 860, 764, 1532), 'right': (3350, 960, 3854, 1632)}
PLATE_ASPECT = '3:4'
SCALE = 2

PROMPT = (
    'This image is a crop of a hand-drawn 2D illustration of a medieval fantasy guild hall. '
    'Edit it: the LARGE wall torch has been PUT OUT. Remove completely its flame, the sparks above it '
    'and the bright halo painted around it. The metal cup at the top of that torch stays exactly the '
    'same, now open and empty, showing a charred black wick inside with a few tiny dim embers. Repaint '
    'the stone wall that was behind the flame, continuing the same stone blocks, mortar lines and any '
    'arch outline naturally. No smoke. '
    'Paint in EXACTLY the same illustration style: same dark outline thickness, same cel shading and '
    'warm palette. Keep EVERYTHING else pixel-identical: do not move, recolor, redraw, crop, zoom or '
    'reframe any other part, including any smaller torch, shield, wooden post or arch. No text.'
)


def main():
    side, out = sys.argv[1], Path(sys.argv[2])
    manifest = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))
    model = manifest['draftModel']
    plate = Image.open(ART).convert('RGB').crop(PLATES[side])
    plate = plate.resize((plate.width * SCALE, plate.height * SCALE), Image.LANCZOS)
    print(f'gerando 1 imagem com {model}...')
    png = C.call_gemini_edit(C.load_env_key(), model, PROMPT, [plate], PLATE_ASPECT)
    image = Image.open(io.BytesIO(png)).convert('RGB')
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print('ok', out, image.size)


if __name__ == '__main__':
    main()
