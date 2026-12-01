"""Gera os recortes animados da sala da biblioteca a partir da própria arte.

Uso (na pasta Frontend):  python scripts/library-props/build_props.py [--preview PASTA]

Tudo sai da arte, menos o interior do baú aberto, recortado de art/chest-open.webp
(desenhado uma vez com o generate_chest.py).

Saídas:
  public/imagens/library/*.webp          recortes com transparência
  composables/ui/librarySprites.json     caixa de cada recorte, em px da arte 2560x1440

Os recortes só aparecem com o mouse em cima do objeto; em repouso vale a arte original.
A exceção é a roda, sempre redesenhada para tirar a peça dourada de uma das fatias.
"""

import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public' / 'imagens' / 'Projects-expandido.webp'
OUT = ROOT / 'public' / 'imagens' / 'library'
DATA = ROOT / 'composables' / 'ui' / 'librarySprites.json'
SS = 4  # superamostragem das bordas


def crop_map(points, x0, y0, k):
    """Pontos medidos num recorte ampliado k vezes a partir de (x0, y0) -> px da arte."""
    return [(x0 + x / k, y0 + y / k) for x, y in points]


# ---------- Ervas: contornos traçados em recortes ampliados ----------
HERB_L1 = crop_map(
    [(232, 15), (258, 15), (262, 150), (275, 260), (300, 250), (320, 238), (345, 250), (340, 290),
     (352, 320), (320, 345), (310, 420), (305, 470), (345, 490), (390, 525), (360, 545), (345, 560),
     (370, 610), (410, 640), (420, 690), (400, 700), (410, 780), (425, 800), (420, 830), (385, 830),
     (400, 900), (380, 950), (385, 990), (360, 1035), (330, 1025), (300, 1000), (270, 1040),
     (235, 1048), (195, 1040), (180, 1000), (140, 975), (125, 925), (75, 870), (95, 845), (120, 830),
     (95, 790), (100, 730), (130, 700), (100, 650), (90, 600), (110, 580), (160, 530), (215, 470),
     (232, 450), (228, 415), (220, 350), (205, 290), (215, 265), (240, 250), (238, 120)],
    200, 440, 5,
)
HERB_L2 = crop_map(
    [(490, 70), (515, 70), (520, 200), (545, 210), (575, 205), (585, 250), (615, 255), (600, 300),
     (575, 370), (560, 400), (570, 430), (560, 450), (590, 500), (635, 545), (640, 580), (690, 650),
     (710, 680), (680, 690), (700, 740), (715, 770), (690, 780), (720, 820), (690, 830), (665, 850),
     (680, 900), (680, 965), (650, 965), (630, 940), (605, 960), (570, 1000), (550, 1030),
     (520, 1050), (485, 1030), (470, 1000), (450, 1060), (425, 1040), (415, 980), (430, 900),
     (420, 850), (430, 780), (420, 720), (405, 640), (390, 610), (420, 570), (460, 500), (485, 440),
     (490, 400), (480, 300), (465, 210), (495, 200)],
    200, 440, 5,
)
HERB_R1 = crop_map(
    [(225, 172), (240, 175), (245, 240), (285, 250), (300, 260), (285, 330), (280, 400), (295, 440),
     (290, 470), (320, 490), (350, 520), (345, 560), (385, 590), (375, 630), (395, 650), (385, 700),
     (415, 740), (395, 760), (370, 760), (380, 800), (355, 830), (375, 880), (360, 915), (330, 900),
     (300, 965), (275, 950), (250, 930), (240, 950), (220, 935), (220, 880), (190, 860), (165, 860),
     (160, 810), (110, 800), (95, 770), (120, 740), (95, 700), (110, 670), (150, 660), (120, 640),
     (95, 640), (105, 610), (150, 580), (105, 590), (110, 560), (140, 540), (190, 515), (210, 470),
     (215, 440), (215, 400), (190, 390), (170, 350), (185, 340), (200, 345), (190, 300), (205, 290),
     (225, 300), (230, 250)],
    2230, 420, 4,
)
HERB_R2 = crop_map(
    [(488, 42), (502, 42), (510, 150), (505, 185), (515, 200), (505, 260), (515, 290), (505, 310),
     (520, 350), (565, 390), (590, 420), (600, 460), (640, 515), (600, 510), (575, 500), (600, 550),
     (635, 570), (610, 580), (590, 575), (605, 620), (630, 665), (600, 660), (580, 650), (600, 700),
     (605, 715), (575, 700), (560, 760), (540, 780), (525, 830), (510, 800), (500, 740), (480, 760),
     (465, 750), (475, 700), (460, 690), (440, 640), (425, 610), (430, 560), (405, 570), (385, 590),
     (410, 530), (390, 520), (400, 490), (420, 460), (430, 400), (450, 370), (465, 320), (455, 290),
     (460, 260), (455, 240), (430, 180), (445, 175), (460, 150), (460, 130), (480, 135), (490, 120)],
    2230, 420, 4,
)
HERB_R3 = crop_map(
    [(725, 40), (740, 40), (745, 80), (800, 75), (795, 0), (815, 0), (815, 80), (820, 90),
     (810, 190), (815, 230), (840, 270), (850, 300), (850, 320), (890, 325), (910, 370), (900, 380),
     (930, 390), (945, 420), (940, 440), (960, 460), (940, 465), (925, 480), (935, 520), (935, 545),
     (915, 555), (900, 580), (880, 575), (860, 580), (840, 555), (805, 560), (800, 600), (775, 615),
     (750, 605), (735, 590), (710, 595), (700, 560), (715, 520), (715, 470), (720, 440), (710, 420),
     (690, 415), (680, 400), (700, 370), (720, 350), (750, 310), (760, 280), (775, 250), (770, 230),
     (775, 200), (735, 110), (730, 80)],
    2230, 420, 4,
)

