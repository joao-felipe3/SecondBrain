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


def load_palette(path: Path, exclude: list[str] | None = None, extra: list[str] | None = None) -> Image.Image:
    """Paleta fixa do jogo (`palette.json`): todos os atores, a sala e os efeitos usam as mesmas cores. `exclude`
    tira cores que um ator não deve usar (ex.: os azuis frios num personagem de tons quentes); `extra` acrescenta os
    tons de material que a paleta não tem (o linho cru do herói)."""
    colors = [c for c in json.loads(path.read_text(encoding="utf-8"))["colors"] if c not in (exclude or [])] + (extra or [])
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


def keep_colors(source: Image.Image, done: Image.Image, keep: list[str], tolerance: float = 50.0) -> Image.Image:
    """Peças pequenas e chapadas (a lente dos óculos) somem no agrupamento de cores. O render pinta essas peças com
    uma cor marcadora que nada mais usa (`marcador:cor`, ex.: `ff00ff:c0cbdc`); onde o quadro reduzido ainda é
    dominado pela marcadora (distância em Lab abaixo de `tolerance`), entra a cor final."""
    if not keep:
        return done
    src = np.asarray(source.convert("RGBA"), dtype=np.float32)
    out = np.asarray(done.convert("RGBA")).copy()
    solid = (src[..., 3] > 0) & (out[..., 3] > 0)
    lab = to_lab(src[..., :3])
    for rule in keep:
        marker, _, final = rule.partition(":")
        color = np.array(list(bytes.fromhex(marker)), dtype=np.float32)
        near = solid & (np.sqrt(((lab - to_lab(color[None, None])) ** 2).sum(-1)) < tolerance)
        out[near, :3] = np.array(list(bytes.fromhex(final or marker)), dtype=np.uint8)
    return Image.fromarray(out, "RGBA")


def eye_marks(png: Path, args) -> list | None:
    """As marcas dos olhos do quadro `png`, se ele é da camada dos olhos e o render gravou as marcas."""
    if args.eyes_layer not in png.relative_to(args.frames).parts:
        return None
    meta = png.parent / "meta.json"
    eyes = json.loads(meta.read_text(encoding="utf-8")).get("eyes") if meta.is_file() else None
    index = int(png.stem.split("_")[-1]) - 1
    return eyes[index] if eyes and index < len(eyes) else None


