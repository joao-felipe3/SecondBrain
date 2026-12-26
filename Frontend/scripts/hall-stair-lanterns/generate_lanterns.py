"""Pinta os lampiões DENTRO da escada em caracol do Saguão (Gemini), com o traço, o ângulo e a sombra da sala.

Uso (na pasta Frontend; cada chamada gasta 1 imagem):
  python scripts/hall-stair-lanterns/generate_lanterns.py off CENA.png MONTAGEM.png SAIDA.png    apagados
  python scripts/hall-stair-lanterns/generate_lanterns.py more CENA.png MARCA.png SAIDA.png      mais um, na marca
  python scripts/hall-stair-lanterns/generate_lanterns.py lit APAGADOS.png SAIDA.png             os mesmos, acesos

CENA é a escada como o app a mostra (o pedaço da arte está em build_lanterns.py, PLATE). MONTAGEM é a CENA com lampiões
colados por cima, só para dizer o lugar e o tamanho; sem ela, o Gemini os pinta grandes demais. MARCA é a CENA com um
traço magenta onde entra o que falta. Os escolhidos vão para art-source/scenes/ como Caracol-apagado-expandido.png e
Caracol-aceso-expandido.png, e build_lanterns.py os separa em camadas.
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

OFF = (
    'You get two images. IMAGE 1 is a crop of a hand-drawn 2D illustration: the hall of a medieval fantasy guild, '
    'with a wooden spiral staircase around a thick round wooden column. IMAGE 2 is a quick paper collage over the same '
    'crop: four small iron lanterns were cut out and dropped on it, only to plan where they go and how big they are. '
    'TASK: edit IMAGE 1. Draw and paint these four lanterns into it by hand, as if the original artist had drawn them '
    'together with the stairs, years ago. '
    'PLACE AND SIZE: the same four places and the same SMALL size as in IMAGE 2. From the tip of the roof to the base, '
    'a lantern is only as tall as two of the iron rings of the door. Do not make them any bigger than in the collage. '
    'DO NOT COPY THE FLAWS OF THE COLLAGE: there the lanterns look like stickers. Their edges are rough, their ink '
    'lines are too thin, their straps do not hold the rail and they cast no shadow. Redraw everything cleanly. '
    'FASTENING: three lanterns hang from the wooden handrail. A narrow forged iron strap hugs the rail, following its '
    'slope and its roundness, comes down on the side turned to us and ends in a hook. The ring of the lantern hangs '
    'from that hook, and the lantern hangs straight down by its own weight, in front of the balusters. The top lantern '
    'hangs from the end of a forged bracket with a small curl, bolted to the side of the column. '
    'DESIGN: made by the same blacksmith: four-sided body, small pointed roof with a ring on top, iron corner bars, '
    'glass panes, flat base. Each one is its own drawing, turned at a different angle, with its own dents and its own '
    'candle stub. We look slightly up at the top one and slightly down at the two lowest ones. '
    'LINE AND PAINT: the same ink outline as the balusters next to them, with the same thickness and the same dark '
    'purple-brown, slightly uneven. The same soft cel shading and muted colors. The iron is the same dark, warm, worn '
    'iron as the hinges and the ring of the door. '
    'LIGHT AND SHADOW: the torches of the room are on the left. A thin warm highlight on the left edges of the iron; '
    'the right sides sink into the same purple-brown shade as the right side of the column. EVERY lantern, strap and '
    'bracket casts a clearly visible soft purple-brown shadow, to the right and a little down, over whatever is behind '
    'it: balusters, steps, column, stones. A small dark contact shadow sits where a strap touches the rail and where '
    'the bracket touches the column. '
    'THE LANTERNS ARE OUT: no flame, no glow, no light. The glass is dusty and dim, a little see-through, with a short '
    'unlit candle stub behind it. '
    'KEEP everything else of IMAGE 1 identical: the stairs, handrail, column, wall, door, chair, shield and tapestry, '
    'with the same framing, zoom, line work and colors. '
    'DO NOT add any other object, person or text. No white edges, no halo, no outline glow around the lanterns.'
)

ONE_MORE = (
    'You get two images. IMAGE 1 is a crop of a hand-drawn 2D illustration: the hall of a medieval fantasy guild, '
    'with a wooden spiral staircase around a thick round wooden column and three small iron lanterns, all out. IMAGE 2 '
    'is the same crop with one flat magenta mark. '
    'TASK: edit IMAGE 1. Add ONE more lantern exactly where the magenta mark is, inside the loop of the handrail, as '
    'if the original artist had drawn it together with the others. The mark shows its place and its size, and the thin '
    'line shows where it is fastened. Nothing magenta may appear in the result. '
    'FASTENING: it hangs from the far part of the handrail, the part that climbs from the left bend up to the column. '
    'A narrow forged iron strap hugs that rail and ends in a hook, the ring of the lantern hangs from the hook, and '
    'the lantern hangs straight down inside the loop, in front of the thin balusters there. '
    'DESIGN: the same blacksmith made it: same iron, same roof, same glass as the other three, but it is a little '
    'smaller because it is farther away, and it is its own drawing: turned at another angle, with its own dents and '
    'its own candle stub. It hangs near eye level. '
    'LINE, PAINT, LIGHT AND SHADOW exactly like the other three: same ink outline, same soft cel shading, a thin warm '
    'highlight on the left edges, the right side in purple-brown shade, and a clearly visible soft purple-brown shadow '
    'to the right and a little down, over the balusters, the stones and the column behind it. '
    'IT IS OUT: no flame, no glow, dusty dim glass, a short unlit candle stub. '
    'KEEP everything else of IMAGE 1 identical, including the other three lanterns: same framing, zoom, line work and '
    'colors. DO NOT add any other object, person or text. No white edges, no halo.'
)

LIT = (
    'This is a crop of a hand-drawn 2D illustration: the hall of a medieval fantasy guild, with a wooden spiral '
    'staircase and four iron lanterns hanging on it, all of them out. '
    'TASK: edit it so that the FOUR LANTERNS ARE NOW LIT. Change only the light. '
    'INSIDE EACH LANTERN: a candle flame burns on the stub, with a pale yellow, almost white core and an orange edge. '
    'The glass glows warm amber-orange, brightest around the flame and deeper orange toward the corners. The iron bars '
    'in front of the glass stay dark, with a thin warm rim where the light touches them, and the underside of the roof '
    'catches the glow. '
    'AROUND EACH LANTERN: warm candle light falls on what is closest to it: the handrail and its strap, the balusters '
    'and the steps, the side of the column, the stones right behind. The faces turned to the flame become clearly '
    'brighter, honey-gold on the wood; the faces turned away stay in shadow. The balusters and the iron bars cast soft '
    'shadows away from the flames, and the old shadows of the lanterns on the column and on the stairs melt into the '
    'new light. The light is strong next to the lantern and fades within about two lantern heights. The stone keeps '
    'its own purple-gray color, only warmer and lighter close to a flame. It is painted with the same soft cel shading '
    'as torch light in this hall. '
    'KEEP the lanterns exactly where they are, with the same size, angle, shape and line work, and keep every other '
    'line of the drawing identical, with the same framing and zoom. Everything far from the lanterns, like the door, '
    'the chair, the shield and the tapestry, keeps exactly the same color and brightness as now. '
    'DO NOT add an orange filter over the picture, fog, big round halos, light rays, sparks or lens flare. Do not add '
    'any object or text.'
)


def main():
    step, *paths = sys.argv[1:]
    *inputs, out = [Path(p) for p in paths]
    model = json.loads((HERE.parent / 'hall-life' / 'vignettes.json').read_text(encoding='utf-8'))['model']
    images = [Image.open(p).convert('RGB') for p in inputs]
    print(f'gerando 1 imagem com {model} (2:3, 2K)...', flush=True)
    prompt = {'off': OFF, 'more': ONE_MORE, 'lit': LIT}[step]
    png = C.call_gemini_edit(C.load_env_key(), model, prompt, images, '2:3', '2K')
    image = Image.open(io.BytesIO(png)).convert('RGB')
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print('ok', out, image.size)


if __name__ == '__main__':
    main()