# cada grupo balança junto, sobre um fundo reconstruído; o pivô é o gancho de cada feixe
HERB_GROUPS = {
    'herbs-left': [(HERB_L1, (248.6, 444.0)), (HERB_L2, (300.5, 455.0))],
    'herbs-right': [(HERB_R1, (2288.0, 464.0)), (HERB_R2, (2354.0, 431.0)), (HERB_R3, (2431.0, 422.0))],
}

# O que existe atrás das ervas, além da parede: cada superfície é reconstruída só com os próprios pixels
MAP_SHEET = [(2313, 627), (2373, 614), (2467, 603), (2515, 596), (2523, 803), (2313, 795)]
BRACKET = crop_map(
    [(115, 115), (180, 100), (365, 110), (370, 385), (330, 392), (302, 372), (282, 300),
     (240, 240), (180, 200), (150, 150), (118, 140)],
    2230, 420, 4,
)
BEHIND = {'herbs-right': [MAP_SHEET, BRACKET]}

# ---------- Roda de latão ----------
WHEEL_HUB = (2332.0, 918.3)
WHEEL_HUB_R = 9.6
# borda de dentro do aro (a abertura é a elipse ajustada a estes pontos)
WHEEL_RIM = [(2337, 884), (2358.5, 892), (2368, 908), (2370, 918.5), (2366, 934.5), (2355, 948),
             (2337, 954.5), (2318.5, 948), (2307.5, 934.5), (2304, 924), (2305.5, 910.5),
             (2311.5, 897), (2321.5, 888)]
# trecho do aro, em cima à esquerda, onde a pintura faz um raio atravessá-lo: é recomposto
WHEEL_BREAK = ((2307.0, 897.0), (2321.0, 885.5))
WHEEL_SPOKES = crop_map(
    [(322, 362), (515, 328), (634, 418), (668, 584), (545, 722), (385, 732), (285, 628), (265, 490)],
    2260, 830, 6,
)
WHEEL_SPOKE_W = 8.0
# peça dourada pintada na fatia de baixo, à esquerda: é apagada, e os raios que ela escondia são
# refeitos com a cópia espelhada do raio oposto (escondido: origem)
WHEEL_HIDDEN = {5: 1, 6: 2}
WHEEL_WEDGE = crop_map(
    [(397, 562), (446, 576), (470, 640), (502, 748), (450, 756), (388, 738), (326, 694), (284, 640),
     (340, 596)],
    2260, 830, 6,
)

# ---------- Livro aberto: curvas da borda da frente e de trás de cada página (da lombada à ponta) ----------
PAGE_BOX = (2160, 930, 300, 140)
PAGE_FRAMES = 16
RIGHT_FRONT = [(2250, 1042), (2265, 1034), (2281, 1034), (2302, 1043), (2332, 1058)]
RIGHT_BACK = [(2356, 1009), (2379, 1006), (2400, 1014), (2420, 1023), (2441, 1031)]
LEFT_FRONT = [(2247, 1041), (2240, 1027), (2226, 1017), (2207, 1012), (2186, 1012)]
LEFT_BACK = [(2352, 1008), (2346, 999), (2339, 995), (2332, 993), (2325, 993)]


def bbox(points, pad):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    x0, y0 = math.floor(min(xs) - pad), math.floor(min(ys) - pad)
    x1, y1 = math.ceil(max(xs) + pad), math.ceil(max(ys) + pad)
    return x0, y0, x1 - x0, y1 - y0


def poly_mask(points, box):
    x0, y0, w, h = box
    big = np.zeros((h * SS, w * SS), np.uint8)
    pts = np.array([((x - x0) * SS, (y - y0) * SS) for x, y in points], np.int32)
    cv2.fillPoly(big, [pts], 255)
    return cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA)


def cut(art, box):
    x0, y0, w, h = box
    return art[y0:y0 + h, x0:x0 + w].copy()


def save(name, rgb, alpha, folder=OUT):
    folder.mkdir(parents=True, exist_ok=True)
    bgra = np.dstack([rgb, alpha])
    cv2.imwrite(str(folder / f'{name}.webp'), bgra, [cv2.IMWRITE_WEBP_QUALITY, 92])


def entry(box, **extra):
    x, y, w, h = box
    return {'x': x, 'y': y, 'w': w, 'h': h, **extra}


def rebuild(rgb, hole, surfaces):
    """Preenche o buraco superfície por superfície e refaz o traço escuro na borda de cada uma."""
    wall = np.ones(hole.shape, bool)
    for surface_mask in surfaces:
        wall &= ~surface_mask
    out = rgb.copy()
    for region in [wall, *surfaces]:
        # o que é de outra superfície também entra na máscara, para não contribuir com cor
        mask = np.where((hole > 0) | ~region, 255, 0).astype(np.uint8)
        filled = cv2.inpaint(rgb, mask, 5, cv2.INPAINT_TELEA)
        target = (hole > 0) & region
        out[target] = filled[target]
    for surface_mask in surfaces:
        edges = cv2.morphologyEx(surface_mask.astype(np.uint8) * 255, cv2.MORPH_GRADIENT,
                                 np.ones((3, 3), np.uint8))
        # a borda do recorte não é borda de verdade
        edges[[0, -1], :] = 0
        edges[:, [0, -1]] = 0
        line = (edges > 0) & (hole > 0)
        out[line] = (out[line] * 0.35 + np.array((10, 16, 34)) * 0.65).astype(np.uint8)
    return out


def build_herbs(art, data):
    for group, bundles in HERB_GROUPS.items():
        every = [p for poly, _ in bundles for p in poly]
        box = bbox(every, 8)
        union = np.zeros((box[3], box[2]), np.uint8)
        for poly, _ in bundles:
            union = np.maximum(union, poly_mask(poly, box))
        # folga para apagar também o contorno escuro e a franja do desenho
        hole = cv2.dilate((union > 8).astype(np.uint8) * 255, np.ones((5, 5), np.uint8))
        clean = rebuild(cut(art, box), hole, [poly_mask(p, box) > 127 for p in BEHIND.get(group, [])])
        soft = cv2.GaussianBlur(cv2.dilate(hole, np.ones((3, 3), np.uint8)), (3, 3), 0)
        save(f'{group}-plate', clean, np.maximum(soft, hole))
        sprites = []
        for i, (poly, pivot) in enumerate(bundles, 1):
            b = bbox(poly, 2)
            name = f'{group}-{i}'
            save(name, cut(art, b), poly_mask(poly, b))
            sprites.append(entry(b, name=name, pivotX=pivot[0], pivotY=pivot[1]))
        data[group] = {'plate': entry(box, name=f'{group}-plate'), 'bundles': sprites}


