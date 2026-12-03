"""Recortes dos objetos animados da Sala de Campanhas (/calendar), a partir da própria arte (sem IA).

Uso (na pasta Frontend):  python scripts/calendar-scene/build_props.py [--preview PASTA]

Entrada:  public/imagens/Calendar-expandido.webp   (3840 px de largura; gerada por build_calendar.py)
Saídas:   public/imagens/calendar/*.webp           recortes com transparência
          features/calendar/data/calendar-sprites.json      caixas e geometria, em px da arte de 3840
"""

import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'scripts' / 'library-props'))
sys.path.insert(1, str(ROOT / 'scripts' / 'mural-props'))
from build_props import SS, bbox, cut, entry, poly_mask, save  # noqa: E402
from build_mural import fill_rows  # noqa: E402

ART = ROOT / 'public' / 'imagens' / 'Calendar-expandido.webp'
OUT = ROOT / 'public' / 'imagens' / 'calendar'
DATA = ROOT / 'features' / 'calendar' / 'data' / 'calendar-sprites.json'


def ellipse_points(cx, cy, rx, ry, steps=40):
    return [(cx + rx * math.cos(2 * math.pi * i / steps), cy + ry * math.sin(2 * math.pi * i / steps))
            for i in range(steps)]


# ---------- Janela: máscara do céu (o que não é chumbo), para o céu vivo ficar atrás do chumbo ----------
GLASS = [(317, 932), (317, 650), (321, 596), (338, 524), (370, 470), (418, 430), (457, 414),
         (497, 430), (545, 470), (577, 524), (594, 596), (598, 650), (598, 932)]


