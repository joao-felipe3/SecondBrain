"""Recorta os pergaminhos da primeira pintura do Salão de Crônicas e os assa na sala (sem chamada ao Gemini).

Uso (na raiz do repositório), depois de chronicles_scene.py:
  python scripts/chronicles_parchments.py

Saem as duas folhas soltas (no celular são o fundo dos quadros) e a sala com as três já pregadas na parede,
atrás do atril e da escrivaninha (no computador o texto é escrito por cima delas).
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageFilter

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


SCENE = ROOT / 'Frontend' / 'public' / 'imagens' / 'Chronicles-expandido.webp'
MURAL = SCENE.with_name('Chronicles-mural.webp')
# onde cada folha fica na sala (2560x1440); as mesmas frações estão no CSS da página
# diário e mestre descem até o chão; o bardo acaba acima da escrivaninha
HUNG = [('folha', (575, 505, 1055, 1250)), ('folha', (1076, 505, 1584, 1250)), ('rolo', (1602, 515, 2058, 915))]
# móveis que ficam na frente das folhas
FRONT = [(292, 765, 600, 1345), (1895, 845, 2305, 1370)]
SLICES = {'folha': (68, 42, 78, 42), 'rolo': (50, 68, 62, 68)}  # cima, direita, baixo, esquerda


def stretch(sheet: Image.Image, size: tuple[int, int], slices: tuple[int, int, int, int]) -> Image.Image:
    """Aumenta a folha em nove pedaços: cantos e bordas guardam a proporção, o miolo estica."""
    top, right, bottom, left = slices
    k = 1.15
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
    lum = cv2.GaussianBlur(lum, (0, 0), 90)
    return np.clip(0.55 + 0.45 * lum / np.percentile(lum[500:1200, 500:2060], 85), 0.72, 1.05)


def furniture(scene: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Recorta o móvel da pintura para voltar a colá-lo na frente das folhas."""
    return cut(np.asarray(scene.crop(box).convert('RGB')), crop=False)


def mural() -> None:
    scene = Image.open(SCENE).convert('RGB')
    light = light_of(scene)
    out = scene.convert('RGBA')
    for name, (x0, y0, x1, y1) in HUNG:
        sheet = stretch(Image.open(OUT / f'{name}.webp').convert('RGBA'), (x1 - x0, y1 - y0), SLICES[name])
        shadow = Image.new('RGBA', scene.size)
        shadow.paste((25, 12, 20, 255), (x0 + 6, y0 + 16), sheet.getchannel('A').point(lambda a: a * 160 // 255))
        out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(12)))
        lit = np.asarray(sheet, np.float32).copy()
        lit[..., :3] *= light[y0:y1, x0:x1, None] * np.array([0.97, 0.95, 0.95], np.float32)
        out.alpha_composite(Image.fromarray(np.clip(lit, 0, 255).astype(np.uint8), 'RGBA'), (x0, y0))
    for box in FRONT:
        out.alpha_composite(furniture(scene, box), box[:2])
    out.convert('RGB').save(MURAL, quality=82, method=6)
    print(MURAL, MURAL.stat().st_size)


def main() -> None:
    source = Image.open(RAW).convert('RGB')
    scale = source.width / 2560
    OUT.mkdir(parents=True, exist_ok=True)
    for name, box in SHEETS.items():
        sheet = cut(np.array(source.crop(tuple(round(v * scale) for v in box))))
        out = OUT / f'{name}.webp'
        sheet.save(out, quality=90, method=6)
        print(out, sheet.size)
    mural()


if __name__ == '__main__':
    main()