def ellipse_points(ellipse, steps=64):
    (cx, cy), (width, height), degrees = ellipse
    turn = math.radians(degrees)
    points = []
    for i in range(steps):
        a = 2 * math.pi * i / steps
        u, v = width / 2 * math.cos(a), height / 2 * math.sin(a)
        points.append((cx + u * math.cos(turn) - v * math.sin(turn),
                       cy + u * math.sin(turn) + v * math.cos(turn)))
    return points


def mend_rim(art, ellipse, box):
    """Refaz um arco do aro misturando, em cada raio, a cor dos dois lados do trecho."""
    x0, y0, w, h = box
    (cx, cy), (width, height), degrees = ellipse
    turn = math.radians(degrees)
    c, s_ = math.cos(turn), math.sin(turn)
    xs, ys = np.meshgrid(np.arange(w * SS) / SS + x0, np.arange(h * SS) / SS + y0)
    # coordenadas em que a borda de dentro do aro vira um círculo de raio 1
    u = ((xs - cx) * c + (ys - cy) * s_) / (width / 2)
    v = (-(xs - cx) * s_ + (ys - cy) * c) / (height / 2)
    rho, theta = np.hypot(u, v), np.arctan2(v, u)

    def angle_of(point):
        px, py = point[0] - cx, point[1] - cy
        return math.atan2((-px * s_ + py * c) / (height / 2), (px * c + py * s_) / (width / 2))

    a, b = (angle_of(p) for p in WHEEL_BREAK)
    span = (b - a) % (2 * math.pi)
    inside = (theta - a) % (2 * math.pi)
    mix = np.clip(inside / span, 0, 1)[..., None]

    def sample(angle):
        pu, pv = rho * math.cos(angle) * width / 2, rho * math.sin(angle) * height / 2
        mx = (cx + pu * c - pv * s_).astype(np.float32)
        my = (cy + pu * s_ + pv * c).astype(np.float32)
        return cv2.remap(art, mx, my, cv2.INTER_CUBIC).astype(np.float32)

    color = sample(a) * (1 - mix) + sample(b) * mix
    mask = ((inside <= span) & (rho >= 0.99) & (rho <= 1.27)).astype(np.float32)
    mask = cv2.GaussianBlur(mask, (0, 0), 0.7 * SS)
    return color, mask


def build_wheel(art, data):
    hx, hy = WHEEL_HUB
    ellipse = cv2.fitEllipse(np.array(WHEEL_RIM, np.float32))
    rim = ellipse_points(ellipse)
    reach = max(math.dist(WHEEL_HUB, p) for p in rim) + 4
    r = math.ceil(reach)
    box = (round(hx) - r, round(hy) - r, 2 * r, 2 * r)
    x0, y0, w, h = box
    center = ((hx - x0) * SS, (hy - y0) * SS)
    big = cv2.resize(cut(art, box), (w * SS, h * SS), interpolation=cv2.INTER_CUBIC)
    opening = poly_mask(rim, box)

    # fundo: a abertura inteira sem os raios e sem a peça dourada, completada só com a cor de trás
    # (a máscara inclui tudo o que não é parede, para não puxar o dourado do aro)
    lines = np.zeros((h, w), np.uint8)
    for sx, sy in WHEEL_SPOKES:
        to = (round(hx + (sx - hx) * 1.2 - x0), round(hy + (sy - hy) * 1.2 - y0))
        cv2.line(lines, (round(hx - x0), round(hy - y0)), to, 255, round(WHEEL_SPOKE_W) + 7)
    grow = np.ones((3, 3), np.uint8)
    solid = (opening > 127).astype(np.uint8) * 255
    wedge = cv2.dilate((poly_mask(WHEEL_WEDGE, box) > 60).astype(np.uint8) * 255, np.ones((5, 5), np.uint8))
    area = solid | (wedge & cv2.dilate(solid, grow))
    known = (cv2.erode(solid, grow) > 0) & (lines == 0) & (wedge == 0)
    # restos de traço escuro não são parede
    gray = cv2.cvtColor(cut(art, box), cv2.COLOR_BGR2GRAY)
    known &= cv2.erode((gray > 70).astype(np.uint8), grow) > 0
    filled = cv2.inpaint(cut(art, box), np.where(known, 0, 255).astype(np.uint8), 4, cv2.INPAINT_TELEA)
    clean = np.where(known[..., None], cut(art, box), cv2.GaussianBlur(filled, (5, 5), 0))
    save('wheel-plate', clean, cv2.GaussianBlur(area, (3, 3), 0))

    # raios: cada um é endireitado, esticado até o alcance máximo (a abertura recorta) e devolvido
    layer = np.zeros((h * SS, w * SS, 3), np.float32)
    alpha = np.zeros((h * SS, w * SS), np.float32)
    r0 = int(WHEEL_HUB_R * 0.6 * SS)
    half = int(WHEEL_SPOKE_W * SS / 2)
    size = (w * SS, h * SS)
    cx, cy = int(round(center[0])), int(round(center[1]))
    for index, (sx, sy) in enumerate(WHEEL_SPOKES):
        angle = math.degrees(math.atan2(sy - hy, sx - hx))
        fx, fy = WHEEL_SPOKES[WHEEL_HIDDEN.get(index, index)]
        source = math.degrees(math.atan2(fy - hy, fx - hx))
        length = int(math.dist(WHEEL_HUB, (fx, fy)) * 0.7 * SS)
        flat = cv2.warpAffine(big, cv2.getRotationMatrix2D(center, source, 1), size, flags=cv2.INTER_CUBIC)
        strip = flat[cy - half:cy + half, cx + r0:cx + length]
        if index in WHEEL_HIDDEN:
            strip = strip[::-1]  # mantém o lado iluminado no mesmo lugar
        reach_px = int(reach * SS) - r0
        long = cv2.resize(strip, (reach_px, 2 * half), interpolation=cv2.INTER_CUBIC)
        canvas = np.zeros_like(big)
        mask = np.zeros((h * SS, w * SS), np.uint8)
        x_end = min(cx + r0 + reach_px, w * SS)
        canvas[cy - half:cy + half, cx + r0:x_end] = long[:, :x_end - cx - r0]
        mask[cy - half + 2:cy + half - 2, cx + r0:x_end] = 255
        mask = cv2.GaussianBlur(mask, (5, 5), 0)
        back = cv2.getRotationMatrix2D(center, -angle, 1)
        canvas = cv2.warpAffine(canvas, back, size, flags=cv2.INTER_CUBIC).astype(np.float32)
        m = cv2.warpAffine(mask, back, size, flags=cv2.INTER_LINEAR).astype(np.float32) / 255
        layer = layer * (1 - m[..., None]) + canvas * m[..., None]
        alpha = alpha + m * (1 - alpha)
    rgb = cv2.resize(np.clip(layer / np.maximum(alpha, 1e-3)[..., None] * (alpha > 0)[..., None], 0, 255),
                     (w, h), interpolation=cv2.INTER_AREA)
    a = cv2.resize(alpha * 255, (w, h), interpolation=cv2.INTER_AREA)
    save('wheel-spokes', rgb.astype(np.uint8), a.astype(np.uint8))

    # cubo: fica parado por cima dos raios
    disc = np.zeros((h * SS, w * SS), np.uint8)
    cv2.circle(disc, (cx, cy), int(WHEEL_HUB_R * SS), 255, -1)
    # por cima dos raios: o aro recomposto, o traço escuro da borda de dentro e o cubo
    color, mended = mend_rim(art, ellipse, box)
    edge = np.zeros((h * SS, w * SS), np.uint8)
    pts = np.array([((x - x0) * SS, (y - y0) * SS) for x, y in rim], np.int32)
    cv2.polylines(edge, [pts], True, 255, int(1.7 * SS), cv2.LINE_AA)
    edge = edge.astype(np.float32) / 255 * 0.9
    top = color * mended[..., None]
    top_alpha = mended.copy()
    for rgb_layer, m in ((np.full_like(color, (12, 30, 62)), edge),
                         (big.astype(np.float32), disc.astype(np.float32) / 255)):
        top = top * (1 - m[..., None]) + rgb_layer * m[..., None]
        top_alpha = top_alpha * (1 - m) + m
    pm = cv2.resize(top, (w, h), interpolation=cv2.INTER_AREA)
    ta = cv2.resize(top_alpha, (w, h), interpolation=cv2.INTER_AREA)
    save('wheel-top', np.clip(pm / np.maximum(ta, 1e-3)[..., None], 0, 255).astype(np.uint8),
         (ta * 255).astype(np.uint8))

    data['wheel'] = {
        **entry(box),
        'opening': [[round((x - x0) / w, 4), round((y - y0) / h, 4)] for x, y in rim],
    }


