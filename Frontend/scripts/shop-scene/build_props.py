"""Recortes dos objetos animados da Taverna da Guilda (/shop), a partir da própria arte (sem IA).

Uso (na pasta Frontend):  python scripts/shop-scene/build_props.py [--preview PASTA]

Entrada:  public/imagens/Shop-expandido.webp            (3840 px de largura; gerada por build_shop.py)
Saídas:   public/imagens/shop/*.webp                    recortes com transparência e "placas" de parede
          features/shop/data/shop-sprites.json          caixas, pivôs e geometria, em px da arte de 3840

Uma placa é o pedaço da parede atrás de um objeto que se mexe, refeito linha a linha com a parede vizinha
(`fill_rows`): quando o objeto balança, o que aparece atrás dele é parede, não o objeto pintado de novo.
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

ART = ROOT / 'public' / 'imagens' / 'Shop-expandido.webp'
OUT = ROOT / 'public' / 'imagens' / 'shop'
DATA = ROOT / 'features' / 'shop' / 'data' / 'shop-sprites.json'


def disk(size):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))


def plate(art, name, box, shape, pad, grow=11, keep_top=None):
    """Parede atrás de `shape` (máscara na caixa `box`), com folga de `pad` px dos lados para a cor das margens."""
    x0, y0, w, h = box
    wall_box = (x0 - pad, y0, w + 2 * pad, h)
    wall = cut(art, wall_box)
    hole = np.zeros(wall.shape[:2], np.uint8)
    hole[:, pad:pad + w] = shape
    hole = cv2.dilate((hole > 10).astype(np.uint8) * 255, disk(grow))
    if keep_top is not None:
        hole[: max(0, keep_top - y0)] = 0
    save(name, fill_rows(wall, hole), cv2.GaussianBlur(hole, (0, 0), 1.4), OUT)
    return entry(wall_box)


# ---------- Lâmpadas penduradas: corrente e lanterna balançam presas ao gancho ----------
LAMPS = {
    'left': {
        'polygon': [(728, 78), (772, 78), (770, 292), (824, 340), (824, 572), (666, 572), (666, 340), (730, 292)],
        'pivot': (750, 88),
        'glass': (748, 468),
    },
    'right': {
        'polygon': [(2838, 78), (2882, 78), (2880, 292), (2936, 340), (2936, 572), (2778, 572), (2778, 340),
                    (2840, 292)],
        'pivot': (2860, 88),
        'glass': (2860, 472),
    },
}


def build_lamp(art, data, side, spec):
    box = bbox(spec['polygon'], 6)
    x0, y0, w, h = box
    shape = cv2.dilate(poly_mask(spec['polygon'], box), np.ones((3, 3), np.uint8))
    save(f'lamp-{side}', cut(art, box), shape, OUT)
    plate_box = plate(art, f'lamp-{side}-plate', box, shape, 40, grow=25, keep_top=spec['pivot'][1] + 6)
    px, py = spec['pivot']
    gx, gy = spec['glass']
    data.setdefault('lamps', {})[side] = {
        **entry(box), 'pivot': [px - x0, py - y0], 'glass': [gx, gy], 'plate': plate_box}


# ---------- Estandartes: o pano em faixas que ondulam; a parte presa à vara fica parada ----------
BANNERS = {
    'swords-left': [(503, 322), (624, 322), (628, 612), (566, 690), (502, 612)],
    'lion-left': [(1040, 478), (1180, 478), (1180, 692), (1110, 750), (1040, 692)],
    'swords-right': [(2598, 484), (2728, 484), (2728, 682), (2664, 750), (2598, 682)],
    'sword': [(3096, 484), (3192, 476), (3192, 780), (3146, 842), (3096, 782)],
    'lion-right': [(3272, 300), (3474, 300), (3477, 716), (3378, 790), (3271, 716)],
}
BANNER_HOLD = 34  # px abaixo do topo do pano que ficam presos à vara


def build_banner(art, data, name, polygon):
    box = bbox(polygon, 10)
    x0, y0, w, h = box
    cloth = cv2.dilate(poly_mask(polygon, box), np.ones((3, 3), np.uint8))
    save(f'banner-{name}', cut(art, box), cloth, OUT)
    top = min(p[1] for p in polygon) + BANNER_HOLD
    plate_box = plate(art, f'banner-{name}-plate', box, cloth, 40, keep_top=top - 2)
    data.setdefault('banners', {})[name] = {**entry(box), 'top': top, 'plate': plate_box}


# ---------- Baús: o pintado (para o chacoalho), a parede atrás e a paleta para o modelo 3D ----------
# `front` = canto de baixo à esquerda da frente, `frontW` = largura da frente, `side` = largura do lado à vista
# (negativa: o lado à vista é o esquerdo), `rise` = quanto o fundo sobe (a pintura é em perspectiva cavaleira: as
# bordas de baixo são quase horizontais), `bodyH` = altura do corpo até a junta e `lidH` = da junta ao alto da tampa.
# `exposure` = luz a mais no modelo 3D (os baús perto da tocha e das velas são mais claros na pintura).
# Medidas na arte de 3840 atual (a ampliada).
CHESTS = {
    'iron': {
        'polygon': [(855, 1240), (856, 1198), (878, 1179), (1032, 1175), (1062, 1180), (1081, 1200), (1081, 1323),
                    (855, 1323)],
        'front': (855, 1328), 'frontW': 185, 'side': 44, 'rise': 3, 'bodyH': 90, 'lidH': 64,
        # madeira (escura, média, clara), ferro (escuro, médio, claro) e contorno: amostrados da pintura
        'palette': ['#54272a', '#6f332d', '#884131', '#663e46', '#795056', '#93676b', '#320f15'],
    },
    'gold': {
        'polygon': [(1099, 1250), (1100, 1205), (1120, 1187), (1255, 1185), (1286, 1191), (1301, 1214), (1301, 1326),
                    (1099, 1326)],
        'front': (1102, 1326), 'frontW': 155, 'side': 41, 'rise': 3, 'bodyH': 77, 'lidH': 64,
        'palette': ['#5d241a', '#763425', '#883f2a', '#9f4b2a', '#b35f30', '#cf7637', '#401008'],
    },
    'shelf': {
        'polygon': [(2699, 760), (2712, 740), (2735, 731), (2890, 732), (2909, 745), (2911, 851), (2699, 851)],
        'front': (2771, 855), 'frontW': 135, 'side': -40, 'rise': 2, 'bodyH': 70, 'lidH': 57, 'exposure': 0.35,
        'palette': ['#662617', '#7d3928', '#93462c', '#975844', '#b35f36', '#d07743', '#471108'],
    },
    'mantel': {
        'polygon': [(3177, 962), (3181, 912), (3208, 887), (3330, 883), (3382, 881), (3421, 904), (3441, 940),
                    (3441, 1066), (3177, 1066)],
        'front': (3180, 1072), 'frontW': 138, 'side': 112, 'rise': 2, 'bodyH': 104, 'lidH': 80, 'exposure': 0.2,
        'palette': ['#5f251c', '#7c3827', '#ba592b', '#904b38', '#ac674d', '#d28458', '#3e0d0a'],
    },
}


def build_chest(art, data, name, spec):
    box = bbox(spec['polygon'], 6)
    x0, y0, w, h = box
    shape = cv2.dilate(poly_mask(spec['polygon'], box), np.ones((3, 3), np.uint8))
    save(f'chest-{name}', cut(art, box), shape, OUT)
    plate_box = plate(art, f'chest-{name}-plate', box, shape, 36, grow=9)
    fx, fy = spec['front']
    data.setdefault('chests', {})[name] = {
        **entry(box),
        'front': [fx, fy], 'frontW': spec['frontW'], 'side': spec['side'], 'rise': spec['rise'],
        'bodyH': spec['bodyH'], 'lidH': spec['lidH'], 'exposure': spec.get('exposure', 0),
        'palette': spec['palette'], 'plate': plate_box,
    }


# ---------- Balança: o braço gira no pino; os pratos (com as correntes) descem e sobem sem girar ----------
SCALE_BOX = (452, 1205, 470, 255)
SCALE_PIVOT = (687, 1246)
BEAM = [(528, 1236), (676, 1232), (676, 1226), (698, 1226), (698, 1232), (850, 1236), (852, 1262), (526, 1262)]
PANS = {
    'left': {'hang': (545, 1260), 'rim': [(487, 1422), (547, 1422), (605, 1422)],
             'bowl': [(478, 1413), (621, 1413), (612, 1438), (585, 1451), (512, 1451), (486, 1438)]},
    'right': {'hang': (832, 1262), 'rim': [(772, 1422), (832, 1420), (892, 1422)],
              'bowl': [(762, 1413), (899, 1413), (891, 1436), (864, 1449), (795, 1449), (770, 1436)]},
}
CHAIN_W = 7


def pan_mask(spec, box):
    """Bacia inteira e as três correntes como traços finos (o que fica entre elas é a prateleira, que não se mexe)."""
    x0, y0, w, h = box
    mask = poly_mask(spec['bowl'], box)
    hx, hy = spec['hang']
    for rx, ry in spec['rim']:
        cv2.line(mask, (hx - x0, hy - y0), (rx - x0, ry - y0), 255, CHAIN_W, cv2.LINE_AA)
    cv2.circle(mask, (hx - x0, hy - y0), 6, 255, -1, cv2.LINE_AA)
    return mask


def brass_mask(pixels):
    """Latão (laranja-dourado saturado) e o traço escuro colado nele."""
    hsv = cv2.cvtColor(pixels, cv2.COLOR_BGR2HSV)
    hue, sat, val = [hsv[..., i].astype(int) for i in range(3)]
    lit = (sat > 120) & (val > 110)
    core = (hue >= 8) & (hue <= 30) & lit
    # a sombra de baixo do latão puxa para o vermelho (matiz 0 a 7); só entra se estiver colada no latão (a parede
    # avermelhada atrás fica separada dele pelo traço escuro)
    warm = ((hue <= 30) | (hue >= 172)) & lit
    count, labels = cv2.connectedComponents(warm.astype(np.uint8))
    keep = np.zeros(count, bool)
    keep[np.unique(labels[core])] = True
    keep[0] = False
    brass = keep[labels].astype(np.uint8) * 255
    brass = cv2.morphologyEx(brass, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    ring = cv2.dilate(brass, disk(5)) & ~brass
    dark = ((val < 90) & (ring > 0)).astype(np.uint8) * 255
    return cv2.bitwise_or(brass, dark)


def build_scale(art, data):
    x0, y0, w, h = SCALE_BOX
    pixels = cut(art, SCALE_BOX)
    union = np.zeros((h, w), np.uint8)
    # o braço é fino: só o latão (e o traço escuro colado nele) dentro do polígono; o que há atrás dele
    # (garrafas, prateleira) não pode girar junto
    masks = {'beam': cv2.bitwise_and(poly_mask(BEAM, SCALE_BOX), brass_mask(pixels))}
    for side, spec in PANS.items():
        masks[f'pan-{side}'] = pan_mask(spec, SCALE_BOX)
    for name, mask in masks.items():
        save(f'scale-{name}', pixels, cv2.GaussianBlur(mask, (0, 0), 0.6), OUT)
        union = cv2.bitwise_or(union, (mask > 20).astype(np.uint8) * 255)
    # a placa: a parede e a prateleira atrás do braço e dos pratos (o poste e a base ficam como estão)
    post = poly_mask([(674, 1262), (701, 1262), (701, 1460), (674, 1460)], SCALE_BOX)
    hole = cv2.bitwise_and(union, cv2.bitwise_not(post))
    plate_box = plate(art, 'scale-plate', SCALE_BOX, hole, 30, grow=9)
    data['scale'] = {
        **entry(SCALE_BOX), 'pivot': [SCALE_PIVOT[0] - x0, SCALE_PIVOT[1] - y0],
        'hang': {k: [v['hang'][0] - x0, v['hang'][1] - y0] for k, v in PANS.items()}, 'plate': plate_box}


# ---------- Lareira: a grelha da frente, que fica na frente do fogo animado ----------
# As hastes da grelha (do topo do pegador ao pé, em px da arte) e a barra inclinada em que elas se apoiam. A grelha é
# laranja acesa como as bordas do fogo, então o recorte é desenhado à mão (cor não separa uma da outra).
GRATE_POSTS = [
    ((3302, 1682), (3304, 1748)),
    ((3352, 1706), (3354, 1770)),
    ((3409, 1720), (3410, 1792)),
    ((3471, 1741), (3471, 1812)),
    ((3530, 1762), (3531, 1838)),
]
GRATE_POST_W = 22
GRATE_KNOB_R = 13
# barra da frente (borda de cima e de baixo, da esquerda à direita) e a perna da esquerda até o pé
# (o chão da frente, abaixo da barra, vai junto: o fogo nunca passa na frente dele)
GRATE_RAIL = [(3285, 1745), (3548, 1833), (3554, 1860), (3262, 1860), (3262, 1806), (3279, 1752)]
GRATE_BOX = (3262, 1668, 292, 192)


def build_hearth(art, data):
    x0, y0, w, h = GRATE_BOX
    big = np.zeros((h * 4, w * 4), np.uint8)
    p = lambda pt: (int((pt[0] - x0) * 4), int((pt[1] - y0) * 4))  # noqa: E731
    for top, bottom in GRATE_POSTS:
        cv2.line(big, p(top), p(bottom), 255, GRATE_POST_W * 4, cv2.LINE_AA)
        cv2.circle(big, p(top), GRATE_KNOB_R * 4, 255, -1, cv2.LINE_AA)
    cv2.fillPoly(big, [np.array([p(pt) for pt in GRATE_RAIL], np.int32)], 255, cv2.LINE_AA)
    mask = cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA)
    mask = cv2.GaussianBlur(mask, (0, 0), 0.6)
    save('hearth-grate', cut(art, GRATE_BOX), mask, OUT)
    data['hearthGrate'] = entry(GRATE_BOX)


def preview(art, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    data = json.loads(DATA.read_text(encoding='utf-8'))

    def over(base, name, e):
        sp = cv2.imread(str(OUT / f'{name}.webp'), cv2.IMREAD_UNCHANGED)
        out = base.copy()
        region = out[e['y']:e['y'] + e['h'], e['x']:e['x'] + e['w']]
        a = sp[..., 3:].astype(np.float32) / 255
        region[:] = (region * (1 - a) + sp[..., :3] * a).astype(np.uint8)
        return out

    def tile(items, name):
        h = max(i.shape[0] for i in items)
        items = [np.pad(i, ((0, h - i.shape[0]), (0, 10), (0, 0)), constant_values=255) for i in items]
        cv2.imwrite(str(folder / name), np.concatenate(items, axis=1))

    def region(img, e, pad=20, k=1.5):
        y0, x0 = max(0, e['y'] - pad), max(0, e['x'] - pad)
        return cv2.resize(img[y0:e['y'] + e['h'] + pad, x0:e['x'] + e['w'] + pad], None, fx=k, fy=k)

    groups = [('lamps', 'lamp'), ('banners', 'banner'), ('chests', 'chest')]
    for key, prefix in groups:
        shots = []
        for name, e in data[key].items():
            only_plate = over(art, f'{prefix}-{name}-plate', e['plate'])
            shots += [region(art, e['plate']), region(only_plate, e['plate'])]
        tile(shots, f'{key}.png')

    sc = data['scale']
    no_scale = over(art, 'scale-plate', sc['plate'])
    rebuilt = no_scale
    for part in ('beam', 'pan-left', 'pan-right'):
        rebuilt = over(rebuilt, f'scale-{part}', sc)
    tile([region(art, sc['plate']), region(no_scale, sc['plate']), region(rebuilt, sc['plate'])], 'scale.png')
    # a grelha sobre um fundo liso: mostra se o recorte pegou só o ferro
    flat = art.copy()
    g = data['hearthGrate']
    flat[g['y']:g['y'] + g['h'], g['x']:g['x'] + g['w']] = (40, 200, 40)
    tile([region(art, g, k=3), region(over(flat, 'hearth-grate', g), g, k=3)], 'hearth.png')


def main():
    art = cv2.imread(str(ART))
    data = {}
    for side, spec in LAMPS.items():
        build_lamp(art, data, side, spec)
    for name, polygon in BANNERS.items():
        build_banner(art, data, name, polygon)
    for name, spec in CHESTS.items():
        build_chest(art, data, name, spec)
    build_scale(art, data)
    build_hearth(art, data)
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')
    if '--preview' in sys.argv:
        preview(art, sys.argv[sys.argv.index('--preview') + 1])
    print('ok', OUT)


if __name__ == '__main__':
    main()
