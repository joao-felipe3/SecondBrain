"""Separa os lampiões pintados por generate_lanterns.py em camadas que o Saguão anima (GuildSpiralStairPortal.vue).

Uso (na pasta Frontend):  python scripts/hall-stair-lanterns/build_lanterns.py

Lê de art-source/scenes/ (fora do Git) a escada com os lampiões apagados e acesos, e grava em public/imagens/:
  Caracol-ferragens.webp   correias, ganchos, suporte e sombras: fica parado em cima da pintura
  Caracol-lampioes.webp    só os lampiões, um por coluna: apagados em cima, acesos embaixo
  Caracol-luzes.webp       a madeira e a pedra em volta de cada um, um por coluna, acesas do chão para o alto
Do que o Gemini devolveu só entra o que mudou; o resto continua sendo a pintura do Saguão. Atrás de cada lampião a
pintura é refeita, com a mesma sombra ou luz de volta, porque ele balança. Imprime as medidas que o componente usa.
"""

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public' / 'imagens'
SCENES = ROOT / 'art-source' / 'scenes'
#: o pedaço do Saguão que foi pintado, em px da arte de 5056×3392 (calibrado contra a própria pintura)
PLATE = (3780, 1261.23, 800, 1192.45)
SIZE = (1696, 2528)
#: px da imagem gerada para cada px da arte
K = SIZE[0] / PLATE[2]
#: até onde vão as ferragens e as sombras (x, y, largura, altura em px da arte)
FIXED = (4072, 1322, 338, 1132)
#: célula de um lampião na folha, o ponto onde ele gira dentro dela, e px da folha por px da arte
CELL, PIVOT, SHARP = (136, 180), (68, 14), 1.5
#: lado do quadrado de luz em volta de cada chama, em px da arte
LIGHT = 560
#: a luz pintada morre logo ao lado da chama; a madeira recebe esta a mais, que alcança uns REACH px da imagem gerada
GLOW, REACH = 0.5, 300
#: contorno da escada, em px da arte: a pedra iluminada da parede ao lado tem quase a cor da madeira
STAIRS = [
    (4240, 1262), (4640, 1262), (4628, 1540), (4585, 1625), (4500, 1690), (4450, 1750), (4400, 1815), (4340, 1835),
    (4340, 2070), (4390, 2138), (4480, 2212), (4592, 2286), (4596, 2340), (4545, 2352), (4548, 2460), (4230, 2460),
    (4160, 2425), (4104, 2350), (4103, 2282), (4125, 2258), (4068, 2228), (4070, 1880), (4082, 1785), (4150, 1688),
    (4232, 1602),
]
#: a passagem da Biblioteca, que tem a porta por cima: fica à esquerda deste x, abaixo deste y (px da imagem gerada)
DOOR = (598, 700)