def along(curve, u):
    """Ponto na curva (lista de pontos igualmente espaçados em u)."""
    pos = u * (len(curve) - 1)
    i = min(int(pos), len(curve) - 2)
    f = pos - i
    return np.array(curve[i], float) * (1 - f) + np.array(curve[i + 1], float) * f


def surface(front, back, u, v):
    return along(front, u) * (1 - v) + along(back, u) * v


def turned_point(u, v, t):
    """Posição de um ponto da folha no instante t (0 = página da direita, 1 = da esquerda)."""
    ease = t * t * (3 - 2 * t)
    # a ponta solta atrasa um pouco: a folha curva enquanto vira
    phi = min(math.pi, max(0.0, math.pi * ease - 0.75 * math.sin(math.pi * t) * u))
    right = surface(RIGHT_FRONT, RIGHT_BACK, u, v)
    left = surface(LEFT_FRONT, LEFT_BACK, u, v)
    spine = (surface(RIGHT_FRONT, RIGHT_BACK, 0, v) + surface(LEFT_FRONT, LEFT_BACK, 0, v)) / 2
    c = math.cos(phi)
    flat = right if c >= 0 else left
    point = spine + abs(c) * (flat - spine)
    point[1] -= math.sin(phi) * u * 62
    return point, phi


def build_page(art, data, steps_u=22, steps_v=6):
    x0, y0, w, h = PAGE_BOX
    k = SS
    big = cv2.resize(art[y0:y0 + h, x0:x0 + w], (w * k, h * k), interpolation=cv2.INTER_CUBIC)
    local = lambda p: [(p[0] - x0) * k, (p[1] - y0) * k]
    frames = []
    for n in range(PAGE_FRAMES):
        t = n / (PAGE_FRAMES - 1)
        lift = math.sin(math.pi * t)
        rgb = np.zeros((h * k, w * k, 3), np.float32)
        alpha = np.zeros((h * k, w * k), np.float32)

        # sombra da folha levantada sobre as páginas de baixo
        outline = []
        for u, v in [(i / 10, 0) for i in range(11)] + [(1 - i / 10, 1) for i in range(11)]:
            p, phi = turned_point(u, v, t)
            p[1] += math.sin(phi) * u * 62 - 2
            outline.append(local(p))
        shade = np.zeros((h * k, w * k), np.uint8)
        cv2.fillPoly(shade, [np.array(outline, np.int32)], 255)
        alpha = cv2.GaussianBlur(shade, (0, 0), 3 * k).astype(np.float32) / 255 * 0.34 * lift
        rgb[:] = (10, 18, 36)

        for i in range(steps_u):
            u0, u1 = i / steps_u, (i + 1) / steps_u
            for j in range(steps_v):
                v0, v1 = j / steps_v, (j + 1) / steps_v
                corners = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                dst = [turned_point(u, v, t) for u, v in corners]
                phi = sum(d[1] for d in dst) / 4
                back_side = phi > math.pi / 2
                front, back = (LEFT_FRONT, LEFT_BACK) if back_side else (RIGHT_FRONT, RIGHT_BACK)
                src_pts = np.array([local(surface(front, back, u, v)) for u, v in corners], np.float32)
                dst_pts = np.array([local(d[0]) for d in dst], np.float32)
                matrix = cv2.getPerspectiveTransform(src_pts, dst_pts)
                warped = cv2.warpPerspective(big, matrix, (w * k, h * k), flags=cv2.INTER_LINEAR,
                                             borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
                warped *= 1 - 0.28 * math.sin(phi) * (1 if back_side else 0.6)
                # células um pouco maiores que o exato, para não sobrar fresta entre elas
                middle = dst_pts.mean(axis=0)
                grown = dst_pts + np.sign(dst_pts - middle) * 1.2
                cell = np.zeros((h * k, w * k), np.uint8)
                cv2.fillConvexPoly(cell, cv2.convexHull(grown.astype(np.int32)), 255, cv2.LINE_AA)
                m = cell.astype(np.float32) / 255
                rgb = rgb * (1 - m[..., None]) + warped * m[..., None]
                alpha = alpha + m * (1 - alpha)

        # contorno escuro da folha, como no traço da arte
        if lift > 0.05:
            edge = [local(turned_point(i / steps_u, 0, t)[0]) for i in range(steps_u + 1)]
            edge += [local(turned_point(1, j / steps_v, t)[0]) for j in range(steps_v + 1)]
            edge += [local(turned_point(1 - i / steps_u, 1, t)[0]) for i in range(steps_u + 1)]
            line = np.zeros((h * k, w * k), np.uint8)
            cv2.polylines(line, [np.array(edge, np.int32)], False, 255, int(1.3 * k), cv2.LINE_AA)
            m = line.astype(np.float32) / 255 * min(1.0, lift * 1.6)
            rgb = rgb * (1 - m[..., None]) + np.array((12, 24, 52), np.float32) * m[..., None]
            alpha = alpha + m * (1 - alpha)

        # reduz com alfa pré-multiplicado para não escurecer as bordas
        pm = cv2.resize(rgb * alpha[..., None], (w, h), interpolation=cv2.INTER_AREA)
        a = cv2.resize(alpha, (w, h), interpolation=cv2.INTER_AREA)
        color = np.clip(pm / np.maximum(a, 1e-3)[..., None], 0, 255)
        frames.append(np.dstack([color, a * 255]).astype(np.uint8))
    sheet = np.concatenate(frames, axis=1)
    save('page-turn', sheet[..., :3], sheet[..., 3])
    data['page'] = entry(PAGE_BOX, frames=PAGE_FRAMES)


# ---------- Globo: a esfera gira atrás do aro e do meridiano ----------
GLOBE_CENTER = (455.8, 1046.7)
GLOBE_R = 58.0
GLOBE_TILT = math.radians(13)  # o eixo pende para a direita
GLOBE_FRAMES = 96
GLOBE_TURNS = 2
# partes da esfera à vista, acima e abaixo do aro
GLOBE_TOP = crop_map(
    [(450, 180), (500, 178), (560, 190), (640, 250), (690, 330), (718, 420), (736, 500), (738, 550),
     (700, 558), (600, 576), (500, 586), (400, 591), (300, 588), (200, 576), (112, 556), (108, 480),
     (130, 420), (165, 345), (180, 322), (235, 268), (300, 225), (370, 195)],
    380, 960, 6,
)
GLOBE_BOTTOM = crop_map(
    [(125, 642), (200, 654), (300, 665), (400, 666), (500, 661), (600, 651), (700, 631), (755, 613),
     (745, 665), (710, 730), (670, 785), (610, 825), (540, 850), (450, 858), (360, 848), (290, 826),
     (230, 792), (180, 746), (140, 690)],
    380, 960, 6,
)
# pontos de mar, para medir a luz em cada metade
GLOBE_SEA_TOP = crop_map(
    [(430, 300), (480, 300), (400, 360), (470, 380), (340, 440), (420, 460), (470, 470), (300, 460),
     (330, 520), (420, 540), (480, 540), (540, 570), (260, 420), (450, 250), (380, 420)],
    380, 960, 6,
)
GLOBE_SEA_BOTTOM = crop_map(
    [(430, 690), (490, 700), (540, 720), (470, 780), (520, 790), (400, 760), (420, 820), (580, 690),
     (360, 700), (560, 760), (450, 740), (190, 690), (650, 700), (300, 800)],
    380, 960, 6,
)
# continentes para o que a pintura não mostra (longitude e latitude geográficas, contornos simplificados)
FAR_LANDS = [
    # África, Europa e Américas completam as bordas do que aparece na frente
    [(-17, 15), (-16, 28), (-6, 36), (10, 37), (20, 32), (32, 31), (37, 22), (43, 12), (51, 11),
     (41, -3), (40, -15), (35, -24), (27, -34), (18, -34), (12, -18), (13, -5), (9, 4), (-8, 5)],
    [(-9, 37), (-9, 43), (-2, 48), (5, 53), (8, 57), (12, 56), (25, 60), (30, 70), (48, 68),
     (55, 55), (48, 42), (28, 41), (23, 37), (14, 40), (3, 43), (-2, 37)],
    [(-80, 8), (-72, 12), (-60, 9), (-50, 1), (-35, -7), (-40, -22), (-53, -34), (-65, -41),
     (-69, -54), (-74, -45), (-71, -18), (-81, -5)],
    [(-97, 18), (-97, 27), (-81, 25), (-76, 35), (-66, 45), (-55, 52), (-65, 60), (-80, 62),
     (-95, 70), (-115, 68), (-124, 48), (-118, 34), (-106, 22), (-86, 14), (-83, 9)],
    [(55, 25), (66, 25), (72, 20), (77, 8), (81, 15), (89, 22), (95, 16), (101, 3), (105, 10),
     (109, 13), (107, 21), (120, 24), (122, 31), (118, 38), (124, 40), (129, 35), (132, 43),
     (141, 52), (137, 55), (155, 60), (163, 61), (178, 65), (170, 70), (140, 73), (110, 76),
     (80, 73), (60, 68), (55, 55), (48, 42), (58, 38)],
    [(130, 32), (136, 34), (140, 35), (142, 40), (145, 44), (141, 43), (138, 37), (132, 35)],
    [(114, -22), (122, -17), (131, -12), (136, -12), (139, -17), (142, -11), (146, -19), (153, -27),
     (150, -37), (141, -38), (135, -34), (129, -32), (115, -34)],
    [(131, -1), (141, -3), (150, -10), (142, -9), (137, -6), (132, -4)],
    [(109, 1), (116, 7), (119, 1), (116, -4), (110, -3)],
    [(95, 5), (101, 1), (106, -6), (102, -5), (97, 0)],
    [(173, -35), (178, -38), (175, -41), (171, -46), (167, -45), (173, -40)],
    [(-168, 66), (-156, 71), (-132, 70), (-112, 68), (-108, 55), (-124, 48), (-131, 55),
     (-141, 60), (-152, 59), (-164, 55), (-160, 60)],
    [(-180, -72), (-90, -74), (0, -70), (90, -67), (180, -72), (180, -90), (-180, -90)],
]


def light_field(rgb, points, box):
    """Cor do mar iluminado em cada ponto: média das amostras vizinhas, mais escura junto à borda."""
    x0, y0, w, h = box
    soft = cv2.GaussianBlur(rgb, (7, 7), 0).astype(np.float32)
    values = np.array([soft[int(y - y0), int(x - x0)] for x, y in points])
    limb = lambda x, y: 0.62 + 0.38 * np.sqrt(np.sqrt(np.clip(
        1 - ((x - GLOBE_CENTER[0]) ** 2 + (y - GLOBE_CENTER[1]) ** 2) / GLOBE_R ** 2, 0, 1)))
    gx, gy = np.meshgrid(np.arange(w) + x0 + 0.5, np.arange(h) + y0 + 0.5)
    total = np.zeros((h, w, 3))
    weights = np.zeros((h, w, 1))
    for (x, y), value in zip(points, values):
        near = np.exp(-((gx - x) ** 2 + (gy - y) ** 2) / (2 * (GLOBE_R * 0.28) ** 2))[..., None] + 1e-9
        total += near * value / limb(x, y)
        weights += near
    return (total / weights * limb(gx, gy)[..., None]).astype(np.float32)


def far_side(width=720, height=360):
    """Mapa do mundo em tons relativos ao mar (1 = mar), para o lado que a pintura não mostra."""
    land = Image.new('L', (width * 2, height * 2), 0)
    draw = ImageDraw.Draw(land)
    for shape in FAR_LANDS:
        # a vista de frente fica centrada no Atlântico (30° oeste)
        for wrap in (-360, 0, 360):
            draw.polygon([((lon + 30 + 180 + wrap) * width * 2 / 360, (90 - lat) * height * 2 / 180)
                          for lon, lat in shape], fill=255)
    mask = np.array(land.resize((width, height), Image.LANCZOS)).astype(np.float32) / 255
    random = np.random.default_rng(7)

    def smooth_noise(sigma):
        field = cv2.GaussianBlur(random.normal(0, 1, (height, width)).astype(np.float32), (0, 0), sigma)
        return field / field.std()

    # entorta o contorno em duas escalas, para o litoral não sair em linhas retas
    gx, gy = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(height, dtype=np.float32))
    dx = (4.5 * smooth_noise(7) + 2.0 * smooth_noise(2.5)).astype(np.float32)
    dy = (4.5 * smooth_noise(7) + 2.0 * smooth_noise(2.5)).astype(np.float32)
    mask = cv2.remap(mask, gx + dx, gy + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    noise = smooth_noise(4)
    tone = np.ones((height, width, 3), np.float32) * (1 + 0.025 * noise)[..., None]
    land_tone = np.array((0.52, 0.67, 0.80), np.float32) * (1 + 0.07 * noise)[..., None]
    tone = tone * (1 - mask[..., None]) + land_tone * mask[..., None]
    coast = cv2.morphologyEx(mask, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8))
    coast = np.clip(coast * 1.2, 0, 1)[..., None]
    return tone * (1 - coast) + np.array((0.30, 0.43, 0.58), np.float32) * coast


