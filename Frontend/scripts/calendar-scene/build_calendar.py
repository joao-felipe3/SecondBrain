"""Prepara a arte da Sala de Campanhas (/calendar).

Uso (na pasta Frontend):  python scripts/calendar-scene/build_calendar.py [--preview PASTA]

Entrada:  art-source/scenes/Calendar-expandido.png   (arte final, 5504x3072; fica fora do Git)
Saídas:   public/imagens/Calendar-expandido.webp  (3840 px de largura: o que a tela carrega)
          public/imagens/calendar/parchment.webp  (o pergaminho do quadro, com transparência, para o
                                                    código esticá-lo sem estragar cantos e pregos)
"""

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[2]
PNG = ROOT / 'art-source' / 'scenes' / 'Calendar-expandido.png'
WEBP = ROOT / 'public' / 'imagens' / 'Calendar-expandido.webp'
OUT = ROOT / 'public' / 'imagens' / 'calendar'
WIDTH = 3840

# recorte do pergaminho, em frações da imagem (com folga para o contorno escuro da borda rasgada)
PARCHMENT_BOX = (0.296, 0.316, 0.672, 0.723)


def build_background():
    source = Image.open(PNG).convert('RGB')
    height = round(WIDTH * source.height / source.width)
    image = source.resize((WIDTH, height), Image.LANCZOS)
    image.save(WEBP, quality=88, method=6)
    return image


def build_parchment(image):
    w, h = image.size
    x0, y0 = round(PARCHMENT_BOX[0] * w), round(PARCHMENT_BOX[1] * h)
    x1, y1 = round(PARCHMENT_BOX[2] * w), round(PARCHMENT_BOX[3] * h)
    rgb = np.asarray(image.crop((x0, y0, x1, y1)))
    luminance = rgb.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    light = ((luminance > 135) & (rgb[..., 0] > 200)).astype(np.uint8)

    # só o pergaminho (maior mancha clara); pregos e rachaduras escuras dentro dele são preenchidos
    count, labels, stats, _ = cv2.connectedComponentsWithStats(light)
    biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    paper = (labels == biggest).astype(np.uint8) * 255
    flood = paper.copy()
    cv2.floodFill(flood, np.zeros((paper.shape[0] + 2, paper.shape[1] + 2), np.uint8), (0, 0), 255)
    paper = paper | cv2.bitwise_not(flood)

    # os quatro pregos dos cantos abrem rombos na borda: fecha só ali, sem alisar a borda rasgada
    closed = cv2.morphologyEx(
        cv2.copyMakeBorder(paper, 60, 60, 60, 60, cv2.BORDER_CONSTANT, value=0),
        cv2.MORPH_CLOSE,
        cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (81, 81)),
    )[60:-60, 60:-60]
    ph, pw = paper.shape
    corner = 130
    for ys in (slice(0, corner), slice(ph - corner, ph)):
        for xs in (slice(0, corner), slice(pw - corner, pw)):
            paper[ys, xs] = closed[ys, xs]

    # o traço escuro da borda rasgada fica de fora da mancha clara: entra com uma folga
    solid = cv2.dilate(paper, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    alpha = cv2.GaussianBlur(solid, (0, 0), 1.2)
    OUT.mkdir(parents=True, exist_ok=True)
    rgba = np.dstack([rgb, alpha])
    Image.fromarray(rgba, 'RGBA').save(OUT / 'parchment.webp', quality=92, method=6)
    return rgb, alpha


def main():
    image = build_background()
    rgb, alpha = build_parchment(image)
    if '--preview' in sys.argv:
        folder = Path(sys.argv[sys.argv.index('--preview') + 1])
        folder.mkdir(parents=True, exist_ok=True)
        a = alpha.astype(np.float32)[..., None] / 255
        for name, bg in (('verde', (60, 200, 60)), ('branco', (255, 255, 255))):
            shown = (rgb * a + np.array(bg, np.float32) * (1 - a)).astype(np.uint8)
            Image.fromarray(shown).resize((shown.shape[1] // 2, shown.shape[0] // 2)).save(
                folder / f'parchment-{name}.png')
    print('ok', WEBP, OUT / 'parchment.webp')


if __name__ == '__main__':
    main()