#: do chão para o alto: a argola onde o lampião gira, a chama e o contorno por fora do traço (px da imagem gerada,
#: medidos com grade)
LANTERNS = {
    'frente': {
        'pivot': (1141, 2081),
        'flame': (1121, 2277),
        'shape': [
            (1117, 2108), (1115, 2097), (1115, 2082), (1119, 2074), (1128, 2071), (1140, 2071), (1147, 2075),
            (1152, 2090), (1156, 2102), (1162, 2104), (1177, 2117), (1200, 2135), (1227, 2157), (1245, 2171),
            (1252, 2173), (1254, 2178), (1254, 2188), (1250, 2193), (1245, 2195), (1244, 2263), (1243, 2313),
            (1243, 2351), (1251, 2354), (1253, 2362), (1252, 2372), (1245, 2375), (1217, 2390), (1183, 2407),
            (1145, 2423), (1110, 2410), (1067, 2393), (1033, 2380), (1027, 2377), (1022, 2368), (1021, 2358),
            (1025, 2352), (1034, 2351), (1032, 2280), (1030, 2199), (1023, 2196), (1020, 2188), (1021, 2177),
            (1026, 2172), (1037, 2170), (1053, 2157), (1083, 2133), (1107, 2115),
        ],
    },
    'meio': {
        'pivot': (853, 1858),
        'flame': (876, 2048),
        'shape': [
            (831, 1881), (831, 1868), (835, 1855), (843, 1847), (852, 1845), (862, 1847), (867, 1853), (871, 1870),
            (874, 1878), (880, 1882), (893, 1893), (920, 1913), (940, 1930), (953, 1943), (963, 1949), (971, 1949),
            (973, 1953), (973, 1967), (967, 1969), (961, 1972), (961, 2043), (960, 2093), (959, 2125), (968, 2129),
            (975, 2142), (973, 2149), (967, 2153), (920, 2170), (880, 2183), (847, 2193), (833, 2188), (787, 2163),
            (753, 2152), (744, 2148), (742, 2140), (743, 2133), (750, 2128), (754, 2127), (752, 2060), (750, 1993),
            (749, 1971), (743, 1967), (740, 1960), (741, 1948), (747, 1943), (758, 1938), (777, 1920), (800, 1900),
            (820, 1885),
        ],
    },
    'volta': {
        'pivot': (850, 1068),
        'flame': (839, 1190),
        'shape': [
            (835, 1083), (832, 1076), (831, 1070), (834, 1061), (839, 1057), (846, 1056), (852, 1057), (856, 1061),
            (857, 1072), (857, 1080), (866, 1086), (869, 1088), (890, 1106), (912, 1124), (924, 1133), (931, 1136),
            (933, 1141), (932, 1151), (928, 1153), (923, 1152), (922, 1185), (922, 1210), (923, 1240), (925, 1268),
            (932, 1270), (933, 1275), (932, 1284), (927, 1285), (890, 1291), (848, 1298), (835, 1296), (790, 1288),
            (772, 1285), (768, 1282), (767, 1276), (768, 1270), (775, 1268), (774, 1210), (773, 1151), (768, 1149),
            (764, 1146), (764, 1137), (766, 1133), (775, 1130), (800, 1111), (822, 1094),
        ],
    },
    'coluna': {
        'pivot': (789, 331),
        'flame': (772, 517),
        'shape': [
            (765, 350), (762, 338), (759, 328), (761, 319), (767, 311), (776, 307), (785, 306), (795, 309), (801, 314),
            (803, 322), (806, 333), (811, 337), (809, 349), (816, 353), (835, 368), (862, 390), (895, 415), (908, 427),
            (914, 433), (915, 446), (911, 454), (901, 456), (901, 511), (902, 565), (902, 629), (915, 630), (917, 636),
            (915, 654), (873, 660), (819, 669), (784, 674), (724, 665), (670, 656), (664, 653), (663, 638), (665, 630),
            (676, 629), (675, 565), (673, 497), (672, 452), (660, 449), (657, 443), (656, 430), (660, 423), (673, 419),
            (700, 400), (724, 380), (749, 361),
        ],
    },
}


def disc(size):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))


def grow(mask, size):
    return cv2.dilate(mask.astype('uint8'), disc(size)) > 0


def blur(image, sigma):
    return cv2.GaussianBlur(image.astype('float32'), (0, 0), sigma)


def ramp(values, low, high):
    t = np.clip((values - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def lab(image):
    return cv2.cvtColor(np.clip(image / 255, 0, 1).astype('float32'), cv2.COLOR_BGR2LAB)


def distance(a, b, sigma):
    """Diferença de cor (Lab) entre duas imagens, sem o ruído do traço."""
    return np.linalg.norm(blur(lab(a) - lab(b), sigma), axis=2)


def load(name):
    image = cv2.imread(str(SCENES / name))
    if image is None:
        sys.exit(f'falta {SCENES / name}: gere com generate_lanterns.py')
    return image.astype('float32')


def painting():
    """A pintura do Saguão no mesmo quadro e tamanho das imagens geradas."""
    x, y, w, h = PLATE
    a, b = w / SIZE[0], h / SIZE[1]
    grid = np.float32([[a, 0, x + a / 2 - 0.5], [0, b, y + b / 2 - 0.5]])
    hall = cv2.imread(str(ART / 'Entrada-expandida.webp')).astype('float32')
    return cv2.warpAffine(hall, grid, SIZE, flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP)


def same_colors(image, base, untouched):
    """O Gemini devolve a cena com um leve desvio de cor: acerta pelo que ele não mudou."""
    ours, theirs = (blur(i, 4)[untouched][::50] for i in (base, image))
    fit = np.linalg.lstsq(np.c_[theirs, np.ones(len(theirs))], ours, rcond=None)[0]
    return np.clip(image @ fit[:3] + fit[3], 0, 255).astype('float32')


def cut(shape, off):
    """A silhueta do lampião: o contorno medido, ajustado ao traço a nanquim que o cerca."""
    drawn = np.zeros(off.shape[:2], 'uint8')
    cv2.fillPoly(drawn, [np.array(shape)], 255)
    ink = (cv2.cvtColor(off.astype('uint8'), cv2.COLOR_BGR2GRAY) < 46) & (drawn > 0)
    mask = np.where((cv2.erode(drawn, disc(11)) > 0) | ink, 255, 0).astype('uint8')
    mask = cv2.morphologyEx(cv2.morphologyEx(mask, cv2.MORPH_CLOSE, disc(5)), cv2.MORPH_OPEN, disc(7))
    mask = np.where(blur(mask, 1.6) > 127, 255, 0).astype('uint8')
    _, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    return labels == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])