def build_globe(art, data):
    every = GLOBE_TOP + GLOBE_BOTTOM
    box = bbox(every, 2)
    x0, y0, w, h = box
    original = cut(art, box)
    top, bottom = poly_mask(GLOBE_TOP, box), poly_mask(GLOBE_BOTTOM, box)
    light = np.where((np.arange(h)[:, None, None] + y0) < GLOBE_CENTER[1] + 12,
                     light_field(original, GLOBE_SEA_TOP, box),
                     light_field(original, GLOBE_SEA_BOTTOM, box))
    albedo = np.clip(original.astype(np.float32) / np.maximum(light, 1), 0.3, 1.35)
    seen = cv2.erode((np.maximum(top, bottom) > 200).astype(np.uint8), np.ones((3, 3), np.uint8))

    # textura do mundo: a frente vem da pintura, o resto do mapa desenhado
    far = far_side()
    th, tw = far.shape[:2]
    lon, lat = np.meshgrid(np.radians(np.arange(tw) * 360 / tw - 180),
                           np.radians(90 - np.arange(th) * 180 / th))
    up, side, depth = np.sin(lat), np.cos(lat) * np.sin(lon), np.cos(lat) * np.cos(lon)
    sx = up * math.sin(GLOBE_TILT) + side * math.cos(GLOBE_TILT)
    sy = -up * math.cos(GLOBE_TILT) + side * math.sin(GLOBE_TILT)
    mx = (GLOBE_CENTER[0] + sx * GLOBE_R - x0).astype(np.float32)
    my = (GLOBE_CENTER[1] + sy * GLOBE_R - y0).astype(np.float32)
    front = cv2.remap(albedo, mx, my, cv2.INTER_LINEAR)
    weight = cv2.remap(seen.astype(np.float32), mx, my, cv2.INTER_LINEAR)
    # à direita a pintura tem a sombra do meridiano: aproveita menos desse lado
    degrees = np.degrees(lon)
    limit = np.where(degrees > 0, 60, 74)
    weight *= (depth > 0) * np.clip((limit - np.abs(degrees)) / 20, 0, 1)
    weight = cv2.GaussianBlur(weight.astype(np.float32), (0, 0), 3)[..., None]
    world = (front * weight + far * (1 - weight)).astype(np.float32)

    k = SS
    gx, gy = np.meshgrid((np.arange(w * k) + 0.5) / k + x0, (np.arange(h * k) + 0.5) / k + y0)
    nx, ny = (gx - GLOBE_CENTER[0]) / GLOBE_R, (gy - GLOBE_CENTER[1]) / GLOBE_R
    nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
    up = np.clip(nx * math.sin(GLOBE_TILT) - ny * math.cos(GLOBE_TILT), -1, 1)
    side = nx * math.cos(GLOBE_TILT) + ny * math.sin(GLOBE_TILT)
    lon = np.degrees(np.arctan2(side, nz))
    row = ((90 - np.degrees(np.arcsin(up))) * th / 180).astype(np.float32)
    big_light = cv2.resize(light, (w * k, h * k), interpolation=cv2.INTER_LINEAR)
    alpha = cv2.GaussianBlur(np.maximum(top, bottom), (3, 3), 0)
    alpha = (alpha * (cv2.resize((np.hypot(nx, ny) < 0.975).astype(np.float32), (w, h),
                                 interpolation=cv2.INTER_AREA))).astype(np.uint8)

    frames = []
    wrapped = np.concatenate([world, world[:, :1]], axis=1)
    for i in range(GLOBE_FRAMES):
        if i in (0, GLOBE_FRAMES - 1):
            frame = original  # começa e termina exatamente na pintura
        else:
            turn = 360 * GLOBE_TURNS * (0.5 - 0.5 * math.cos(math.pi * i / (GLOBE_FRAMES - 1)))
            column = (((lon - turn + 180) % 360) * tw / 360).astype(np.float32)
            tone = cv2.remap(wrapped, column, row, cv2.INTER_LINEAR)
            frame = cv2.resize(np.clip(tone * big_light, 0, 255).astype(np.uint8), (w, h),
                               interpolation=cv2.INTER_AREA)
        frames.append(np.dstack([frame, alpha]))
    sheet = np.concatenate(frames, axis=1)
    save('globe-spin', sheet[..., :3], sheet[..., 3])
    data['globe'] = entry(box, frames=GLOBE_FRAMES)


