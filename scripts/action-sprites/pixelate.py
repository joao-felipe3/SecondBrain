"""
Transforma os quadros renderizados em pixel art (direção de arte de 12/12/2026, ver Project/FASE-10-ARTE-DIRECAO.md).

    python scripts/action-sprites/pixelate.py <quadros> <saída> --body 64 --colors 28

`<quadros>` tem uma pasta por ação (ou uma por camada, cada uma com uma pasta por ação), como o `blender_render.py`
grava. Para o ator inteiro vale uma escala só (o corpo de pé fica com `--body` px de altura) e uma paleta só, tirada de
todos os quadros de todas as camadas: assim nada pisca de cor entre ações e o equipamento casa com o corpo.

Cada quadro é reduzido pela média (alfa pré-multiplicado, sem halo escuro), a transparência vira 0 ou 1, as cores vão
para a paleta sem pontilhado e ganha um contorno de 1 px por fora. Grava PNGs do mesmo nome em `<saída>` e copia os
`meta.json`.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ALPHA_CUT = 72  # baixo de propósito: com 128, peças finas (clava, lâmina) somem na redução
LYING = {"defeat", "hide", "gather"}  # ações em que o corpo não está de pé
OUTLINE = (24, 16, 22)


def action_dirs(root: Path) -> list[Path]:
    return sorted({png.parent for png in root.rglob("*.png")})


def standing_height(root: Path) -> int:
    """Mediana da altura do corpo nas ações de pé da camada base (ou do ator sem camadas)."""
    base = root / "base" if (root / "base").is_dir() else root
    heights = []
    for folder in action_dirs(base):
        if folder.name in LYING or folder.parent != base:
            continue
        for png in sorted(folder.glob("*.png")):
            box = Image.open(png).getchannel("A").point(lambda a: 255 if a >= 12 else 0).getbbox()
            if box:
                heights.append(box[3] - box[1])
    if not heights:
        raise SystemExit(f"erro: nenhum quadro de pé em {base}")
    return sorted(heights)[len(heights) // 2]


def shrink(image: Image.Image, side: int) -> Image.Image:
    small = image.convert("RGBa").resize((side, side), Image.Resampling.BOX).convert("RGBA")
    alpha = small.getchannel("A").point(lambda a: 255 if a >= ALPHA_CUT else 0)
    small.putalpha(alpha)
    return small


def load_palette(path: Path) -> Image.Image:
    """Paleta fixa do jogo (`palette.json`): todos os atores, a sala e os efeitos usam as mesmas cores."""
    colors = json.loads(path.read_text(encoding="utf-8"))["colors"]
    flat = [channel for hex_color in colors for channel in bytes.fromhex(hex_color)]
    image = Image.new("P", (1, 1))
    image.putpalette(flat + flat[:3] * (256 - len(colors)))
    return image


def to_lab(rgb: np.ndarray) -> np.ndarray:
    """sRGB (0-255) → CIE Lab, para medir distância de cor como o olho vê."""
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]])
    xyz /= np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], axis=-1)


def palette_colors(palette: Image.Image) -> np.ndarray:
    raw = palette.getpalette()[: 3 * 256]
    colors = np.array(raw, dtype=np.float32).reshape(-1, 3)
    return np.unique(colors, axis=0)


def to_palette(image: Image.Image, palette: Image.Image) -> Image.Image:
    """Leva cada cor visível para a cor da paleta mais próxima em Lab, sem pontilhado; a transparência fica como
    está. Funciona bem em imagens que já têm poucas cores (cada cor vira uma da paleta, sem manchas)."""
    rgba = np.asarray(image.convert("RGBA")).copy()
    solid = rgba[..., 3] > 0
    if not solid.any():
        return image
    choices = palette_colors(palette)
    choices_lab = to_lab(choices)
    seen, index = np.unique(rgba[solid][:, :3], axis=0, return_inverse=True)
    nearest = np.argmin(((to_lab(seen.astype(np.float32))[:, None, :] - choices_lab[None]) ** 2).sum(-1), axis=1)
    rgba[..., :3][solid] = choices[nearest][index.ravel()].astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def eye_marks(png: Path, args) -> list | None:
    """As marcas dos olhos do quadro `png`, se ele é da camada dos olhos e o render gravou as marcas."""
    if args.eyes_layer not in png.relative_to(args.frames).parts:
        return None
    meta = png.parent / "meta.json"
    eyes = json.loads(meta.read_text(encoding="utf-8")).get("eyes") if meta.is_file() else None
    index = int(png.stem.split("_")[-1]) - 1
    return eyes[index] if eyes and index < len(eyes) else None


def build_palette(images: list[Image.Image], colors: int) -> Image.Image:
    """Junta os pixels visíveis de todos os quadros numa tira e tira dela a paleta."""
    pixels = []
    for image in images:
        rgb, alpha = image.convert("RGB"), image.getchannel("A")
        flat = getattr(Image.Image, "get_flattened_data", Image.Image.getdata)
        pixels.extend(p for p, a in zip(flat(rgb), flat(alpha)) if a)
    if not pixels:
        raise SystemExit("erro: nenhum pixel visível para a paleta")
    strip = Image.new("RGB", (len(pixels), 1))
    strip.putdata(pixels)
    return strip.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def finish(image: Image.Image, palette: Image.Image, selout: bool = False, rim: float = 0.0) -> Image.Image:
    alpha = image.getchannel("A")
    flat = image.convert("RGB").quantize(palette=palette, dither=Image.Dither.NONE).convert("RGB")
    if not selout and not rim:
        ring = alpha.filter(ImageFilter.MaxFilter(3))
        out = Image.new("RGBA", image.size, (0, 0, 0, 0))
        out.paste(Image.new("RGBA", image.size, (*OUTLINE, 255)), mask=ring)
        out.paste(flat, mask=alpha)
        return out
    return stylize(np.asarray(flat, dtype=np.float32), np.asarray(alpha) > 0, selout, rim)


def shift(array: np.ndarray, dy: int, dx: int) -> np.ndarray:
    """`array` deslocado para que o pixel (y, x) traga o valor de (y + dy, x + dx)."""
    out = np.zeros_like(array)
    h, w = array.shape[:2]
    out[max(-dy, 0) : h - max(dy, 0), max(-dx, 0) : w - max(dx, 0)] = array[
        max(dy, 0) : h - max(-dy, 0), max(dx, 0) : w - max(-dx, 0)
    ]
    return out


def stylize(rgb: np.ndarray, solid: np.ndarray, selout: bool, rim: float) -> Image.Image:
    """Contorno colorido (um tom escuro e mais frio da cor vizinha, não preto) e luz de borda vinda de cima."""
    color = rgb.copy()
    if rim:
        # pixel visível com o vizinho de cima (ou de cima à esquerda) vazio: pega luz
        lit = solid & ~(shift(solid, -1, 0) & shift(solid, -1, -1))
        color[lit] = color[lit] * (1 - rim) + np.array([255, 240, 205]) * rim
    out = np.zeros((*solid.shape, 4), dtype=np.float32)
    out[solid, :3] = color[solid]
    out[solid, 3] = 255
    ring = np.zeros_like(solid)
    source = np.zeros_like(rgb)
    for dy, dx in ((1, 0), (0, -1), (0, 1), (-1, 0)):  # a cor vem de preferência de baixo, onde o corpo apoia
        near = shift(solid, dy, dx) & ~solid & ~ring
        source[near] = shift(rgb, dy, dx)[near]
        ring |= near
    if selout:
        dark = source * 0.38 + np.array([6, 4, 18])  # escurece e puxa para o frio
    else:
        dark = np.broadcast_to(np.array(OUTLINE, dtype=np.float32), source.shape)
    out[ring, :3] = dark[ring]
    out[ring, 3] = 255
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA")


EYE = (24, 20, 37, 255)
EYE_SHINE = (255, 255, 255, 255)
EYE_PULL = 0.4


def draw_eyes(image: Image.Image, marks: list, facing: float) -> Image.Image:
    """Olhos de pixel art no rosto: 2 px de altura, escuros, com um ponto de brilho no de cima quando o rosto está
    de frente. `marks` vem do render (u, v da câmera e quanto cada olho está à frente do meio da cabeça); o olho que
    está virado para trás, ou encoberto, não é desenhado."""
    out = image.copy()
    side = image.width
    if len(marks) == 2:  # as marcas vêm do aro de fora de cada lente: o olho fica um pouco para o meio
        mid = [(marks[0][i] + marks[1][i]) / 2 for i in (0, 1)]
        marks = [[m[0] + (mid[0] - m[0]) * EYE_PULL, m[1] + (mid[1] - m[1]) * EYE_PULL, m[2]] for m in marks]
    shown = [m for m in marks if m[2] > facing]
    for u, v, _ in shown:
        x, y = int(u * side), int((1 - v) * side)
        if not (0 <= x < side and 1 <= y < side - 1) or out.getpixel((x, y))[3] == 0:
            continue
        out.putpixel((x, y - 1), EYE)
        out.putpixel((x, y), EYE)
    if len(shown) == 2:  # de frente: um brilho no alto de um dos olhos dá vida ao olhar
        u, v, _ = max(shown, key=lambda m: m[2])
        x, y = int(u * side), int((1 - v) * side)
        if 0 <= x < side and 1 <= y < side and out.getpixel((x, y))[3]:
            out.putpixel((x, y - 1), EYE_SHINE)
    return out


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("frames", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--body", type=int, default=64, help="altura do corpo de pé, em px")
    parser.add_argument("--colors", type=int, default=28, help="cores da paleta do ator (sem o contorno)")
    parser.add_argument("--palette", type=Path, help="paleta fixa (palette.json); sem ela, uma paleta por ator")
    parser.add_argument("--selout", action="store_true", help="contorno na cor escura do vizinho, não preto")
    parser.add_argument("--rim", type=float, default=0.0, help="luz de borda vinda de cima (0 a 1)")
    parser.add_argument("--eyes", type=float, help="desenha os olhos (meta.json do render) quando o olho está esta "
                        "distância à frente do meio da cabeça, em metros")
    parser.add_argument("--eyes-layer", default="base", help="camada onde os olhos são desenhados")
    args = parser.parse_args()

    folders = action_dirs(args.frames)
    if not folders:
        raise SystemExit(f"erro: nenhum PNG em {args.frames}")
    source = Image.open(next(folders[0].glob("*.png"))).width
    # +2 px: o contorno não pode encostar na borda do quadro
    side = round(source * args.body / standing_height(args.frames)) + 2
    shrunk = {png: shrink(Image.open(png), side) for folder in folders for png in sorted(folder.glob("*.png"))}
    fixed = load_palette(args.palette) if args.palette else None
    # sempre agrupa as cores do ator primeiro; com a paleta fixa, cada grupo vira depois uma cor dela (sem manchas)
    palette = build_palette(list(shrunk.values()), args.colors)

    shutil.rmtree(args.out, ignore_errors=True)
    for png, image in shrunk.items():
        target = args.out / png.relative_to(args.frames)
        target.parent.mkdir(parents=True, exist_ok=True)
        done = finish(image, palette, args.selout, args.rim)
        # com a paleta fixa, o contorno e a luz de borda também caem nas cores dela
        done = to_palette(done, fixed) if fixed else done
        marks = eye_marks(png, args) if args.eyes is not None else None
        (draw_eyes(done, marks, args.eyes) if marks else done).save(target)
    for meta in args.frames.rglob("meta.json"):
        target = args.out / meta.relative_to(args.frames)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(meta, target)
    colors = f"paleta {args.palette.name}" if args.palette else f"{args.colors} cores"
    print(f"PIXEL quadro {side}px, corpo {args.body}px, {len(shrunk)} quadros, {colors}")
    print(f"SIDE {side}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