def spread(values, known):
    """Estende para dentro de um buraco o que há em volta dele, do mais perto para o mais longe."""
    known = known.astype('float32')
    filled, weight = values * known[..., None], known
    for sigma in (4, 8, 16, 32, 64, 128):
        near = blur(known, sigma)
        guess = blur(values * known[..., None], sigma) / np.maximum(near, 1e-6)[..., None]
        take = np.clip(near * 8, 0, 1) * (1 - weight)
        filled, weight = filled + guess * take[..., None], weight + take
    return filled / np.maximum(weight, 1e-6)[..., None]


def near_pivots(radius, below):
    """Em volta de cada argola, até `below` px abaixo dela."""
    rows, columns = np.mgrid[: SIZE[1], : SIZE[0]]
    points = [lantern['pivot'] for lantern in LANTERNS.values()]
    return np.any([(np.hypot(columns - x, rows - y) < radius) & (rows < y + below) for x, y in points], axis=0)


def behind(image, base, bodies):
    """A cena sem os lampiões: a pintura original, com a sombra (ou a luz) que `image` tem em volta de cada um."""
    hole = grow(np.any(list(bodies.values()), axis=0), 13)
    known = ~hole & ~near_pivots(62, 62)
    shade = np.log((blur(image, 5) + 12) / (blur(base, 5) + 12))
    # quem está colado na chama vem claro demais para continuar por trás do lampião
    shade = np.minimum(shade, np.percentile(shade[known & grow(hole, 41)], 90, axis=0))
    empty = np.clip(base * np.exp(blur(spread(shade, known), 4)), 0, 255)
    # as argolas ficam paradas: a do lampião gira por cima da que está pintada aqui
    fill = blur(hole & ~near_pivots(46, 18), 1.2)[..., None]
    return image * (1 - fill) + empty * fill


def crop(image, box, scale=1.0):
    """Recorta em px da arte. A imagem gerada tem o dobro da resolução: desfoca antes, para não serrilhar."""
    x, y, w, h = box
    size = (round(w * scale), round(h * scale))
    a, b = K / scale, SIZE[1] / PLATE[3] / scale
    grid = np.float32([[a, 0, (x - PLATE[0]) * K + a / 2 - 0.5], [0, b, (y - PLATE[1]) * b * scale + b / 2 - 0.5]])
    return cv2.warpAffine(blur(image, 0.42 * a), grid, size, flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)


def save(name, color, alpha, quality):
    alpha = np.where(alpha < 0.012, 0, alpha)
    out = np.dstack([color[..., ::-1], alpha * 255]).clip(0, 255).round().astype('uint8')
    Image.fromarray(out).save(ART / name, quality=quality, alpha_quality=90, method=6)
    print(f'{name}: {out.shape[1]}×{out.shape[0]}, {(ART / name).stat().st_size / 1024:.0f} KB')


def inside(box):
    """Some aos poucos na beira da caixa, para nada terminar num corte reto."""
    rows, columns = np.mgrid[: SIZE[1], : SIZE[0]]
    x, y, w, h = ((box[0] - PLATE[0]) * K, (box[1] - PLATE[1]) * K, box[2] * K, box[3] * K)
    x, y, right, bottom = max(x, 0), max(y, 0), min(x + w, SIZE[0]), min(y + h, SIZE[1])
    return ramp(np.minimum.reduce([columns - x, right - columns, rows - y, bottom - rows]), 4, 44)


def art(point):
    return PLATE[0] + point[0] / K, PLATE[1] + point[1] / K