# ---------- Baú aberto: recortado do desenho gerado, encaixado sobre a arte ----------
CHEST_ART = Path(__file__).resolve().parent / 'art' / 'chest-open.webp'
CHEST_PLATE = (420, 928, 384, 288)
# contorno do baú aberto, em pontos do desenho visto com 2000 px de largura
CHEST_OPEN = [
    (420 + x * 384 / 2000, 928 + y * 288 / 1493)
    for x, y in [(332, 520), (345, 425), (392, 340), (470, 290), (560, 272), (790, 245), (835, 215),
                 (1000, 207), (1100, 205), (1185, 245), (1182, 295), (1148, 390), (1108, 505),
                 (1048, 668), (1040, 742), (1305, 815), (1328, 848), (1325, 900), (1332, 1040),
                 (1335, 1155), (1248, 1188), (810, 1316), (738, 1298), (732, 1210), (640, 1178),
                 (470, 1130), (468, 880), (418, 835), (362, 735), (336, 625)]
]
# contorno do baú fechado na arte (some quando a tampa abre)
CHEST_CLOSED = crop_map(
    [(104, 442), (112, 335), (142, 262), (198, 218), (262, 205), (345, 205), (645, 148), (712, 130),
     (790, 135), (852, 180), (895, 258), (925, 335), (928, 420), (918, 705), (825, 728), (425, 852),
     (350, 838), (345, 760), (230, 710), (108, 692)],
    490, 1010, 5,
)
# o livro no chão fica na frente do baú
CHEST_FRONT = [(404, 1160), (470, 1140), (562, 1157), (570, 1192), (545, 1215), (500, 1218), (404, 1192)]