class Heads:
    """A cabeça desenhada à mão (`head_pixel.py`): uma tira de direções e a âncora (o ponto que vai no pescoço)."""

    def __init__(self, path: Path):
        meta = json.loads(path.with_suffix(".json").read_text(encoding="utf-8"))
        strip = Image.open(path).convert("RGBA")
        self.yaws = meta["yaws"]
        width, height = meta["width"], meta["height"]
        # linhas da tira: `variants` quadros animados (chama que tremula) e, se houver, a linha `out` (apagada)
        self.variants, self.out = meta.get("variants", 1), meta.get("out")
        self.images = [
            [strip.crop((i * width, row * height, (i + 1) * width, (row + 1) * height)) for i in range(len(self.yaws))]
            for row in range(strip.height // height)
        ]
        self.anchor = meta.get("neck", meta["anchor"])

    def paste(self, image: Image.Image, mark: list, frame: int = 0) -> Image.Image:
        """Cola sobre o quadro a direção mais próxima do ângulo que o render gravou, com a âncora no pescoço."""
        u, v, yaw = mark[0], mark[1], mark[2] % 360
        index = min(range(len(self.yaws)), key=lambda i: min(abs(yaw - self.yaws[i]), 360 - abs(yaw - self.yaws[i])))
        dead = self.out is not None and len(mark) > 5 and mark[5]
        row = self.out if dead else frame % self.variants
        head, (ax, ay) = self.images[row][index], self.anchor
        # inclinada demais (deitado na derrota): gira a cabeça em passos de 90°, que em pixel art não deformam
        turns = round(mark[4] / 90) if len(mark) > 4 and abs(mark[4]) >= 45 else 0
        for _ in range(turns % 4):  # 90° no sentido anti-horário, levando junto a âncora
            ax, ay = ay, head.width - 1 - ax
            head = head.transpose(Image.Transpose.ROTATE_90)
        x = round(u * image.width) - ax
        y = round((1 - v) * image.height) - ay
        out = image.copy()
        out.alpha_composite(head, (x, y))
        return out

    def room(self, image: Image.Image) -> Image.Image:
        """Espaço em cima do quadro para a cabeça (a cabeça 3D encolhida não ocupa altura no render); o quadro
        continua quadrado, crescendo por igual dos lados."""
        extra = self.anchor[1] + 2
        out = Image.new("RGBA", (image.width + extra, image.height + extra), (0, 0, 0, 0))
        out.alpha_composite(image, (extra // 2, extra))
        return out


def head_mark(png: Path, args) -> list | None:
    """A marca da cabeça do quadro `png` (meta.json do render), só na camada base (ou em todo quadro, se o ator não
    tem camadas)."""
    layered = (args.frames / args.eyes_layer).is_dir()
    if layered and args.eyes_layer not in png.relative_to(args.frames).parts:
        return None
    meta = png.parent / "meta.json"
    heads = json.loads(meta.read_text(encoding="utf-8")).get("head") if meta.is_file() else None
    index = int(png.stem.split("_")[-1]) - 1
    return heads[index] if heads and index < len(heads) else None


def rgb_of(hex_color: str) -> tuple:
    return tuple(bytes.fromhex(hex_color))


def material_colors(small: Image.Image, ramps: list) -> np.ndarray:
    """Cor chapada por material: cada pixel reduzido cai no primeiro material cuja saturação ele tem (`maxSaturation`)
    e, dentro dele, no degrau do seu brilho (`steps`: [brilho mínimo, cor], do mais claro ao mais escuro). Assim o
    linho fica branco e a pele fica pele, em vez de a paleta juntar os dois no mesmo pêssego."""
    rgb = np.asarray(small.convert("RGB"), dtype=np.float32) / 255
    value = rgb.max(axis=2)
    saturation = np.where(value > 0, (value - rgb.min(axis=2)) / np.maximum(value, 1e-6), 0)
    out = np.zeros(rgb.shape, dtype=np.float32)
    free = np.ones(value.shape, dtype=bool)
    for ramp in ramps:
        inside = free & (saturation <= ramp.get("maxSaturation", 1.0)) & (value >= ramp.get("minValue", 0.0))
        left = inside.copy()
        for minimum, color in ramp["steps"]:
            step = left & (value >= minimum)
            out[step] = rgb_of(color)
            left &= ~step
        free &= ~inside
    return out


def inner_lines(source: Image.Image, side: int, threshold: float) -> np.ndarray:
    """Onde o render tem traço escuro (entre braço e túnica, cinto, cano da bota), o pixel reduzido vira linha; sem
    isso a média apaga as divisões."""
    pixels = np.asarray(source.convert("RGBA"), dtype=np.float32) / 255
    ink = (pixels[:, :, 3] > 0.5) & (pixels[:, :, :3].max(axis=2) < 0.3)
    mask = Image.fromarray((ink * 255).astype(np.uint8)).resize((side, side), Image.Resampling.BOX)
    return np.asarray(mask, dtype=np.float32) / 255 >= threshold


def despeckle(color: np.ndarray, solid: np.ndarray) -> np.ndarray:
    """Tira os pixels soltos: quem tem menos de 2 vizinhos da mesma cor vira a cor mais comum em volta."""
    out = color.copy()
    height, width = solid.shape
    for y, x in zip(*np.nonzero(solid)):
        around = [
            tuple(color[j, i])
            for j in range(max(0, y - 1), min(height, y + 2))
            for i in range(max(0, x - 1), min(width, x + 2))
            if (j, i) != (y, x) and solid[j, i]
        ]
        if around and around.count(tuple(color[y, x])) < 2:
            out[y, x] = max(set(around), key=around.count)
    return out


def by_material(image: Image.Image, source: Image.Image, config: dict, selout: bool, rim: float) -> Image.Image:
    solid = np.asarray(image.getchannel("A")) > 0
    flat = despeckle(material_colors(image, config["ramps"]), solid)
    lines = inner_lines(source, image.width, config.get("lines", 0.3)) & solid
    # a linha usa o tom escuro do próprio material (a cor do pixel escurecida e levada à paleta depois)
    flat[lines] = flat[lines] * 0.55
    return stylize(flat, solid, selout, rim)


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
    parser.add_argument("--colors", type=int, default=28, help="cores da paleta do ator, sem o contorno (0: direto na fixa)")
    parser.add_argument("--palette", type=Path, help="paleta fixa (palette.json); sem ela, uma paleta por ator")
    parser.add_argument("--keep", default="", help="cores exatas que não entram no agrupamento, separadas por vírgula")
    parser.add_argument("--exclude", default="", help="cores da paleta que este ator não usa, separadas por vírgula")
    parser.add_argument("--selout", action="store_true", help="contorno na cor escura do vizinho, não preto")
    parser.add_argument("--rim", type=float, default=0.0, help="luz de borda vinda de cima (0 a 1)")
    parser.add_argument("--eyes", type=float, help="desenha os olhos (meta.json do render) quando o olho está esta "
                        "distância à frente do meio da cabeça, em metros")
    parser.add_argument("--eyes-layer", default="base", help="camada onde os olhos (ou a cabeça) são desenhados")
    parser.add_argument("--materials", type=Path, help="cores chapadas por material (JSON), na camada base")
    parser.add_argument("--head", type=Path, help="cabeça desenhada à mão (PNG de head_pixel.py), colada no pescoço")
    args = parser.parse_args()

    folders = action_dirs(args.frames)
    if not folders:
        raise SystemExit(f"erro: nenhum PNG em {args.frames}")
    source = Image.open(next(folders[0].glob("*.png"))).width
    # +2 px: o contorno não pode encostar na borda do quadro
    side = round(source * args.body / standing_height(args.frames)) + 2
    shrunk = {png: shrink(Image.open(png), side) for folder in folders for png in sorted(folder.glob("*.png"))}
    materials = json.loads(args.materials.read_text(encoding="utf-8")) if args.materials else None
    own = [color for ramp in materials["ramps"] for _, color in ramp["steps"]] if materials else []
    fixed = load_palette(args.palette, [c for c in args.exclude.split(",") if c], own) if args.palette else None
    # sempre agrupa as cores do ator primeiro; com a paleta fixa, cada grupo vira depois uma cor dela (sem manchas)
    # `--colors 0`: sem agrupar, direto na paleta fixa (os materiais já saem do render nas cores dela, e o
    # agrupamento engoliria as peças pequenas, como o ferro do goblin no meio da pele)
    palette = build_palette(list(shrunk.values()), args.colors) if args.colors or not fixed else fixed

    heads = Heads(args.head) if args.head else None
    layered = (args.frames / args.eyes_layer).is_dir()
    shutil.rmtree(args.out, ignore_errors=True)
    for png, image in shrunk.items():
        target = args.out / png.relative_to(args.frames)
        target.parent.mkdir(parents=True, exist_ok=True)
        if materials and (not layered or args.eyes_layer in png.relative_to(args.frames).parts):
            done = by_material(image, Image.open(png), materials, args.selout, args.rim)
        else:
            done = finish(image, palette, args.selout, args.rim)
        # com a paleta fixa, o contorno e a luz de borda também caem nas cores dela
        done = to_palette(done, fixed) if fixed else done
        done = keep_colors(image, done, [c for c in args.keep.split(",") if c])
        marks = eye_marks(png, args) if args.eyes is not None else None
        done = draw_eyes(done, marks, args.eyes) if marks else done
        mark = head_mark(png, args) if heads else None
        if heads:  # todas as camadas crescem igual, para continuarem alinhadas
            done = heads.room(done)
            extra = heads.anchor[1] + 2
            mark = [mark[0] * (done.width - extra) / done.width + (extra // 2) / done.width,
                    mark[1] * (done.height - extra) / done.height, *mark[2:]] if mark else None
        (heads.paste(done, mark, int(png.stem.split("_")[-1]) - 1) if mark else done).save(target)
    for meta in args.frames.rglob("meta.json"):
        target = args.out / meta.relative_to(args.frames)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(meta, target)
    colors = f"paleta {args.palette.name}" if args.palette else f"{args.colors} cores"
    print(f"PIXEL quadro {side}px, corpo {args.body}px, {len(shrunk)} quadros, {colors}")
    print(f"SIDE {side + (heads.anchor[1] + 2 if heads else 0)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