def build_fixed(still, base):
    """O que não se mexe, e a cena que sobra com os lampiões tirados."""
    change = ramp(blur(grow(distance(still, base, 3) > 5, 15), 6), 0.1, 0.9)
    save('Caracol-ferragens.webp', crop(still, FIXED), crop(change * inside(FIXED), FIXED), 88)
    return still * change[..., None] + base * (1 - change[..., None])


def wood(image):
    """1 na madeira da escada, 0 na pedra e no ferro, que são menos vermelhos."""
    stairs = np.zeros(image.shape[:2], 'uint8')
    cv2.fillPoly(stairs, [np.array([((x - PLATE[0]) * K, (y - PLATE[1]) * K) for x, y in STAIRS], 'int32')], 1)
    blue, _, red = cv2.split(blur(image, 2))
    return ramp((red - blue) / (red + 1), 0.47, 0.6) * blur(stairs, 3)


def warm(image):
    """Clareia multiplicando, para os veios e o traço continuarem, sem estourar o branco."""
    return 255 * (1 - np.exp(-((np.maximum(image, 0) * np.array([1.5, 2.15, 2.75]) / 210) ** 1.5)))


def build_light(glowing, scene, base):
    """A luz de cada chama, uma por coluna. Cada uma já traz a dos lampiões de baixo: empilhadas, dão a escada acesa."""
    rows, columns = np.mgrid[: SIZE[1], : SIZE[0]]
    flames = [lantern['flame'] for lantern in LANTERNS.values()]
    squared = np.array([(columns - x) ** 2 + (rows - y) ** 2 for x, y in flames])
    near = 1 / (squared + 90.0**2) ** 2
    share = near / near.sum(axis=0)
    fall = GLOW / (1 + squared / REACH**2) ** 1.5
    # a correia que abraça o corrimão é de ferro, mesmo com a madeira da pintura por baixo
    timber = np.minimum(wood(base), wood(scene))
    clear = ramp(np.maximum(columns - DOOR[0], DOOR[1] - rows), 0, 30)
    sheet, below, dark = [], scene, np.ones(clear.shape)
    for i, flame in enumerate(flames):
        painted = scene + (glowing - scene) * share[: i + 1].sum(axis=0)[..., None]
        dark = dark * (1 - fall[i])
        color = painted + (warm(painted) - painted) * (timber * (1 - dark))[..., None]
        x, y = art(flame)
        box = (x - LIGHT / 2, y - LIGHT / 2, LIGHT, LIGHT)
        alpha = ramp(blur(ramp(distance(color, below, 5), 1.5, 6), 8), 0.05, 0.95) * inside(box) * clear
        sheet.append(np.dstack([crop(color, box), crop(alpha, box)]))
        below = color
    sheet = np.hstack(sheet)
    save('Caracol-luzes.webp', sheet[..., :3], sheet[..., 3], 80)


def build_lanterns(off, lit, bodies):
    rows = []
    for image in (off, lit):
        row = []
        for name, lantern in LANTERNS.items():
            x, y = art(lantern['pivot'])
            box = (x - PIVOT[0], y - PIVOT[1], *CELL)
            # a cor do traço continua por fora do recorte, para a borda suave não trazer a parede junto
            inner = cv2.erode(bodies[name].astype('uint8'), disc(5)) > 0
            color = np.where(inner[..., None], image, spread(image, inner))
            row.append(np.dstack([crop(color, box, SHARP), crop(blur(bodies[name], 0.8), box, SHARP)]))
        rows.append(np.hstack(row))
    sheet = np.vstack(rows)
    save('Caracol-lampioes.webp', sheet[..., :3], sheet[..., 3], 90)


def main():
    base = painting()
    off, lit = load('Caracol-apagado-expandido.png'), load('Caracol-aceso-expandido.png')
    untouched = np.zeros(off.shape[:2], bool)
    untouched[40:2480, 610:1660] = True
    untouched[100:, 600:1400] = False
    off, lit = (same_colors(image, base, untouched) for image in (off, lit))
    bodies = {name: cut(lantern['shape'], off) for name, lantern in LANTERNS.items()}

    scene = build_fixed(behind(off, base, bodies), base)
    build_light(behind(lit, base, bodies), scene, base)
    build_lanterns(off, lit, bodies)
    for name, lantern in LANTERNS.items():
        (px, py), (fx, fy) = art(lantern['pivot']), art(lantern['flame'])
        print(f'{name}: gira em {px:.1f}, {py:.1f}; chama em {fx:.1f}, {fy:.1f}')


if __name__ == '__main__':
    main()