def build_chest(art, data):
    px, py, pw, ph = CHEST_PLATE
    base = cut(art, CHEST_PLATE)
    drawn = cv2.resize(cv2.imread(str(CHEST_ART)), (pw, ph), interpolation=cv2.INTER_AREA)
    shapes = np.maximum(poly_mask(CHEST_OPEN, CHEST_PLATE),
                        cv2.dilate(poly_mask(CHEST_CLOSED, CHEST_PLATE), np.ones((5, 5), np.uint8)))

    # o desenho volta com um leve deslocamento: alinha pelo que não mudou
    around = cv2.dilate(shapes, np.ones((9, 9), np.uint8)) == 0
    warp = np.eye(2, 3, dtype=np.float32)
    _, warp = cv2.findTransformECC(
        cv2.cvtColor(base, cv2.COLOR_BGR2GRAY), cv2.cvtColor(drawn, cv2.COLOR_BGR2GRAY), warp,
        cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6),
        around.astype(np.uint8), 5)
    drawn = cv2.warpAffine(drawn, warp, (pw, ph), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP,
                           borderMode=cv2.BORDER_REPLICATE)

    # acerta a cor pela faixa em volta do recorte, para a emenda não aparecer
    ring = (cv2.dilate(shapes, np.ones((15, 15), np.uint8)) > 0) & (shapes == 0)
    shift = np.median((base[ring].astype(np.float32) - drawn[ring].astype(np.float32)), axis=0)
    drawn = np.clip(drawn.astype(np.float32) + shift, 0, 255).astype(np.uint8)

    # a parede que reaparece onde estava a tampa tem de casar com a de redor: o desenho traz um halo
    # que terminaria num recorte com a forma da tampa antiga. A diferença medida em volta é levada
    # para dentro e somada só à parede (o baú desenhado fica como veio)
    opened = poly_mask(CHEST_OPEN, CHEST_PLATE)
    difference = base.astype(np.float32) - drawn.astype(np.float32)
    unknown = (cv2.dilate(np.maximum(shapes, opened), np.ones((3, 3), np.uint8)) > 0).astype(np.uint8)
    spread = np.dstack([cv2.inpaint(difference[..., c], unknown, 6, cv2.INPAINT_NS) for c in range(3)])
    spread = cv2.GaussianBlur(spread, (0, 0), 3)
    wall = cv2.GaussianBlur(((shapes > 0) & (opened < 90)).astype(np.float32), (3, 3), 0)[..., None]
    drawn = np.clip(drawn.astype(np.float32) + spread * wall, 0, 255).astype(np.uint8)

    alpha = cv2.GaussianBlur(shapes, (3, 3), 0)
    alpha[poly_mask(CHEST_FRONT, CHEST_PLATE) > 127] = 0
    ys, xs = np.nonzero(alpha)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    save('chest-open', drawn[y0:y1, x0:x1], alpha[y0:y1, x0:x1])
    data['chest'] = entry((int(px + x0), int(py + y0), int(x1 - x0), int(y1 - y0)))


