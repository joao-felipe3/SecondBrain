"""Desenha o baú aberto dentro do recorte real da sala (Gemini, gasta créditos: 1 imagem por chamada).

Uso (na pasta Frontend):  python scripts/library-props/generate_chest.py SAIDA.png [--model NOME]

A imagem escolhida é guardada em scripts/library-props/art/chest-open.png; o build_props.py recorta
dela só o baú, então não é preciso gerar de novo para refazer os recortes.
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

ART = HERE.parents[1] / 'public' / 'imagens' / 'Projects-expandido.webp'
# recorte da arte (4:3) com folga acima do baú para a tampa levantada
PLATE = (420, 928, 804, 1216)
PLATE_ASPECT = '4:3'
SCALE = 4

PROMPT = (
    'This image is a crop of a hand-drawn 2D illustration of a medieval fantasy library. '
    'Edit it: OPEN the treasure chest. Its curved lid has swung up and back on the rear hinges and stands '
    'open behind the box, showing the inner side of the lid (dark wooden planks with the same iron bands and '
    'rivets). Inside the box there is a heap of gold coins with two or three small gems, and a soft warm '
    'golden light rises from the treasure. The iron lock hasp stays attached to the lid. '
    'The lower box of the chest must keep exactly the same position, size, perspective and drawing. '
    'Paint in EXACTLY the same illustration style as the rest of the image: same dark outline thickness at '
    'this scale, same cel shading, same warm palette. '
    'Keep EVERYTHING else pixel-identical: do not move, recolor, redraw, crop, zoom or reframe the globe, '
    'the book, the wall, the floor or the rug. No text, no new objects outside the chest.'
)


def main():
    out = Path(sys.argv[1])
    manifest = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))
    model = sys.argv[sys.argv.index('--model') + 1] if '--model' in sys.argv else manifest['draftModel']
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
