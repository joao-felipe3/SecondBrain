"""Recorta o cavalete de descanso, com a sombra dele, da imagem de generate_easel.py.

Uso (na pasta Frontend):  python scripts/shop-scene/extract_easel.py

Lê art-source/scenes/Shop-cavalete-expandido.png (fora do Git) e grava public/imagens/Shop-cavalete.webp. Os contornos
abaixo foram medidos nessa imagem (2752×1536): refaça-os se ela for trocada, e também as medidas de RestEasel.vue.
"""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from generate_easel import PLATE, ROOM

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art-source' / 'scenes' / 'Shop-cavalete-expandido.png'
OUT = ROOT / 'public' / 'imagens' / 'Shop-cavalete.webp'

#: os contornos partem deste canto
ORIGIN = np.array([900, 620])
#: perna de trás, perna da frente, lousa com a perna direita e a prateleira, terceira perna
PARTS = [
    [(143, 64), (172, 56), (178, 75), (196, 400), (160, 738), (104, 750), (79, 727), (98, 540), (122, 290)],
    [(172, 72), (205, 52), (254, 49), (262, 112), (300, 560), (318, 640), (334, 824), (268, 837), (232, 812),
     (205, 480)],
    [(250, 49), (368, 50), (383, 62), (400, 50), (690, 38), (746, 42), (757, 125), (780, 330), (803, 522),
     (833, 537), (828, 575), (812, 582), (837, 755), (785, 764), (746, 745), (733, 620), (712, 617), (675, 628),
     (664, 598), (345, 637), (300, 618), (298, 570), (262, 120)],
    [(516, 610), (604, 604), (594, 690), (540, 700), (503, 682)],
]
#: vãos entre as pernas, por onde se vê a sala
GAPS = [
    [(194, 420), (213, 640), (222, 730), (163, 730), (178, 590)],
    [(330, 642), (420, 634), (424, 672), (502, 684), (540, 702), (596, 692), (606, 608), (660, 604), (672, 630),
     (728, 626), (742, 742), (640, 760), (338, 800)],
]
#: até onde a sombra vai, em px da imagem
SHADE = [(690, 850), (1060, 820), (1700, 1250), (1780, 1390), (1240, 1480), (500, 1440), (500, 1290)]
SHADE_RGB = (24, 12, 38)
BOX = (480, 650, 1780, 1480)


def disc(size):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))


def fill(shape, polygons, origin=0):
    mask = np.zeros(shape, 'uint8')
    for polygon in polygons:
        cv2.fillPoly(mask, [np.array(polygon) + origin], 255)
    return mask


def aligned_room(image):
    """O recorte original da sala, posto em cima da imagem gerada."""
    h, w = image.shape[:2]
    room = np.array(Image.open(ROOM).convert('RGB').crop(PLATE))[..., ::-1]
    room = cv2.resize(room, (w, h), interpolation=cv2.INTER_CUBIC)
    gray = [cv2.cvtColor(i, cv2.COLOR_BGR2GRAY).astype('float32') / 255 for i in (image, room)]
    outside = np.full((h, w), 255, 'uint8')
    outside[640:1480, 940:1780] = 0
    stop = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 80, 1e-6)
    _, warp = cv2.findTransformECC(*gray, np.eye(2, 3, dtype='float32'), cv2.MOTION_AFFINE, stop, outside, 5)
    flags = cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP
    return cv2.warpAffine(room, warp, (w, h), flags=flags, borderMode=cv2.BORDER_REPLICATE)


def easel_mask(image):
    shape = image.shape[:2]
    drawn = fill(shape, PARTS, ORIGIN)
    seed = np.full(shape, cv2.GC_BGD, 'uint8')
    seed[cv2.dilate(drawn, disc(15)) > 0] = cv2.GC_PR_BGD
    seed[drawn > 0] = cv2.GC_PR_FGD
    seed[cv2.erode(drawn, disc(15)) > 0] = cv2.GC_FGD
    area = np.s_[620:1500, 900:1800]
    part = seed[area].copy()
    cv2.grabCut(image[area], part, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
    cut = np.zeros(shape, 'uint8')
    cut[area] = np.where((part == cv2.GC_FGD) | (part == cv2.GC_PR_FGD), 255, 0)
    cut = cv2.morphologyEx(cv2.morphologyEx(cut, cv2.MORPH_CLOSE, disc(7)), cv2.MORPH_OPEN, disc(5))
    # o contorno a nanquim, que o recorte automático deixa de fora
    ink = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) < 78
    ink &= (cv2.dilate(drawn, disc(7)) > 0) & (cv2.dilate(cut, disc(13)) > 0)
    cut[ink | (cv2.erode(drawn, disc(3)) > 0)] = 255
    cut = cv2.morphologyEx(cv2.morphologyEx(cut, cv2.MORPH_CLOSE, disc(5)), cv2.MORPH_OPEN, disc(7))
    cut[fill(shape, GAPS, ORIGIN) > 0] = 0
    return cut


def shadow(image, room, cut):
    """Quanto a sala escureceu fora do cavalete."""
    def light(i):
        return cv2.GaussianBlur(cv2.cvtColor(i, cv2.COLOR_BGR2GRAY).astype('float32'), (0, 0), 4) + 4

    seen = (cv2.dilate(cut, disc(17)) == 0).astype('float32')
    darker = (1 - np.clip(light(image) / light(room), 0, 1)) * seen
    soft = cv2.GaussianBlur(darker, (0, 0), 9) / np.maximum(cv2.GaussianBlur(seen, (0, 0), 9), 1e-3)
    soft[:800] = 0
    reach = cv2.GaussianBlur(fill(cut.shape, [SHADE]).astype('float32') / 255, (0, 0), 28)
    fade = np.clip((np.arange(cut.shape[1]) - BOX[0]) / 110, 0, 1)
    return np.clip((soft - 0.07) * 1.12, 0, 0.62) * reach * fade


def main():
    image = cv2.imread(str(SOURCE))
    cut = easel_mask(image)
    solid = cv2.GaussianBlur(cut, (0, 0), 1.1).astype(float) / 255
    shade = (1 - solid) * shadow(image, aligned_room(image), cut)
    alpha = solid + shade
    color = image[..., ::-1] * solid[..., None] + np.array(SHADE_RGB) * shade[..., None]
    color /= np.maximum(alpha, 1e-3)[..., None]
    rgba = np.dstack([color, alpha * 255]).clip(0, 255).astype('uint8')
    Image.fromarray(rgba).crop(BOX).save(OUT, quality=90, method=6)
    print('ok', OUT.name, OUT.stat().st_size)


if __name__ == '__main__':
    main()
