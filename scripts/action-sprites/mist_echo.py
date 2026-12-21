"""
Ecos da Névoa (Project/adr/020-phase-10-pixel-art-direction.md): os monstros já vencidos, em cinza-azulado, com as pernas se desfazendo.
Sai das folhas prontas de cada monstro, sem gastar gerações, e grava ao lado delas: `goblin-pl` vira `goblin-eco`.

    python scripts/action-sprites/mist_echo.py

O Cavaleiro Vazio não tem eco: é ele quem levanta a névoa.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

MONSTERS = Path(__file__).resolve().parents[2] / "Frontend" / "public" / "sprites" / "monsters"
ACTORS = [
    "goblin-pl", "slime-pl", "grolm-px", "golem-pl", "kobold-pl", "dorn-pl",
    "sapo-pl", "fogo-pl", "morga-pl", "armadura-pl", "livro-pl", "escriba-pl",
]  # fmt: skip
TONES = np.array([tuple(bytes.fromhex(tone)) for tone in ("202438", "363f5e", "5b698e", "8c9cbd", "c5d2e8", "f2f7fd")])
ALPHA = 225
MIST = 0.38  # a parte de baixo do corpo que se desfaz
REST = 0.35  # quanto sobra do monstro no fim da derrota
# pontilhado de 4 × 4: some pixel a pixel, sem criar meio-tom
DOTS = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16


def frames_of(folder: Path, action: dict, size: int) -> tuple[np.ndarray, int]:
    sheet = np.asarray(Image.open(folder / Path(action["sheet"]).name).convert("RGBA")).copy()
    return sheet, sheet.shape[1] // size


def light(rgba: np.ndarray) -> np.ndarray:
    return rgba[..., :3] @ np.array([0.3, 0.59, 0.11])


def echo(name: str) -> str:
    folder = MONSTERS / name
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    size, anchor = manifest["frameSize"], manifest["anchor"]
    idle, _ = frames_of(folder, manifest["actions"]["idle"], size)
    low, high = np.percentile(light(idle)[idle[..., 3] > 127], [2, 98])  # a mesma régua em todas as ações: não pisca

    rows, cols = np.indices((size, size))
    dots = DOTS[rows % 4, cols % 4]
    band = anchor["height"] * MIST
    body = np.clip((anchor["y"] - rows) / band, 0.05, 1)

    target = name.rsplit("-", 1)[0] + "-eco"
    out = MONSTERS / target
    out.mkdir(exist_ok=True)
    for action, spec in manifest["actions"].items():
        sheet, columns = frames_of(folder, spec, size)
        tone = (np.clip((light(sheet) - low) / (high - low), 0, 0.999) ** 0.9 * len(TONES)).astype(int)
        solid = sheet[..., 3] > 127
        for k in range(spec["frames"]):
            top, left = k // columns * size, k % columns * size
            left_over = 1 - (1 - REST) * k / (spec["frames"] - 1) if action == "defeat" else 1
            solid[top : top + size, left : left + size] &= body * left_over > dots
        rgba = np.dstack([TONES[tone], np.full(solid.shape, ALPHA)]) * solid[..., None]
        image = Image.fromarray(rgba.astype(np.uint8), "RGBA")
        image.save(out / Path(spec["sheet"]).name, "WEBP", lossless=True, quality=80, method=4)
        spec["sheet"] = spec["sheet"].replace(f"/{name}/", f"/{target}/")
    manifest["actorId"] = f"monsters-{target}"
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return target


if __name__ == "__main__":
    for actor in ACTORS:
        print(f"ECO {echo(actor)}")
