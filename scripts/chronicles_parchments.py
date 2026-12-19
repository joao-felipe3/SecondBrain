"""Recorta os pergaminhos da primeira pintura do Salão de Crônicas e os prega no quadro de avisos (sem Gemini).

Uso (na raiz do repositório), depois de chronicles_scene.py:
  python scripts/chronicles_parchments.py         # só prega as folhas na sala (as folhas soltas já estão no git)
  python scripts/chronicles_parchments.py --cut   # antes, recorta as folhas soltas de assets-raw

Saem as duas folhas soltas (no celular são o fundo dos quadros) e a sala com as três já pregadas no quadro,
com alfinetes e notinhas em branco (no computador o texto é escrito por cima delas).
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'assets-raw' / 'chronicles' / 'salao-com-pergaminhos.png'
OUT = ROOT / 'Frontend' / 'public' / 'imagens' / 'chronicles'
# caixas folgadas em volta de cada folha, na escala de 2560x1440
SHEETS = {
    'folha': (605, 505, 960, 950),
    'rolo': (975, 488, 1590, 945),
}


def cut(image: np.ndarray, crop: bool = True) -> Image.Image:
    """Separa a folha da parede: o contorno escuro fecha a figura; o resto sai pelo GrabCut."""
    bgr = cv2.cvtColor(image, cv2.COLOR_RGB2BGR)
    h, w = image.shape[:2]
    mask = np.zeros((h, w), np.uint8)
    cv2.grabCut(bgr, mask, (8, 8, w - 16, h - 16), np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_RECT)
    alpha = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    alpha = cv2.morphologyEx(alpha, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    # só a maior mancha, sem buracos
    contours, _ = cv2.findContours(alpha, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    alpha = np.zeros_like(alpha)
    cv2.drawContours(alpha, [max(contours, key=cv2.contourArea)], -1, 255, cv2.FILLED)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
    sheet = Image.fromarray(np.dstack([image, alpha]), 'RGBA')
    return sheet.crop(sheet.getbbox()) if crop else sheet


# a sala larga (2,4:1) sai de chronicles_scene.py; o palco 16:9 é o meio dela
SCENE = ROOT / 'assets-raw' / 'chronicles' / 'salao-largo.png'
MURAL = ROOT / 'Frontend' / 'public' / 'imagens' / 'Chronicles-mural.webp'
MURAL_SIZE = (4320, 1800)
# as coordenadas abaixo estão no palco 16:9 em 2560x1440: multiplica por K e desloca pela lateral extra
K = MURAL_SIZE[1] / 1440
OFF = (MURAL_SIZE[0] - round(2560 * K)) // 2
# onde cada folha fica no quadro (2560x1440); as mesmas frações estão no CSS da página
# três tamanhos, como cartazes de verdade: o diário é o mais alto, o bardo é um rolo mais baixo
HUNG = [('folha', (735, 372, 1083, 957)), ('folha', (1110, 382, 1458, 947)), ('rolo', (1485, 386, 1834, 811))]
# notinhas em branco sob o rolo, só para o quadro parecer usado
SLIPS = [(1527, 843, 56, 70), (1628, 851, 54, 68)]
SLICES = {'folha': (68, 42, 78, 42), 'rolo': (50, 68, 62, 68)}  # cima, direita, baixo, esquerda


def stretch(sheet: Image.Image, size: tuple[int, int], slices: tuple[int, int, int, int]) -> Image.Image:
    """Aumenta a folha em nove pedaços: cantos e bordas guardam a proporção, o miolo estica."""
    top, right, bottom, left = slices
    k = 1.29 * K
    width, height = size
    xs, ys = [0, left, sheet.width - right, sheet.width], [0, top, sheet.height - bottom, sheet.height]
    xd = [0, round(left * k), width - round(right * k), width]
    yd = [0, round(top * k), height - round(bottom * k), height]
    out = Image.new('RGBA', size)
    for i in range(3):
        for j in range(3):
            piece = sheet.crop((xs[i], ys[j], xs[i + 1], ys[j + 1]))
            out.paste(piece.resize((xd[i + 1] - xd[i], yd[j + 1] - yd[j]), Image.LANCZOS), (xd[i], yd[j]))
    return out


def light_of(scene: Image.Image) -> np.ndarray:
    """A luz da sala sobre a parede, borrada: as folhas escurecem longe das velas como as pedras."""
    lum = np.asarray(scene.convert('L'), np.float32)
    lum = cv2.GaussianBlur(lum, (0, 0), 101 * K)
    board = lum[round(362 * K) : round(945 * K), OFF + round(741 * K) : OFF + round(1829 * K)]
    return np.clip(0.6 + 0.4 * lum / np.percentile(board, 85), 0.8, 1.05)


def pin(out: Image.Image, x: int, y: int) -> None:
    """Um alfinete de latão com sombra: prende a folha ao quadro."""
    shadow = Image.new('RGBA', out.size)
    ImageDraw.Draw(shadow).ellipse((x - 8, y - 2, x + 12, y + 14), fill=(20, 10, 8, 150))
    out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(3)))
    draw = ImageDraw.Draw(out)
    draw.ellipse((x - 9, y - 9, x + 9, y + 9), fill=(58, 34, 18, 255))
    draw.ellipse((x - 7, y - 7, x + 7, y + 7), fill=(196, 150, 70, 255))
    draw.ellipse((x - 4, y - 5, x, y - 1), fill=(244, 222, 160, 255))


def drop_shadow(out: Image.Image, sheet: Image.Image, x: int, y: int) -> None:
    shadow = Image.new('RGBA', out.size)
    shadow.paste((20, 10, 8, 255), (x + 7, y + 14), sheet.getchannel('A').point(lambda a: a * 170 // 255))
    out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(10)))


def lit(sheet: Image.Image, light: np.ndarray, x: int, y: int) -> Image.Image:
    pixels = np.asarray(sheet, np.float32).copy()
    h, w = pixels.shape[:2]
    pixels[..., :3] *= light[y : y + h, x : x + w, None] * np.array([0.97, 0.95, 0.95], np.float32)
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8), 'RGBA')


def mural() -> None:
    scene = Image.open(SCENE).convert('RGB').resize(MURAL_SIZE, Image.LANCZOS)
    light = light_of(scene)
    out = scene.convert('RGBA')
    blank = Image.open(OUT / 'folha.webp').convert('RGBA')
    for x, y, w, h in SLIPS:
        x, y, w, h = (round(v * K) for v in (x, y, w, h))
        x += OFF
        slip = blank.resize((w, h), Image.LANCZOS)
        drop_shadow(out, slip, x, y)
        out.alpha_composite(lit(slip, light, x, y), (x, y))
        pin(out, x + w // 2, y + round(14 * K))
    for name, box in HUNG:
        x0, y0, x1, y1 = (round(v * K) for v in box)
        x0, x1 = x0 + OFF, x1 + OFF
        sheet = stretch(Image.open(OUT / f'{name}.webp').convert('RGBA'), (x1 - x0, y1 - y0), SLICES[name])
        drop_shadow(out, sheet, x0, y0)
        out.alpha_composite(lit(sheet, light, x0, y0), (x0, y0))
    out.convert('RGB').save(MURAL, quality=82, method=6)
    print(MURAL, MURAL.stat().st_size)


def cut_sheets() -> None:
    source = Image.open(RAW).convert('RGB')
    scale = source.width / 2560
    OUT.mkdir(parents=True, exist_ok=True)
    for name, box in SHEETS.items():
        sheet = cut(np.array(source.crop(tuple(round(v * scale) for v in box))))
        out = OUT / f'{name}.webp'
        sheet.save(out, quality=90, method=6)
        print(out, sheet.size)


if __name__ == '__main__':
    if '--cut' in sys.argv:
        cut_sheets()
    mural()
