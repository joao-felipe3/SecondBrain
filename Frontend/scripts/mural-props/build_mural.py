"""Gera os recortes dos objetos do Mural de Contratos.

Os objetos saem da própria arte, assim como a tocha pequena apagada. O que fica atrás deles vem de desenhos feitos uma vez:
art/torch-*.webp (tochas apagadas, generate_torch.py) e art/empty-rack.webp (parede e suporte sem as
espadas e o escudo, generate_empty_rack.py).

Uso (na pasta Frontend):  python scripts/mural-props/build_mural.py [--preview PASTA]

Saídas:
  public/imagens/mural/*.webp          recortes com transparência
  features/tasks/data/mural-sprites.json     caixa de cada recorte, em px da arte 4800x3584
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / 'library-props'))
from build_props import SS, bbox, crop_map, cut, entry, poly_mask, save  # noqa: E402

ART = ROOT / 'public' / 'imagens' / 'Mural-expandido.webp'
OUT = ROOT / 'public' / 'imagens' / 'mural'
DATA = ROOT / 'features' / 'tasks' / 'data' / 'mural-sprites.json'

# ---------- Parede e suporte vazios ----------
EMPTY_PLATE = (60, 1400, 880, 1564)


def empty_wall(art, shapes):
    """O desenho sem os objetos, alinhado e com a mesma cor da arte, colado num cópia dela."""
    x0, y0, w, h = EMPTY_PLATE
    base = cut(art, EMPTY_PLATE)
    drawn = cv2.resize(cv2.imread(str(HERE / 'art' / 'empty-rack.webp')), (w, h),
                       interpolation=cv2.INTER_AREA)
    objects = np.zeros((h, w), np.uint8)
    for shape in shapes:
        objects = np.maximum(objects, poly_mask(shape, EMPTY_PLATE))
    known = cv2.dilate((objects > 0).astype(np.uint8) * 255, np.ones((81, 81), np.uint8)) == 0

    # o desenho volta com um leve deslocamento: alinha pelo que não mudou
    warp = np.eye(2, 3, dtype=np.float32)
    _, warp = cv2.findTransformECC(
        cv2.cvtColor(base, cv2.COLOR_BGR2GRAY), cv2.cvtColor(drawn, cv2.COLOR_BGR2GRAY), warp,
        cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6),
        known.astype(np.uint8), 5)
    drawn = cv2.warpAffine(drawn, warp, (w, h), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP,
                           borderMode=cv2.BORDER_REPLICATE).astype(np.float32)

    # acerta a luz: a diferença de baixa frequência, medida em volta, é levada para dentro
    weight = known.astype(np.float32)
    difference = (base.astype(np.float32) - drawn) * weight[..., None]
    difference = np.clip(difference, -45, 45)
    field = cv2.GaussianBlur(difference, (0, 0), 45)
    total = cv2.GaussianBlur(weight, (0, 0), 45)[..., None]
    drawn = np.clip(drawn + field / np.maximum(total, 1e-3), 0, 255).astype(np.uint8)

    clean = art.copy()
    clean[y0:y0 + h, x0:x0 + w] = drawn
    return clean


def trace(art, shape, box, grow=17, shrink=13):
    """Contorno preciso do objeto: o polígono traçado é o palpite, o GrabCut acha a borda."""
    pixels = cut(art, box)
    rough = (poly_mask(shape, box) > 127).astype(np.uint8)
    guess = np.full(rough.shape, cv2.GC_BGD, np.uint8)
    guess[cv2.dilate(rough, np.ones((grow, grow), np.uint8)) > 0] = cv2.GC_PR_BGD
    guess[rough > 0] = cv2.GC_PR_FGD
    guess[cv2.erode(rough, np.ones((shrink, shrink), np.uint8)) > 0] = cv2.GC_FGD
    cv2.setRNGSeed(7)
    cv2.grabCut(pixels, guess, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    found = np.isin(guess, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(found)
    found = (labels == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    outer, _ = cv2.findContours(found, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    solid = np.zeros_like(found)
    cv2.drawContours(solid, outer, -1, 255, -1)
    # alisa a borda em resolução maior
    h, w = solid.shape
    big = cv2.resize(solid, (w * SS, h * SS), interpolation=cv2.INTER_LINEAR)
    big = (cv2.GaussianBlur(big, (0, 0), 1.3 * SS) > 127).astype(np.uint8) * 255
    return cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA)


def outlined(pixels, mask):
    """Refaz o traço escuro na borda do recorte, como o contorno da pintura."""
    h, w = mask.shape
    big = cv2.resize(mask, (w * SS, h * SS), interpolation=cv2.INTER_LINEAR)
    round_ = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    grown = cv2.dilate(big, round_(2 * SS))
    ring = cv2.subtract(grown, cv2.erode(big, round_(3 * SS)))
    ring = cv2.GaussianBlur(ring, (0, 0), 0.5 * SS)
    ring = cv2.resize(ring, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255 * 0.9
    out = pixels * (1 - ring) + np.array((12, 8, 24), np.float32) * ring
    return out.astype(np.uint8), cv2.resize(grown, (w, h), interpolation=cv2.INTER_AREA)


def place(mask, box, area):
    """Máscara de uma caixa colocada noutra (px da arte)."""
    out = np.zeros((area[3], area[2]), np.uint8)
    dx, dy = box[0] - area[0], box[1] - area[1]
    x0, y0 = max(dx, 0), max(dy, 0)
    x1, y1 = min(dx + box[2], area[2]), min(dy + box[3], area[3])
    if x1 > x0 and y1 > y0:
        out[y0:y1, x0:x1] = mask[y0 - dy:y1 - dy, x0 - dx:x1 - dx]
    return out


def backdrop(art, clean, mask, box, margin, reach, shadow_until=None):
    """Onde o fundo limpo entra quando o objeto sai: uma folga em volta dele mais a sombra que fazia."""
    area = (box[0] - reach, box[1] - reach, box[2] + 2 * reach, box[3] + 2 * reach)
    solid = (place(mask, box, area) > 20).astype(np.uint8) * 255
    round_ = lambda size: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
    near = cv2.dilate(solid, round_(2 * margin + 1))
    darker = (cut(clean, area).astype(int) - cut(art, area).astype(int)).mean(axis=2) > 14
    shadow = cv2.morphologyEx(darker.astype(np.uint8) * 255, cv2.MORPH_OPEN, round_(5))
    shadow &= cv2.dilate(solid, round_(2 * reach - 3))
    if shadow_until:
        shadow[max(0, shadow_until - area[1]):] = 0
    return area, np.maximum(near, shadow), solid


def save_plate(name, clean, area, alpha, feather=2.5, keep_out=None):
    soft = cv2.GaussianBlur(alpha, (0, 0), feather)
    core = int(2 * round(feather) + 1)
    soft = np.maximum(soft, cv2.erode(alpha, np.ones((core, core), np.uint8)))
    if keep_out is not None:  # outros objetos que o fundo não pode cobrir
        soft = np.minimum(soft, 255 - cv2.GaussianBlur(keep_out, (0, 0), 1.5))
    ys, xs = np.nonzero(soft > 2)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    box = (int(area[0] + x0), int(area[1] + y0), int(x1 - x0), int(y1 - y0))
    save(name, cut(clean, box), soft[y0:y1, x0:x1], OUT)
    return entry(box)


# ---------- Espadas (contornos medidos num recorte a partir de 150,1890) ----------
HILTS = [
    [(221, 45), (236, 75), (256, 115), (251, 131), (236, 142), (247, 152), (251, 172), (241, 187),
     (249, 230), (239, 252), (246, 288), (298, 291), (317, 305), (320, 336), (305, 347), (286, 340),
     (253, 336), (251, 346)],
    [(369, 141), (387, 174), (407, 214), (400, 236), (389, 246), (397, 261), (387, 290), (394, 330),
     (387, 364), (395, 374), (441, 383), (453, 399), (451, 422), (436, 428), (409, 416), (399, 420)],
    [(507, 154), (521, 185), (534, 214), (527, 231), (515, 240), (527, 252), (521, 280), (527, 320),
     (516, 344), (522, 348), (561, 350), (583, 361), (586, 377), (574, 388), (555, 382), (537, 380)],
]
SWORDS = [
    {
        # some atrás do caixote
        'guard': 2230,
        'blade': [(251, 836), (182, 836)],
        'rest': [(182, 346), (178, 340), (150, 340), (130, 347), (118, 334), (121, 304), (136, 290),
                 (194, 288), (199, 250), (191, 230), (199, 187), (189, 167), (193, 146), (204, 137),
                 (187, 130), (180, 114), (199, 80)],
        'cover': 2729,
        # parte escondida, refeita: lâmina reta até `taper`, ponta em `tip`
        'hidden': {'join': 2714, 'taper': 2800, 'tip': 2898},
    },
    {
        # a ponta some atrás do barril
        'guard': 2305,
        'blade': [(399, 903), (394, 926), (386, 951), (348, 951), (339, 926), (333, 903)],
        'rest': [(333, 420), (300, 420), (284, 424), (278, 405), (283, 387), (300, 380), (343, 372),
                 (342, 359), (347, 330), (343, 290), (349, 260), (343, 245), (333, 234), (329, 214),
                 (349, 178)],
        'cover': 2845,
        'hidden': {'join': 2788, 'taper': 2796, 'tip': 2906},
    },
    {
        # inteira à vista
        'guard': 2270,
        'blade': [(537, 903), (528, 937), (516, 983), (506, 1016), (494, 983), (483, 943), (473, 903)],
        'rest': [(474, 380), (451, 385), (429, 380), (424, 364), (436, 353), (480, 343), (486, 320),
                 (491, 280), (484, 250), (494, 238), (486, 230), (476, 215), (489, 189)],
        'cover': None,
        'hidden': {'join': 2788, 'taper': 2796, 'tip': 2904},
    },
]


def add_hidden_blade(pixels, mask, box, spec):
    """Continua a lâmina a partir de uma linha dela, afinando até a ponta."""
    join = spec['join'] - box[1]
    row = np.nonzero(mask[join] > 127)[0]
    left, right = row.min(), row.max()
    center, half = (left + right) / 2, (right - left) / 2 + 0.5
    strip = pixels[join - 1].astype(np.float32)
    height, width = spec['tip'] - spec['join'], mask.shape[1]
    ys, xs = np.mgrid[spec['join']:spec['tip'], 0:width].astype(np.float32)
    t = np.clip((ys + 0.5 - spec['taper']) / (spec['tip'] - spec['taper']), 0, 1)
    factor = np.maximum(1 - t ** 1.15, 1e-3)
    source = np.clip(center + (xs - center) / factor, left + 1, right - 1).astype(np.float32)
    blade = cv2.remap(np.repeat(strip[None], height, axis=0), source, ys - spec['join'], cv2.INTER_LINEAR)
    cover = np.clip(half * factor - np.abs(xs - center) + 0.5, 0, 1)
    pixels[join:] = 0
    mask[join:] = 0
    pixels[join:join + height] = blade.astype(np.uint8)
    mask[join:join + height] = (cover * 255).astype(np.uint8)


def sword_shape(i):
    spec = SWORDS[i]
    return crop_map(HILTS[i] + spec['blade'] + spec['rest'], 150, 1890, 1)


RACK_PEGS = [(600, 2681), (714, 2685)]


# sombra das espadas na parede, ajustada por comparação com a pintada: a silhueta arrastada um pouco
# para a esquerda e para baixo, sobrando menos para a direita
SWORD_SHADOW_SHIFTS = [(step, round(5 * max(0, -step) / 12)) for step in range(-12, 7, 3)]
SWORD_SHADOW_GROW = 3
SHADOW_COLOR = (3, 12, 45)  # BGR
SWORD_SHADOW_OPACITY = 0.4


def cast_shadow(mask, box, area):
    """Intensidade (0 a 1) da sombra de uma espada dentro da área."""
    out = np.zeros((area[3], area[2]), np.uint8)
    round_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (SWORD_SHADOW_GROW, SWORD_SHADOW_GROW))
    for dx, dy in SWORD_SHADOW_SHIFTS:
        moved = place(mask, (box[0] + dx, box[1] + dy, box[2], box[3]), area)
        out = np.maximum(out, cv2.dilate(moved, round_))
    return cv2.GaussianBlur(out, (0, 0), 1.2).astype(np.float32) / 255


def save_sword_shadow(i, mask, box, cover, others, data):
    """A sombra que sobe junto com a espada, e a máscara que a impede de cair sobre as vizinhas."""
    area = (box[0] - 50, box[1] - 10, box[2] + 70, box[3] + 20)
    alpha = (cast_shadow(mask, box, area) * SWORD_SHADOW_OPACITY * 255).astype(np.uint8)
    ys, xs = np.nonzero(alpha > 1)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    shadow = (int(area[0] + x0), int(area[1] + y0), int(x1 - x0), int(y1 - y0))
    color = np.full((shadow[3], shadow[2], 3), SHADOW_COLOR, np.uint8)
    save(f'sword-{i + 1}-shadow', color, alpha[y0:y1, x0:x1], OUT)

    top = box[1] - 220
    wall = (shadow[0], top, shadow[2], (cover or box[1] + box[3]) - top)
    neighbors = np.zeros((wall[3], wall[2]), np.uint8)
    for other_box, other in others:
        neighbors = np.maximum(neighbors, place(other, other_box, wall))
    neighbors = cv2.dilate(neighbors, np.ones((7, 7), np.uint8))
    save(f'sword-{i + 1}-wall', np.full((wall[3], wall[2], 3), 255, np.uint8), 255 - neighbors, OUT)
    data['shadow'], data['wall'] = entry(shadow), entry(wall)


def build_swords(art, clean, data):
    traced = []
    for i, spec in enumerate(SWORDS):
        shape = sword_shape(i)
        x0, y0, w, _ = bbox(shape, 14)
        box = (x0, y0, w, spec['hidden']['tip'] + 6 - y0)
        mask = trace(art, shape, box)
        # abaixo da guarda a lâmina é reta: o traçado vale mais que a detecção automática
        guard = spec['guard'] - y0
        mask[guard:] = poly_mask(shape, box)[guard:]
        # onde as guardas se encostam, o recorte não leva um pedaço da espada vizinha
        for j in range(len(SWORDS)):
            if j != i:
                other = cv2.dilate(poly_mask(sword_shape(j), box), np.ones((5, 5), np.uint8))
                mask[(other > 127) & (poly_mask(shape, box) < 128)] = 0
        pixels = cut(art, box)
        visible = mask.copy()
        if spec['cover']:
            visible[spec['cover'] - y0:] = 0
        add_hidden_blade(pixels, mask, box, spec['hidden'])
        sprite = outlined(pixels, mask)
        save(f'sword-{i + 1}', *sprite, OUT)
        traced.append((box, visible, shape, mask, sprite))

    data['swords'] = []
    round_ = lambda size: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
    for i, (box, visible, shape, mask, _) in enumerate(traced):
        cover = SWORDS[i]['cover']
        others = [(b, v) for j, (b, v, *_) in enumerate(traced) if j != i]

        # o fundo troca só o lugar desta espada e a sombra dela
        area = (box[0] - 70, box[1] - 20, box[2] + 100, box[3] + 30)
        solid = (place(visible, box, area) > 20).astype(np.uint8) * 255
        shadow = (cast_shadow(visible, box, area) > 0.05).astype(np.uint8) * 255
        alpha = np.maximum(cv2.dilate(solid, round_(31)), cv2.dilate(shadow, round_(21)))
        # as vizinhas ficam como na pintura (com o contorno inteiro) e continuam fazendo sombra
        shade = np.zeros(alpha.shape, np.float32)
        near = cv2.dilate(solid, round_(13))
        for other_box, other in others:
            placed = place(other, other_box, area)
            alpha[(cv2.dilate(placed, round_(15)) > 20) & (near == 0)] = 0
            shade = np.maximum(shade, cast_shadow(other, other_box, area))
        shade = shade[..., None] * SWORD_SHADOW_OPACITY
        shaded = clean.copy()
        shaded[area[1]:area[1] + area[3], area[0]:area[0] + area[2]] = (
            cut(clean, area) * (1 - shade) + np.array(SHADOW_COLOR) * shade).astype(np.uint8)
        # junto desta espada as vizinhas vêm do próprio recorte, sem lasca da que saiu
        for j, ((ox, oy, ow, oh), _, _, _, (rgb, opaque)) in enumerate(traced):
            if j == i:
                continue
            a = opaque.astype(np.float32)[..., None] / 255
            if SWORDS[j]['cover']:
                a[SWORDS[j]['cover'] - oy:] = 0
            under = shaded[oy:oy + oh, ox:ox + ow]
            under[:] = (under * (1 - a) + rgb * a).astype(np.uint8)
        # os pregos do suporte ficam como na pintura
        pegs = np.zeros_like(alpha)
        for px, py in RACK_PEGS:
            cv2.circle(pegs, (px - area[0], py - area[1]), 21, 255, -1)
        alpha[(pegs > 0) & (cv2.dilate(solid, np.ones((7, 7), np.uint8)) == 0)] = 0
        if cover:
            alpha[max(0, cover - area[1]):] = 0

        data['swords'].append({
            'cover': cover,
            'sword': entry(box),
            'plate': save_plate(f'sword-{i + 1}-plate', shaded, area, alpha),
            'outline': [[round(x), round(y)] for x, y in shape],
        })
        save_sword_shadow(i, mask, box, cover, others, data['swords'][-1])


# ---------- Escudo dos machados ----------
# metade esquerda do contorno, de cima para baixo (recorte ampliado 2x a partir de 460,1400)
SHIELD_LEFT = crop_map(
    [(478, 65), (420, 74), (340, 101), (262, 143), (195, 192), (140, 236), (112, 266), (99, 310),
     (87, 400), (82, 500), (83, 600), (90, 690), (105, 770), (130, 850), (167, 930), (222, 1030),
     (292, 1125), (372, 1205), (432, 1252), (478, 1279)],
    460, 1400, 2,
)
SHIELD_AXIS = 700.0  # o escudo é simétrico: a direita, junto ao poste, é o espelho da esquerda
SHIELD_EDGE = 847  # dali para a direita o poste do quadro passa na frente
TORCH_BRACKET = [(300, 1280), (556, 1280), (545, 1440), (505, 1600), (470, 1725), (300, 1725)]
# sombra chapada, medida na pintura: o contorno deslocado para a esquerda e para baixo à direita
SHIELD_SHADOW_SHIFTS = [(-26, 14), (8, 28)]
SHIELD_SHADOW = ((3, 12, 45), 0.46)  # cor (BGR) e opacidade


def build_shield_shadow(data):
    x0, y0, w, h = bbox(SHIELD, 60)
    # passa um pouco do poste (a janela corta ali): ao se afastar, a sombra não abre uma fresta
    area = (x0, y0, SHIELD_EDGE + 24 - x0, h)
    shadow = np.zeros((h, area[2]), np.uint8)
    for dx, dy in SHIELD_SHADOW_SHIFTS:
        moved = [(x + dx, y + dy) for x, y in SHIELD]
        silhouette = cv2.dilate(poly_mask(moved, area), np.ones((9, 9), np.uint8))
        shadow = np.maximum(shadow, silhouette)
    color, opacity = SHIELD_SHADOW
    rgb = np.full((h, area[2], 3), color, np.uint8)
    alpha = (cv2.GaussianBlur(shadow, (0, 0), 0.8) * opacity).astype(np.uint8)
    save('shield-shadow', rgb, alpha, OUT)
    data['shield']['shadow'] = entry(area)


def spline(points, corners, steps=8):
    """Curva fechada que passa pelos pontos (Catmull-Rom), com bicos onde pedido."""
    out = []
    for i in range(len(points)):
        p0, p1, p2, p3 = (np.array(points[(i + k - 1) % len(points)], float) for k in range(4))
        if i in corners:
            p0 = p1 * 2 - p2
        if (i + 1) % len(points) in corners:
            p3 = p2 * 2 - p1
        for step in range(steps):
            t = step / steps
            x, y = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2
                          + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
            out.append((float(x), float(y)))
    return out


SHIELD = spline(
    SHIELD_LEFT + [(2 * SHIELD_AXIS - x, y) for x, y in SHIELD_LEFT[-2:0:-1]],
    corners={0, len(SHIELD_LEFT) - 1},
)


def snap_to_outline(art, loop, reach=8.0, limit=SHIELD_EDGE - 6):
    """Leva cada ponto da curva ao meio do traço escuro pintado, ao longo da normal."""
    points = np.array(loop, np.float32)
    tangent = np.roll(points, -1, axis=0) - np.roll(points, 1, axis=0)
    normal = np.stack([tangent[:, 1], -tangent[:, 0]], axis=1)
    normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-6
    steps = np.arange(-reach, reach + 0.25, 0.5, dtype=np.float32)
    samples = (points[None] + normal[None] * steps[:, None, None]).astype(np.float32)
    gray = cv2.cvtColor(art, cv2.COLOR_BGR2GRAY).astype(np.float32)
    light = cv2.remap(gray, samples[..., 0], samples[..., 1], cv2.INTER_LINEAR)
    light = cv2.GaussianBlur(light, (1, 5), 0)
    best = light.argmin(axis=0)
    offset = steps[best]
    # vale só onde há mesmo um traço escuro à vista; o resto vem dos vizinhos
    good = (light[best, np.arange(len(points))] < 40) & (points[:, 0] < limit)
    index = np.arange(len(points))
    offset = np.interp(index, index[good], offset[good], period=len(points))
    wrapped = np.concatenate([offset[-12:], offset, offset[:12]])
    median = np.array([np.median(wrapped[i : i + 9]) for i in range(8, 8 + len(offset))])
    wrapped = np.concatenate([median[-12:], median, median[:12]])
    kernel = cv2.getGaussianKernel(15, 3.5).ravel()
    smooth = np.convolve(wrapped, kernel, mode='same')[12:-12]
    return [tuple(map(float, q)) for q in points + normal * smooth[:, None]]


def build_shield(art, clean, data):
    x0, y0, _, h = bbox(SHIELD, 34)
    box = (x0, y0, SHIELD_EDGE + 8 - x0, h)
    # a curva, acertada no meio do traço escuro, mais meia largura dele: o contorno é o da pintura
    outline = snap_to_outline(art, SHIELD)
    big = np.zeros((h * SS, box[2] * SS), np.uint8)
    cv2.fillPoly(big, [((np.array(outline) - (x0, y0)) * SS).astype(np.int32)], 255)
    big = cv2.dilate(big, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (8 * SS + 1, 8 * SS + 1)))
    mask = cv2.resize(big, (box[2], h), interpolation=cv2.INTER_AREA)
    pixels = cut(art, box)
    # as últimas colunas repetem a anterior: o traço do poste não se mexe junto com o escudo
    seam = SHIELD_EDGE - 4 - x0
    pixels[:, seam:] = pixels[:, seam - 1 : seam]
    mask[:, seam:] = mask[:, seam - 1 : seam]
    save('shield', pixels, mask, OUT)

    visible = mask.copy()
    visible[:, SHIELD_EDGE - x0:] = 0
    area, alpha, solid = backdrop(art, clean, visible, box, margin=40, reach=64)
    alpha[(poly_mask(TORCH_BRACKET, area) > 127) & (cv2.dilate(solid, np.ones((9, 9), np.uint8)) == 0)] = 0
    alpha[:, SHIELD_EDGE - 1 - area[0]:] = 0
    swords = np.zeros_like(alpha)
    for i in range(len(SWORDS)):
        shape = sword_shape(i)
        for dx, dy in [(0, 0), *SWORD_SHADOW_SHIFTS]:
            swords = np.maximum(swords, poly_mask([(x + dx, y + dy) for x, y in shape], area))
    swords = cv2.dilate(swords, np.ones((17, 17), np.uint8))
    plate = save_plate('shield-plate', clean, area, alpha, feather=7, keep_out=swords)
    ys = [y for _, y in SHIELD]
    # cresce a partir da borda do poste, onde nada pode se mexer para o lado
    data['shield'] = {**entry(box), 'plate': plate, 'pivotX': SHIELD_EDGE,
                      'pivotY': round((min(ys) + max(ys)) / 2), 'edge': SHIELD_EDGE,
                      'outline': [[round(x), round(y)] for x, y in SHIELD[::4]]}


# ---------- Tochas apagadas: o desenho sem chama entra em volta da tocha, esmaecendo na parede acesa ----------
TORCHES = {
    'left': {
        'plate': (260, 860, 504, 672),
        # centro e raios (px) da área trocada por inteiro; dali até FADE vezes isso, esmaece
        'core': ((520.0, 1185.0), (140.0, 215.0)),
        'mouth': (517.0, 1303.0),
        'keep': [],
    },
    'right': {
        'plate': (3350, 960, 504, 672),
        'core': ((3578.0, 1305.0), (110.0, 205.0)),
        'mouth': (3581.0, 1443.0),
        # a tocha pequena continua acesa
        'keep': [((3712.0, 1565.0), (62.0, 135.0))],
    },
}
FADE = 1.65


def ellipse_distance(xs, ys, center, radii):
    return np.hypot((xs - center[0]) / radii[0], (ys - center[1]) / radii[1])


def build_torch(art, data, side, spec):
    px, py, w, h = spec['plate']
    base = cut(art, spec['plate'])
    drawn = cv2.resize(cv2.imread(str(HERE / 'art' / f'torch-{side}.webp')), (w, h),
                       interpolation=cv2.INTER_AREA)
    xs, ys = np.meshgrid(np.arange(w) + px, np.arange(h) + py)
    distance = ellipse_distance(xs, ys, *spec['core'])

    # o desenho volta com um leve deslocamento: alinha pelo que fica longe da chama
    warp = np.eye(2, 3, dtype=np.float32)
    _, warp = cv2.findTransformECC(
        cv2.cvtColor(base, cv2.COLOR_BGR2GRAY), cv2.cvtColor(drawn, cv2.COLOR_BGR2GRAY), warp,
        cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6),
        (distance > 1.05).astype(np.uint8), 5)
    drawn = cv2.warpAffine(drawn, warp, (w, h), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP,
                           borderMode=cv2.BORDER_REPLICATE)

    t = np.clip((FADE - distance) / (FADE - 1), 0, 1)
    alpha = t * t * (3 - 2 * t)
    for center, radii in spec['keep']:
        alpha *= np.clip((ellipse_distance(xs, ys, center, radii) - 1) / 0.5, 0, 1)
    # nada encosta na borda do recorte
    edge = np.minimum(np.minimum(xs - px, px + w - 1 - xs), np.minimum(ys - py, py + h - 1 - ys))
    alpha *= np.clip(edge / 24, 0, 1)

    ys_used, xs_used = np.nonzero(alpha > 0.004)
    x0, y0, x1, y1 = xs_used.min(), ys_used.min(), xs_used.max() + 1, ys_used.max() + 1
    save(f'torch-{side}-out', drawn[y0:y1, x0:x1], (alpha[y0:y1, x0:x1] * 255).astype(np.uint8), OUT)
    mx, my = spec['mouth']
    data.setdefault('torches', {})[side] = {
        **entry((int(px + x0), int(py + y0), int(x1 - x0), int(y1 - y0))), 'mouthX': mx, 'mouthY': my}


# ---------- Tocha pequena da sala do fundo: apagada sem IA, com remendo da parede ao lado ----------
SMALL_BOX = (3560, 1350, 290, 460)
# contorno da chama e das fagulhas (recorte ampliado 2x a partir de 3600,1340)
SMALL_FLAME = crop_map(
    [(212, 285), (256, 300), (258, 345), (246, 365), (268, 410), (262, 450), (290, 490), (296, 545),
     (290, 590), (282, 603), (140, 603), (126, 550), (140, 495), (170, 460), (160, 420), (180, 365),
     (196, 330)],
    3600, 1340, 2,
)
SMALL_MOUTH = ((3705.5, 1643.0), (28.0, 8.5), 1.5)
# traço do arco: nada à esquerda dele muda (ali está a tocha grande, com estado próprio)
SMALL_ARCH = [(3668, 1340), (3652, 1420), (3636, 1480), (3624, 1560), (3618, 1650), (3616, 1815)]


def fill_rows(rgb, hole):
    """Preenche cada linha ligando as cores das duas margens: as juntas horizontais continuam."""
    out = rgb.astype(np.float32).copy()
    soft = cv2.GaussianBlur(rgb, (1, 3), 0).astype(np.float32)
    for y in range(hole.shape[0]):
        xs = np.nonzero(hole[y])[0]
        if not len(xs):
            continue
        left, right = xs.min() - 1, xs.max() + 1
        # a cor de cada margem é a média de alguns pontos, para não riscar a parede
        a = soft[y, left - 5 : left + 1].mean(axis=0)
        b = soft[y, right : right + 6].mean(axis=0)
        t = ((np.arange(left + 1, right) - left) / (right - left))[:, None]
        out[y, left + 1 : right] = a * (1 - t) + b * t
    grain = np.random.default_rng(5).normal(0, 1.6, hole.shape).astype(np.float32)
    out[hole > 0] += cv2.GaussianBlur(grain, (3, 3), 0)[hole > 0][:, None]
    return np.clip(out, 0, 255).astype(np.uint8)


def build_small_torch(art, data):
    x0, y0, w, h = SMALL_BOX
    base = cut(art, SMALL_BOX)
    flame = (poly_mask(SMALL_FLAME, SMALL_BOX) > 10).astype(np.uint8) * 255
    # folga larga: o halo da chama também sai
    flame = cv2.dilate(flame, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)))
    (mx, my), (ax, ay), angle = SMALL_MOUTH
    flame[int(my) - 2 - y0:] = 0  # o copo fica
    wall = fill_rows(base, flame)
    # sem a chama, o clarão em volta baixa até a luz do resto da parede (o que já era sombra não muda)
    gx, gy = np.meshgrid(np.arange(w) + x0, np.arange(h) + y0)
    t = np.clip((1.6 - np.hypot((gx - 3706) / 85.0, (gy - 1600) / 155.0)) / 1.0, 0, 1)
    t = t * t * (3 - 2 * t)
    light = cv2.GaussianBlur(cv2.cvtColor(wall, cv2.COLOR_BGR2GRAY), (0, 0), 20).astype(np.float32)
    ambient = np.percentile(light[(t > 0) & (t < 0.5) & (gy < 1560)], 30)
    cut_down = t * (1 - np.clip(ambient * 0.9 / np.maximum(light, 1), 0.7, 1))
    dark = (wall.astype(np.float32) * (1 - cut_down[..., None] * np.array((0.9, 1.1, 0.85)))).astype(np.uint8)

    # boca do copo: borda de latão, fuligem e o pavio queimado
    big = cv2.resize(dark, (w * SS, h * SS), interpolation=cv2.INTER_CUBIC)
    at = (int((mx - x0) * SS), int((my - y0) * SS))
    mouth = np.zeros((h * SS, w * SS), np.uint8)
    for grow, color in ((1.0, (10, 22, 48)), (-2.5, (40, 92, 160)), (-6.5, (14, 22, 36))):
        axes = (int((ax + grow) * SS), int((ay + grow * 0.5) * SS))
        cv2.ellipse(big, at, axes, angle, 0, 360, color, -1, cv2.LINE_AA)
    cv2.ellipse(mouth, at, (int((ax + 2) * SS), int((ay + 2) * SS)), angle, 0, 360, 255, -1)
    wick = [(at[0] + SS, at[1]), (at[0] + int(4.5 * SS), at[1] - int(12 * SS))]
    cv2.line(big, *wick, (8, 10, 14), int(2.4 * SS), cv2.LINE_AA)
    cv2.line(mouth, *wick, 255, int(4 * SS))
    out = cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA)

    solid = np.maximum(flame, cv2.resize(mouth, (w, h), interpolation=cv2.INTER_AREA))
    alpha = np.maximum(np.clip(t * 3, 0, 1) * 255, cv2.GaussianBlur(solid, (7, 7), 0))
    alpha = np.maximum(alpha, (solid > 250) * 255).astype(np.float32)
    line = np.interp(gy[:, 0], [y for _, y in SMALL_ARCH], [x for x, _ in SMALL_ARCH])
    alpha *= np.clip((gx - line[:, None] - 6) / 14, 0, 1)
    alpha *= np.clip(np.minimum(np.minimum(gx - x0, x0 + w - 1 - gx), np.minimum(gy - y0, y0 + h - 1 - gy)) / 12, 0, 1)

    used_y, used_x = np.nonzero(alpha > 1)
    left, top = used_x.min(), used_y.min()
    right, bottom = used_x.max() + 1, used_y.max() + 1
    save('torch-back-out', out[top:bottom, left:right], alpha[top:bottom, left:right].astype(np.uint8), OUT)
    data['torches']['back'] = {
        **entry((int(x0 + left), int(y0 + top), int(right - left), int(bottom - top))),
        'mouthX': mx, 'mouthY': my}


def preview(art, data, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)

    def over(base, name, e, dy=0, matrix=None, clip_x=None, clip_y=None):
        sprite = cv2.imread(str(OUT / f'{name}.webp'), cv2.IMREAD_UNCHANGED)
        layer = np.zeros((base.shape[0], base.shape[1], 4), np.uint8)
        y = e['y'] + dy
        layer[y:y + e['h'], e['x']:e['x'] + e['w']] = sprite[:base.shape[0] - y]
        if matrix is not None:
            layer = cv2.warpAffine(layer, matrix, (base.shape[1], base.shape[0]))
        if clip_x:
            layer[:, clip_x:, 3] = 0
        if clip_y:
            layer[clip_y:, :, 3] = 0
        a = layer[..., 3:].astype(np.float32) / 255
        return (base * (1 - a) + layer[..., :3] * a).astype(np.uint8)

    def strip(name, images, region, k):
        x0, y0, x1, y1 = region
        tiles = [cv2.resize(i[y0:y1, x0:x1], None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
                 for i in images]
        gap = np.full((tiles[0].shape[0], 8, 3), 255, np.uint8)
        cv2.imwrite(str(folder / f'{name}.png'),
                    np.concatenate([x for t in tiles for x in (t, gap)][:-1], axis=1))

    shots = [art]
    for i, s in enumerate(data['swords'], 1):
        img = over(art, f'sword-{i}-plate', s['plate'])
        shots.append(over(img, f'sword-{i}', s['sword'], dy=-150, clip_y=s['cover']))
    strip('swords', shots, (180, 1780, 880, 2800), 0.6)

    e = data['shield']
    shots = [art]
    for scale in (1, 1.045):
        img = over(art, 'shield-plate', e['plate'])
        m = cv2.getRotationMatrix2D((e['pivotX'], e['pivotY']), 0, scale)
        shots.append(over(img, 'shield', e, matrix=m, clip_x=e['edge']))
    strip('shield', shots, (420, 1380, 900, 2080), 0.8)

    for side, region in (('left', (250, 880, 700, 1480)), ('right', (3400, 1020, 3760, 1620))):
        strip(f'torch-{side}', [art, over(art, f'torch-{side}-out', data['torches'][side])], region, 1.4)


def main():
    art = cv2.imread(str(ART))
    data = {}
    shapes = [sword_shape(i) for i in range(len(SWORDS))] + [SHIELD]
    clean = empty_wall(art, shapes)
    build_swords(art, clean, data)
    build_shield(art, clean, data)
    build_shield_shadow(data)
    for side, spec in TORCHES.items():
        build_torch(art, data, side, spec)
    build_small_torch(art, data)
    DATA.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')
    if '--preview' in sys.argv:
        preview(art, data, sys.argv[sys.argv.index('--preview') + 1])
    print('ok', OUT)


if __name__ == '__main__':
    main()