# ---------- Placa de latão do botão "Novo Projeto": cópia da placa em branco da baia da esquerda ----------
PLAQUE = crop_map(
    [(184, 131), (980, 129), (992, 150), (1002, 184), (1024, 208), (1026, 292), (1002, 302),
     (988, 350), (972, 360), (190, 361), (172, 345), (164, 306), (142, 292), (142, 212),
     (166, 193), (176, 148)],
    640, 975, 6,
)


def build_plaque(art):
    box = bbox(PLAQUE, 1)
    x0, y0, w, h = box
    plate = cut(art, box)
    # a pintura tem uma pinta no meio da placa
    dot = np.zeros((h, w), np.uint8)
    cv2.circle(dot, (round(749.5 - x0), round(1013.5 - y0)), 4, 255, -1)
    plate = cv2.inpaint(plate, dot, 4, cv2.INPAINT_TELEA)
    big = (w * 3, h * 3)
    plate = cv2.resize(plate, big, interpolation=cv2.INTER_LANCZOS4)
    plate = cv2.addWeighted(plate, 1.35, cv2.GaussianBlur(plate, (0, 0), 2), -0.35, 0)
    alpha = cv2.resize(poly_mask(PLAQUE, box), big, interpolation=cv2.INTER_CUBIC)
    save('plaque', plate, alpha)


def preview(art, data, folder):
    """Quadros de conferência: cada movimento composto sobre a arte, ampliado."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)

    def over(base, name, e, matrix=None, clip=None, column=0):
        sprite = cv2.imread(str(OUT / f'{name}.webp'), cv2.IMREAD_UNCHANGED)
        sprite = sprite[:, column * e['w']:(column + 1) * e['w']]
        layer = np.zeros((*base.shape[:2], 4), np.uint8)
        layer[e['y']:e['y'] + e['h'], e['x']:e['x'] + e['w']] = sprite
        if matrix is not None:
            layer = cv2.warpAffine(layer, matrix, (base.shape[1], base.shape[0]), flags=cv2.INTER_LINEAR)
        a = layer[..., 3:].astype(np.float32) / 255
        if clip is not None:
            a *= clip[..., None]
        return (base * (1 - a) + layer[..., :3] * a).astype(np.uint8)

    def strip(name, images, region, k):
        x0, y0, x1, y1 = region
        tiles = [cv2.resize(i[y0:y1, x0:x1], None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC) for i in images]
        gap = np.full((tiles[0].shape[0], 6, 3), 255, np.uint8)
        row = [x for t in tiles for x in (t, gap)][:-1]
        cv2.imwrite(str(folder / f'{name}.png'), np.concatenate(row, axis=1))

    for group, region in (('herbs-left', (190, 430, 360, 670)), ('herbs-right', (2230, 400, 2490, 680))):
        shots = [art]
        for angle in (0, 4, -4):
            img = over(art, data[group]['plate']['name'], data[group]['plate'])
            for e in data[group]['bundles']:
                m = cv2.getRotationMatrix2D((e['pivotX'], e['pivotY']), angle, 1)
                img = over(img, e['name'], e, m)
            shots.append(img)
        strip(group, shots, region, 3)

    e = data['wheel']
    clip = np.zeros(art.shape[:2], np.float32)
    pts = [(e['x'] + x * e['w'], e['y'] + y * e['h']) for x, y in e['opening']]
    cv2.fillPoly(clip, [np.array(pts, np.int32)], 1.0)
    shots = [art]
    for angle in (0, 15, 30, 45):
        img = over(art, 'wheel-plate', e)
        img = over(img, 'wheel-spokes', e, cv2.getRotationMatrix2D(WHEEL_HUB, -angle, 1), clip)
        shots.append(over(img, 'wheel-top', e))
    strip('wheel', shots, (2270, 850, 2400, 990), 5)

    page = data['page']
    shots = [over(art, 'page-turn', page, column=n) for n in range(PAGE_FRAMES)]
    for part, chunk in enumerate((shots[0:4], shots[4:8], shots[8:12], shots[12:16])):
        strip(f'page-{part}', chunk, (2170, 930, 2450, 1070), 3)


def main():
    art = cv2.imread(str(ART))
    data = {}
    build_herbs(art, data)
    build_wheel(art, data)
    build_page(art, data)
    build_globe(art, data)
    build_chest(art, data)
    build_plaque(art)
    DATA.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')
    if '--preview' in sys.argv:
        preview(art, data, sys.argv[sys.argv.index('--preview') + 1])
    print('ok', OUT)


if __name__ == '__main__':
    main()
