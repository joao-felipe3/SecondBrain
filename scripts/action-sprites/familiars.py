"""
Familiares que acompanham o herói (Project/adr/020-phase-10-pixel-art-direction.md): junta os quadros do PixelLab em folhas.

    python scripts/action-sprites/familiars.py

Os originais ficam fora do git, em `assets-raw/pixellab/familiares/<nome>/<ação>/NN.png`. Aqui saem as bolhas que o modelo pôs
por conta própria, a lanterna do sapinho volta a ser a do desenho parado e o pulo do gato ganha altura. Grava em
`Frontend/public/sprites/familiars/`.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "familiares"
OUT = REPO / "Frontend" / "public" / "sprites" / "familiars"
SIZE = 72  # folga para a cauda do gato no alto do pulo
GROUND = 66  # a linha dos pés no quadro; o foguinho flutua acima dela
# ação: (quadros por segundo, repete?)
TIMING = {"idle": (6, True), "run": (12, True), "victory": (11, False)}
# o quadro 0 é o desenho parado. Nas ações presas a ele no fim, o último é igual ao primeiro e fica de fora da repetição
ORDER = {
    "gato": {"idle": [0, 0, 0, *range(1, 8)], "run": range(1, 9), "victory": range(11)},
    "foguinho": {"idle": range(8), "run": range(8), "victory": range(11)},
    "sapinho": {"idle": [0, 0, 0, *range(1, 8)], "run": range(8), "victory": range(11)},
    "livrinho": {"idle": [0, 0, *range(1, 8)], "run": range(8), "victory": range(11)},
}
FOLDER = {"gato": "gato", "foguinho": "fogo", "sapinho": "sapo", "livrinho": "livro"}
KEEP_SPARKS = {"foguinho"}  # as faíscas soltas são dele mesmo
LIFT = {("gato", "victory"): [0, 0, 1, 4, 7, 7, 4, 1, 0, 0, 0]}  # o gato mal saía do chão
WHITE_PUFF = {("livrinho", "idle"): 26}  # até esta linha, branco puro é bolha encostada na capa
EMPTY_TOP = {("livrinho", "victory"): 16}  # acima desta linha só há bolha
LANTERN = (13, 21, 21, 37)  # a lanterna no sapinho parado
FROG_FACE = (24, 22, 42, 36)


def largest(frame: np.ndarray) -> np.ndarray:
    labels, count = ndimage.label(frame[..., 3] > 127, np.ones((3, 3)))
    if count > 1:
        main = 1 + np.argmax(ndimage.sum(labels > 0, labels, range(1, count + 1)))
        frame[labels != main] = 0
    return frame


def hang_lantern(frame: np.ndarray, still: np.ndarray) -> np.ndarray:
    """Acha o quanto o rosto andou e põe a lanterna parada no mesmo lugar das costas."""
    left, top, right, bottom = FROG_FACE
    face = still[top:bottom, left:right].astype(int)
    misses = {
        (dx, dy): np.abs(frame[top + dy : bottom + dy, left + dx : right + dx].astype(int) - face).mean()
        for dx in range(-6, 9)
        for dy in range(-16, 4)
    }
    dx, dy = min(misses, key=misses.get)
    red, green = frame[..., 0].astype(int), frame[..., 1].astype(int)
    rows, cols = np.indices(red.shape)
    frog = ndimage.binary_dilation((green > red + 8) & (frame[..., 3] > 127), np.ones((3, 3)))
    frame[(cols < LANTERN[2] + 2 + dx) & (rows < LANTERN[3] - 2 + dy) & ~frog] = 0
    frame = largest(frame)
    x0, y0, x1, y1 = LANTERN
    piece = still[y0:y1, x0:x1]
    spot = frame[y0 + dy : y1 + dy, x0 + dx : x1 + dx]
    solid = piece[..., 3] > 127
    spot[solid] = piece[solid]
    return frame


def frames_of(name: str, action: str) -> list[Image.Image]:
    files = sorted((RAW / FOLDER[name] / action).glob("*.png"))
    if not files:
        sys.exit(f"erro: sem quadros em {RAW / FOLDER[name] / action} (veja o topo deste arquivo)")
    raw = [np.asarray(Image.open(file).convert("RGBA")).copy() for file in files]
    still, out = raw[0].copy(), []
    for k, frame in enumerate(raw):
        frame[frame[..., 3] < 128] = 0
        frame[: EMPTY_TOP.get((name, action), 0)] = 0
        above = frame[: WHITE_PUFF.get((name, action), 0)]
        above[above[..., :3].min(axis=-1) > 235] = 0
        if name not in KEEP_SPARKS:
            frame = largest(frame) if name != "sapinho" or action == "idle" else frame
        if name == "sapinho" and action != "idle" and 0 < k < len(raw) - 1:
            frame = hang_lantern(frame, still)
        side = frame.shape[0]
        # os de 56 px têm os pés na linha 52; o foguinho já veio erguido do chão
        feet = 52 if side == 56 else 59
        canvas = Image.new("RGBA", (SIZE, SIZE))
        lift = LIFT.get((name, action), [0] * len(raw))[k]
        canvas.paste(Image.fromarray(frame), ((SIZE - side) // 2, GROUND - feet - lift))
        out.append(canvas)
    return [out[k] for k in ORDER[name][action]]


def main() -> int:
    for name in ORDER:
        folder = OUT / name
        folder.mkdir(parents=True, exist_ok=True)
        actions = {}
        for action, (fps, loop) in TIMING.items():
            frames = frames_of(name, action)
            sheet = Image.new("RGBA", (SIZE * len(frames), SIZE))
            for k, frame in enumerate(frames):
                sheet.paste(frame, (k * SIZE, 0))
            sheet.save(folder / f"{action}.webp", "WEBP", lossless=True, quality=80, method=4)
            url = f"/sprites/familiars/{name}/{action}.webp"
            actions[action] = {"sheet": url, "frames": len(frames), "fps": fps, "loop": loop}
        left, top, right, _ = frames_of(name, "idle")[0].getbbox()
        anchor = {"x": (left + right) // 2, "y": GROUND, "width": right - left, "height": GROUND - top}
        manifest = {"version": 1, "actorId": f"familiars-{name}", "frameSize": SIZE, "layers": ["base"]}
        manifest |= {"actions": actions, "pixel": True, "anchor": anchor}
        (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print("FAMILIAR", name, anchor)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
