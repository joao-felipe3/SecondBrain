"""Recortes dos estandartes animados do Gabinete do Dia (/day), a partir da própria arte (sem IA).

Uso (na pasta Frontend):  python scripts/day-scene/build_props.py [--preview PASTA]

Entrada:  public/imagens/Day-expandido.webp    (3840 px de largura; gerada por build_day.py)
Saídas:   public/imagens/day/banner-*.webp      pano com transparência e a parede refeita atrás dele
          features/day/data/day-sprites.json    caixas e geometria, em px da arte
Refaça este script sempre que a arte do dia for trocada (as medidas abaixo são da arte atual).
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'scripts' / 'library-props'))
sys.path.insert(1, str(ROOT / 'scripts' / 'mural-props'))
from build_props import bbox, cut, entry, poly_mask, save  # noqa: E402
from build_mural import fill_rows  # noqa: E402

ART = ROOT / 'public' / 'imagens' / 'Day-expandido.webp'
OUT = ROOT / 'public' / 'imagens' / 'day'
DATA = ROOT / 'features' / 'day' / 'data' / 'day-sprites.json'

# O pano de cada estandarte (em px da arte de 3840), medido pela orla dourada: lados retos e ponta em V.
# `top`: acima desta linha o pano está preso à vara e não se mexe. O vermelho está de lado na parede, então o
# alto dele é inclinado e os ombros ficam em alturas diferentes.
BANNERS = {
    'blue': {
        'polygon': [(924, 641), (1128, 641), (1128, 932), (1028, 1010), (924, 932)],
        'top': 700,
    },
    'red': {
        'polygon': [(3584, 296), (3756, 214), (3762, 486), (3752, 566), (3672, 684), (3580, 552)],
        'top': 340,
    },
}


def build_banner(art, data, name, spec):
    polygon, top = spec['polygon'], spec['top']
    box = bbox(polygon, 10)
    x0, y0, w, h = box
    cloth = cv2.dilate(poly_mask(polygon, box), np.ones((3, 3), np.uint8))
    save(f'banner-{name}', cut(art, box), cloth, OUT)

    # a parede atrás: o pano e uma folga em volta, preenchidos linha a linha com a parede vizinha; a caixa do
    # fundo é mais larga que a do pano, para haver parede dos dois lados de cada linha
    pad = 44
    wall_box = (x0 - pad, y0, w + 2 * pad, h)
    wall = cut(art, wall_box)
    hole = np.zeros(wall.shape[:2], np.uint8)
    hole[:, pad:pad + w] = cloth
    hole = cv2.dilate((hole > 10).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    # o alto, preso à vara, fica como na pintura
    hole[: top - 2 - y0] = 0
    save(f'banner-{name}-plate', fill_rows(wall, hole), cv2.GaussianBlur(hole, (0, 0), 1.5), OUT)
    data.setdefault('banners', {})[name] = {
        **entry(box),
        'top': top,
        'polygon': [list(p) for p in polygon],
        'plate': entry(wall_box),
    }


def preview(art, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    data = json.loads(DATA.read_text(encoding='utf-8'))
    tiles = []
    for name, e in data['banners'].items():
        plate = cv2.imread(str(OUT / f'banner-{name}-plate.webp'), cv2.IMREAD_UNCHANGED)
        base = art.copy()
        p = e['plate']
        a = plate[..., 3:4].astype(np.float32) / 255
        region = base[p['y']:p['y'] + p['h'], p['x']:p['x'] + p['w']].astype(np.float32)
        base[p['y']:p['y'] + p['h'], p['x']:p['x'] + p['w']] = (region * (1 - a) + plate[..., :3] * a).astype(np.uint8)
        tiles.append(base[e['y'] - 40:e['y'] + e['h'] + 40, p['x'] - 20:p['x'] + p['w'] + 20])
    height = max(t.shape[0] for t in tiles)
    padded = [cv2.copyMakeBorder(t, 0, height - t.shape[0], 0, 10, cv2.BORDER_CONSTANT) for t in tiles]
    cv2.imwrite(str(folder / 'banners-sem-pano.png'), np.concatenate(padded, axis=1))


def main():
    art = cv2.imread(str(ART))
    data = {}
    for name, spec in BANNERS.items():
        build_banner(art, data, name, spec)
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')
    if '--preview' in sys.argv:
        preview(art, sys.argv[sys.argv.index('--preview') + 1])
    print('ok', OUT)


if __name__ == '__main__':
    main()