def build_window(art, data):
    box = bbox(GLASS, 2)
    x0, y0, w, h = box
    pixels = cut(art, box)
    hsv = cv2.cvtColor(pixels, cv2.COLOR_BGR2HSV)
    hue, sat = hsv[..., 0].astype(int), hsv[..., 1].astype(int)
    blue, red = pixels[..., 0].astype(int), pixels[..., 2].astype(int)
    lead = (hue >= 3) & (hue <= 22) & (blue < red - 10)
    sky = (~lead).astype(np.uint8) * 255
    sky = cv2.morphologyEx(sky, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    glass = cv2.erode((poly_mask(GLASS, box) > 127).astype(np.uint8) * 255, np.ones((3, 3), np.uint8))
    alpha = cv2.GaussianBlur(cv2.bitwise_and(sky, glass), (0, 0), 0.8)
    save('window-sky', np.full((h, w, 3), 255, np.uint8), alpha, OUT)
    data['window'] = {**entry(box), 'glass': [list(p) for p in GLASS]}


# ---------- Estandartes: o pano em faixas que ondulam, e a parede refeita atrás ----------
BANNERS = {
    # medidos pelo laranja da orla: lados retos até ~y 350 e ponta em V
    'left': [(1117, 135), (1319, 135), (1319, 352), (1218, 460), (1117, 350)],
    'right': [(2473, 135), (2682, 135), (2682, 357), (2578, 466), (2473, 355)],
}
BANNER_TOP = 150  # acima disso o pano é preso à vara e não se mexe


def build_banner(art, data, side, polygon):
    box = bbox(polygon, 12)
    x0, y0, w, h = box
    cloth = cv2.dilate(poly_mask(polygon, box), np.ones((3, 3), np.uint8))
    save(f'banner-{side}', cut(art, box), cloth, OUT)

    # a parede atrás: o pano e uma folga em volta, preenchidos linha a linha com a parede vizinha; a caixa
    # do fundo é mais larga que a do pano, para haver parede dos dois lados de cada linha
    pad = 44
    wall_box = (x0 - pad, y0, w + 2 * pad, h)
    wall = cut(art, wall_box)
    hole = np.zeros(wall.shape[:2], np.uint8)
    hole[:, pad:pad + w] = cloth
    hole = cv2.dilate((hole > 10).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    # o alto, preso à vara, fica como na pintura
    hole[: BANNER_TOP - 2 - y0] = 0
    save(f'banner-{side}-plate', fill_rows(wall, hole), cv2.GaussianBlur(hole, (0, 0), 1.5), OUT)
    data.setdefault('banners', {})[side] = {
        **entry(box), 'top': BANNER_TOP, 'polygon': [list(p) for p in polygon], 'plate': entry(wall_box)}


# ---------- Ampulheta: moldura e vidro girando; a areia é desenhada em código dentro do vidro ----------
HOURGLASS_CENTER = (470.0, 1097.0)
HOURGLASS_BOX = (388, 1012, 164, 170)
# meia-largura do vidro (px) a cada altura, de cima para baixo: gera o contorno interno
GLASS_PROFILE = [(1040, 41), (1056, 42), (1066, 38), (1078, 31), (1090, 18), (1100, 7), (1106, 5),
                 (1114, 8), (1128, 20), (1142, 32), (1156, 39), (1168, 41)]
GLASS_TOP, GLASS_BOTTOM, NECK_Y = 1040, 1168, 1106


def glass_polygon():
    cx = HOURGLASS_CENTER[0]
    left = [(cx - hw, y) for y, hw in GLASS_PROFILE]
    right = [(cx + hw, y) for y, hw in reversed(GLASS_PROFILE)]
    return left + right


def hourglass_footprint(box):
    """Silhueta da moldura: placas, colunas e o vão escuro entre elas (sem a parede de fora)."""
    x0, y0, w, h = box
    mask = np.zeros((h * SS, w * SS), np.uint8)
    def put(points):
        pts = np.array([((x - x0) * SS, (y - y0) * SS) for x, y in points], np.int32)
        cv2.fillPoly(mask, [pts], 255)
    cx = HOURGLASS_CENTER[0]
    put(ellipse_points(cx, 1026, 80, 17))  # placa de cima
    put(ellipse_points(cx, 1172, 76, 9))  # placa de baixo
    put([(cx - 72, 1030), (cx + 72, 1030), (cx + 72, 1170), (cx - 72, 1170)])  # colunas e o vão
    return cv2.resize(mask, (w, h), interpolation=cv2.INTER_AREA)


def build_hourglass(art, data):
    x0, y0, w, h = HOURGLASS_BOX
    pixels = cut(art, HOURGLASS_BOX)
    shape = hourglass_footprint(HOURGLASS_BOX)

    # a ampulheta fica como foi pintada (areia e reflexos incluídos)
    save('hourglass', pixels, shape, OUT)

    # parede por baixo: a silhueta (com folga) preenchida linha a linha com a parede em volta; a caixa
    # do fundo é maior que a da moldura, para haver parede dos dois lados de cada linha
    pad = 26
    wall_box = (x0 - pad, y0 - 4, w + 2 * pad, h + 4)
    wall = cut(art, wall_box)
    hole = np.zeros(wall.shape[:2], np.uint8)
    hole[4:4 + h, pad:pad + w] = shape
    hole = cv2.dilate((hole > 10).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    save('hourglass-plate', fill_rows(wall, hole), cv2.GaussianBlur(hole, (0, 0), 1.2), OUT)
    data['hourglassPlate'] = entry(wall_box)

    local = [[round(x - x0, 1), round(y - y0, 1)] for x, y in glass_polygon()]
    data['hourglass'] = {**entry(HOURGLASS_BOX), 'center': [HOURGLASS_CENTER[0] - x0, HOURGLASS_CENTER[1] - y0],
                         'glass': local, 'glassTop': GLASS_TOP - y0, 'glassBottom': GLASS_BOTTOM - y0,
                         'neckY': NECK_Y - y0, 'centerX': HOURGLASS_CENTER[0] - x0}


# ---------- Ampulheta: três estados da areia (desenhados uma vez com generate_hourglass.py) ----------
HOURGLASS_PLATE = (365, 995, 210, 210)


def build_hourglass_states(art, data):
    px, py, pw, ph = HOURGLASS_PLATE
    base = cut(art, HOURGLASS_PLATE)
    shape = hourglass_footprint(HOURGLASS_BOX)
    x0, y0, w, h = HOURGLASS_BOX
    ox, oy = x0 - px, y0 - py
    # a moldura de latão e as colunas servem de referência para alinhar (a areia muda, elas não)
    frame = np.zeros((ph, pw), np.uint8)
    frame[oy:oy + h, ox:ox + w] = cv2.dilate((shape > 10).astype(np.uint8) * 255, np.ones((9, 9), np.uint8))
    frame[oy + 24:oy + h - 14, ox + 40:ox + w - 40] = 0
    for state in ('top', 'half', 'bottom'):
        drawn = cv2.resize(cv2.imread(str(HERE / 'art' / f'hourglass-{state}.webp')), (pw, ph), interpolation=cv2.INTER_AREA)
        warp = np.eye(2, 3, dtype=np.float32)
        _, warp = cv2.findTransformECC(cv2.cvtColor(base, cv2.COLOR_BGR2GRAY), cv2.cvtColor(drawn, cv2.COLOR_BGR2GRAY),
                                       warp, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6),
                                       frame, 5)
        drawn = cv2.warpAffine(drawn, warp, (pw, ph), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP,
                               borderMode=cv2.BORDER_REPLICATE)
        save(f'hourglass-{state}', drawn[oy:oy + h, ox:ox + w], shape, OUT)
    data['hourglassStates'] = ['top', 'half', 'bottom']


def build_hourglass_empty(art, data):
    """Vidro limpo: a metade de cima do estado "tudo embaixo" (sem areia) e a mesma metade girada 180° embaixo.
    A ampulheta é simétrica, então a areia em código passa a ser a única areia."""
    x0, y0, w, h = HOURGLASS_BOX
    frame = cut(art, HOURGLASS_BOX)
    state = cv2.imread(str(OUT / 'hourglass-bottom.webp'), cv2.IMREAD_UNCHANGED)[..., :3]
    neck = NECK_Y - y0
    clean = state.copy()
    clean[neck:] = cv2.rotate(state, cv2.ROTATE_180)[neck:]
    glass = (poly_mask(glass_polygon(), HOURGLASS_BOX) > 127).astype(np.uint8) * 255
    glass = cv2.GaussianBlur(cv2.erode(glass, np.ones((3, 3), np.uint8)), (0, 0), 1.0).astype(np.float32)[..., None] / 255
    mixed = (frame * (1 - glass) + clean * glass).astype(np.uint8)
    save('hourglass-empty', mixed, hourglass_footprint(HOURGLASS_BOX), OUT)


# ---------- Esfera de latão: máscara só do latão, para o brilho correr pelos anéis ----------
SPHERE_BOX = (268, 1228, 446, 468)  # termina na base de latão; o pedestal de madeira não brilha
SPHERE_CIRCLE = (487, 1462, 192)  # centro e raio do conjunto de anéis


def build_sphere(art, data):
    x0, y0, w, h = SPHERE_BOX
    pixels = cut(art, SPHERE_BOX)
    hsv = cv2.cvtColor(pixels, cv2.COLOR_BGR2HSV)
    hue, sat, val = [hsv[..., i].astype(int) for i in range(3)]
    brass = ((hue >= 8) & (hue <= 28) & (sat > 120) & (val > 90)).astype(np.uint8) * 255
    brass = cv2.morphologyEx(brass, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # a base e o dedo de latão de baixo também brilham; a pedra e o pedestal de madeira (matiz vermelho) não
    alpha = cv2.GaussianBlur(brass, (0, 0), 0.9)
    save('sphere-brass', np.full((h, w, 3), 255, np.uint8), alpha, OUT)
    cx, cy, radius = SPHERE_CIRCLE
    data['sphere'] = {**entry(SPHERE_BOX), 'circle': [cx - x0, cy - y0, radius]}


# ---------- Esfera 3D: parede limpa atrás dos anéis, para a pintura sumir enquanto o modelo gira ----------
SPHERE_CANVAS = (250, 1215, 480, 480)  # onde o canvas 3D desenha (mesmas coordenadas da arte)
SPHERE_FLOOR = 1606  # abaixo disso começa a tigela pintada, que não gira


def build_sphere_plate(art, data):
    cx, cy, radius = SPHERE_CIRCLE
    pad = 40
    x0, y0, w, h = SPHERE_CANVAS
    wall_box = (x0 - pad, y0, w + 2 * pad, SPHERE_FLOOR - y0)
    wall = cut(art, wall_box)
    yy, xx = np.mgrid[0:wall.shape[0], 0:wall.shape[1]]
    hole = (np.hypot(xx - (cx - wall_box[0]), yy - (cy - wall_box[1])) < radius + 26).astype(np.uint8) * 255
    hole[:, :] = np.where(yy < SPHERE_FLOOR - wall_box[1], hole, 0)
    # ponteira e haste acima e abaixo do círculo
    hole[:, cx - wall_box[0] - 26:cx - wall_box[0] + 26] = 255
    hole = cv2.dilate(hole, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    save('sphere-plate', fill_rows(wall, hole), cv2.GaussianBlur(hole, (0, 0), 1.2), OUT)
    data['spherePlate'] = entry(wall_box)
    data['sphereCanvas'] = entry(SPHERE_CANVAS)


def preview(art, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)

    def over(base, name, e):
        sp = cv2.imread(str(OUT / f'{name}.webp'), cv2.IMREAD_UNCHANGED)
        out = base.copy()
        region = out[e['y']:e['y'] + e['h'], e['x']:e['x'] + e['w']]
        a = sp[..., 3:].astype(np.float32) / 255
        region[:] = (region * (1 - a) + sp[..., :3] * a).astype(np.uint8)
        return out

    data = json.loads(DATA.read_text(encoding='utf-8'))
    hg = data['hourglass']
    plate = over(art, 'hourglass-plate', data['hourglassPlate'])
    whole = over(plate, 'hourglass', hg)
    # girado 180° em torno do centro
    sp = cv2.imread(str(OUT / 'hourglass.webp'), cv2.IMREAD_UNCHANGED)
    turned = plate.copy()
    layer = np.zeros((*art.shape[:2], 4), np.uint8)
    layer[hg['y']:hg['y'] + hg['h'], hg['x']:hg['x'] + hg['w']] = sp
    center = (hg['x'] + hg['center'][0], hg['y'] + hg['center'][1])
    layer = cv2.warpAffine(layer, cv2.getRotationMatrix2D(center, 180, 1), (art.shape[1], art.shape[0]), flags=cv2.INTER_CUBIC)
    a = layer[..., 3:].astype(np.float32) / 255
    turned = (turned * (1 - a) + layer[..., :3] * a).astype(np.uint8)
    crop = lambda im: cv2.resize(im[990:1200, 370:570], None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
    gap = np.full((630, 10, 3), 255, np.uint8)
    cv2.imwrite(str(folder / 'hourglass.png'), np.concatenate([crop(art), gap, crop(plate), gap, crop(whole), gap, crop(turned)], axis=1))

    banners = []
    for side in ('left', 'right'):
        e = data['banners'][side]
        both = over(over(art, f'banner-{side}-plate', e['plate']), f'banner-{side}', e)
        banners.append(cv2.resize(both[100:480, e['x'] - 10:e['x'] + e['w'] + 10], None, fx=1.4, fy=1.4))
    cv2.imwrite(str(folder / 'banners.png'), np.concatenate([banners[0], np.full((banners[0].shape[0], 10, 3), 255, np.uint8), banners[1]], axis=1))

    w = data['window']
    sky = cv2.imread(str(OUT / 'window-sky.webp'), cv2.IMREAD_UNCHANGED)[..., 3]
    shown = cut(art, (w['x'], w['y'], w['w'], w['h'])).copy()
    shown[sky < 128] = (0, 0, 0)
    cv2.imwrite(str(folder / 'window.png'), shown)


def main():
    art = cv2.imread(str(ART))
    data = {}
    build_window(art, data)
    for side, polygon in BANNERS.items():
        build_banner(art, data, side, polygon)
    build_hourglass(art, data)
    build_hourglass_states(art, data)
    build_hourglass_empty(art, data)
    build_sphere(art, data)
    build_sphere_plate(art, data)
    DATA.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')
    if '--preview' in sys.argv:
        preview(art, sys.argv[sys.argv.index('--preview') + 1])
    print('ok', OUT)


if __name__ == '__main__':
    main()
