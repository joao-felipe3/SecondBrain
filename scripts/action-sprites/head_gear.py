"""
Peças rígidas de cabeça como camada do herói do PixelLab, sem gerar cada ação de novo.

    python scripts/action-sprites/head_gear.py

A peça nasce de um quadro parado editado no PixelLab (`edit_image_pixen`, 1 geração): aqui ela é recortada da aba para
cima e presa à cabeça em todos os quadros, com a posição e a inclinação medidas em cada um. O cabelo que sobraria dos lados da
copa sai do corpo na roupa `cabelo-baixo`, uma só para todas as peças. Os originais ficam fora do git, em
`assets-raw/pixellab/acessorios/`. Grava uma folha por ação, com os mesmos quadros do corpo, em
`Frontend/public/sprites/hero/pecas/<peça>/<roupa>/`.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "acessorios"
HERO = REPO / "Frontend" / "public" / "sprites" / "hero"
OUTFITS = ["aprendiz-pl", "escudeiro-pl"]
# peça: imagem editada e a primeira linha do quadro abaixo da aba
ITEMS = {"chapeu-explorador": ("chapeu-3.png", 45), "chapeu-pena": ("chapeu-5.png", 44)}
LOW_HAIR = "cabelo-baixo"
HAIR_LINE = 41  # o cabelo acima desta linha sai: a aba de todas as peças a cobre
HEAD = (54, 28, 84, 58)  # a cabeça no primeiro quadro parado do Aprendiz: cabelo, testa e óculos
ANGLES = range(-28, 29, 4)
MIRRORED = {"flee"}  # foge de frente para o outro lado
IN_FRONT = {"defend", "victory"}  # a espada ou a mão passam na frente da aba; no resto, ficam atrás


def frames_of(outfit: str, spec: dict, size: int) -> tuple[list[np.ndarray], int]:
    sheet = Image.open(HERO / outfit / Path(spec["sheet"]).name).convert("RGBA")
    columns = sheet.width // size
    cells = ((k % columns * size, k // columns * size) for k in range(spec["frames"]))
    return [np.asarray(sheet.crop((x, y, x + size, y + size))) for x, y in cells], columns


def premultiplied(rgba: np.ndarray) -> np.ndarray:
    """O vazio conta como uma cor própria, para o contorno do cabelo também guiar o encaixe."""
    solid = rgba[..., 3:] > 127
    return np.where(solid, rgba[..., :3], [255, 0, 255]).astype(np.int32)


def turned(piece: Image.Image, angle: float, center: tuple[float, float]) -> Image.Image:
    """Gira sem criar cores novas: amplia 8×, gira e volta, para as linhas não quebrarem."""
    if not angle:
        return piece
    big = piece.resize((piece.width * 8, piece.height * 8), Image.Resampling.NEAREST)
    big = big.rotate(angle, Image.Resampling.NEAREST, center=(center[0] * 8, center[1] * 8))
    return big.resize(piece.size, Image.Resampling.NEAREST)


def cut_item(dressed: Image.Image, bottom: int) -> Image.Image:
    item = np.asarray(dressed).copy()
    item[bottom:] = 0
    item[item[..., 3] < 128] = 0
    return Image.fromarray(item, "RGBA")


class HeadTracker:
    def __init__(self, idle: Image.Image):
        left, top, right, bottom = HEAD
        self.center = ((left + right) / 2, (top + bottom) / 2)
        self.views = {}
        for mirror in (False, True):
            view = idle.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror else idle
            middle = (view.width - self.center[0], self.center[1]) if mirror else self.center
            box = (view.width - right, top, view.width - left, bottom) if mirror else HEAD
            rows, cols = np.mgrid[box[1] : box[3], box[0] : box[2]]
            for angle in ANGLES:
                pixels = premultiplied(np.asarray(turned(view, angle, middle)))[rows, cols]
                self.views[mirror, angle] = (rows.ravel(), cols.ravel(), pixels.reshape(-1, 3), middle)

    def find(self, frame: np.ndarray, mirror: bool) -> tuple[int, int, int, float]:
        """Inclinação, deslocamento em x e y, e o quanto o encaixe errou."""
        pixels = np.pad(premultiplied(frame), ((40, 40), (40, 40), (0, 0)), constant_values=0)
        pixels[:40], pixels[-40:], pixels[:, :40], pixels[:, -40:] = ([255, 0, 255],) * 4

        def score(angle: int, dx: int, dy: int, step: int) -> float:
            rows, cols, want, _ = self.views[mirror, angle]
            got = pixels[rows[::step] + 40 + dy, cols[::step] + 40 + dx]
            return float(np.minimum(np.abs(got - want[::step]).sum(axis=-1), 240).mean())

        rough = sorted(
            (score(angle, dx, dy, 7), angle, dx, dy)
            for angle in ANGLES[1::3]
            for dx in range(-30, 31, 2)
            for dy in range(-8, 41, 2)
        )[:12]
        tries = {
            (angle + turn, dx + x, dy + y)
            for _, angle, dx, dy in rough
            for turn in (-4, 0, 4)
            for x in (-1, 0, 1)
            for y in (-1, 0, 1)
            if angle + turn in ANGLES
        }
        # entre encaixes quase iguais, o menos inclinado: evita o chapéu tremer
        best, angle, dx, dy = min((score(a, x, y, 1) + abs(a) * 0.15, a, x, y) for a, x, y in tries)
        return angle, dx, dy, best


class Wardrobe:
    """Os quadros de uma roupa, com o lugar da cabeça em cada um."""

    def __init__(self, outfit: str, tracker: HeadTracker, idle: Image.Image):
        self.outfit, self.tracker, self.idle = outfit, tracker, idle
        self.manifest = json.loads((HERO / outfit / "manifest.json").read_text(encoding="utf-8"))
        self.actions = {}
        for action, spec in self.manifest["actions"].items():
            frames, columns = frames_of(outfit, spec, self.manifest["frameSize"])
            found: dict[bytes, tuple] = {}
            for frame in frames:
                if frame.tobytes() not in found:
                    found[frame.tobytes()] = tracker.find(frame, action in MIRRORED)
            self.actions[action] = (frames, columns, [found[frame.tobytes()] for frame in frames])

    def moved(self, image: Image.Image, action: str, spot: tuple) -> np.ndarray:
        mirror = action in MIRRORED
        angle, dx, dy, _ = spot
        view = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirror else image
        out = Image.new("RGBA", view.size)
        out.paste(turned(view, angle, self.tracker.views[mirror, angle][3]), (dx, dy))
        return np.asarray(out).copy()

    def wear(self, piece: Image.Image, frame: np.ndarray, action: str, spot: tuple) -> np.ndarray:
        item = self.moved(piece, action, spot)
        if action not in IN_FRONT:
            return item
        other = np.abs(premultiplied(frame) - premultiplied(self.moved(self.idle, action, spot))).sum(axis=-1) > 150
        near = ndimage.binary_dilation(item[..., 3] > 0, np.ones((3, 3)))
        blade = ndimage.binary_opening((frame[..., 3] > 127) & other & near, np.ones((2, 2)))
        labels, count = ndimage.label(blade, np.ones((3, 3)))
        for k in range(1, count + 1):
            if (labels == k).sum() >= 14:
                item[labels == k] = 0
        return item

    def trim_hair(self, frame: np.ndarray, action: str, spot: tuple) -> np.ndarray:
        hair = np.asarray(self.idle).copy()
        hair[HAIR_LINE:] = 0
        area = ndimage.binary_dilation(self.moved(Image.fromarray(hair), action, spot)[..., 3] > 0, np.ones((3, 3)), 2)
        body = frame.copy()
        body[area & (frame[..., :3].max(axis=-1) < 80)] = 0  # só o cabelo e o contorno dele, nunca a mão ou a espada
        return body

    def save(self, name: str, draw) -> None:
        size, out = self.manifest["frameSize"], HERO / "pecas" / name / self.outfit
        out.mkdir(parents=True, exist_ok=True)
        manifest = json.loads(json.dumps(self.manifest))
        for action, (frames, columns, spots) in self.actions.items():
            sheet = Image.new("RGBA", (columns * size, -(-len(frames) // columns) * size))
            for k, (frame, spot) in enumerate(zip(frames, spots)):
                sheet.paste(Image.fromarray(draw(frame, action, spot)), (k % columns * size, k // columns * size))
            sheet.save(out / f"{action}.webp", "WEBP", lossless=True, quality=80, method=4)
            manifest["actions"][action]["sheet"] = f"/sprites/hero/pecas/{name}/{self.outfit}/{action}.webp"
        manifest["actorId"] = f"hero-{name}-{self.outfit}"
        if name == LOW_HAIR:
            # o corpo de cabelo baixo é o que veste os chapéus, como camada por cima
            manifest["gear"] = {
                f"cabeca-{item}": f"/sprites/hero/pecas/{item}/{self.outfit}/manifest.json" for item in ITEMS
            }
        (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    missing = [source for source, _ in ITEMS.values() if not (RAW / source).is_file()]
    if missing:
        sys.exit(f"erro: {', '.join(missing)} não encontrados em {RAW} (veja o topo deste arquivo)")
    idle = Image.open(HERO / OUTFITS[0] / "idle.webp").convert("RGBA").crop((0, 0, 136, 136))
    tracker = HeadTracker(idle)
    for outfit in OUTFITS:
        wardrobe = Wardrobe(outfit, tracker, idle)
        wardrobe.save(LOW_HAIR, wardrobe.trim_hair)
        for name, (source, bottom) in ITEMS.items():
            piece = cut_item(Image.open(RAW / source).convert("RGBA"), bottom)
            wardrobe.save(name, lambda frame, action, spot: wardrobe.wear(piece, frame, action, spot))
        print("PEÇAS", outfit, *ITEMS)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
