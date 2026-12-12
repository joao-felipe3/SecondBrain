"""
Grava no manifesto de um ator onde fica o corpo parado no quadro, para o palco escalar e apoiar os pés no chão.

    python scripts/action-sprites/bounds.py hero/aprendiz monsters/goblin ...

Grava `"anchor": {"x", "y", "width", "height"}` em pixels do quadro. `x` (meio do corpo) e `y` (linha dos pés) vêm
dos quadros de `idle`. `width` e `height` são a mediana dos quadros de todas as ações de pé (sem `defeat`, `hide` e
`gather`): o `idle` de alguns monstros é agachado, e medir só por ele faria o ator crescer ao se levantar. O palco usa a
altura para dar a cada ator o tamanho que quer na tela e prende `x, y` no chão. As outras ações (golpe, queda, vitória) podem
passar dessa caixa: o palco não corta o que sai dela.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

SPRITES = Path(__file__).resolve().parents[2] / "Frontend" / "public" / "sprites"
ALPHA_MIN = 12  # ignora o halo quase invisível do contorno


LYING = {"defeat", "hide", "gather"}  # ações em que o corpo não está de pé


def frame_boxes(sheet: Path, size: int) -> list[tuple[int, int, int, int]]:
    alpha = Image.open(sheet).convert("RGBA").getchannel("A").point(lambda a: 255 if a >= ALPHA_MIN else 0)
    boxes = []
    for i in range(alpha.width // size):
        found = alpha.crop((i * size, 0, (i + 1) * size, size)).getbbox()
        if found:
            boxes.append(found)
    return boxes


def median(values: list[int]) -> int:
    ordered = sorted(values)
    return ordered[len(ordered) // 2]


def standing_size(actor: str, size: int) -> tuple[int, int]:
    boxes = [
        box
        for sheet in sorted((SPRITES / actor).glob("*.webp"))
        if sheet.stem not in LYING
        for box in frame_boxes(sheet, size)
    ]
    return median([b[2] - b[0] for b in boxes]), median([b[3] - b[1] for b in boxes])


def idle_box(actor: str, size: int) -> tuple[int, int, int, int]:
    sheet = SPRITES / actor / "idle.webp"
    if not sheet.is_file():
        raise SystemExit(f"{actor}: falta idle.webp")
    box: list[int] | None = None
    for found in frame_boxes(sheet, size):
        box = list(found) if box is None else [
            min(box[0], found[0]), min(box[1], found[1]), max(box[2], found[2]), max(box[3], found[3])
        ]  # fmt: skip
    if box is None:
        raise SystemExit(f"{actor}: idle sem pixel visível")
    return box[0], box[1], box[2], box[3]


def main(actors: list[str]) -> int:
    if not actors:
        print(__doc__)
        return 2
    for actor in actors:
        actor = actor.strip("/")
        path = SPRITES / actor / "manifest.json"
        manifest = json.loads(path.read_text(encoding="utf-8"))
        manifest.pop("bounds", None)
        size = int(manifest["frameSize"])
        x0, _, x1, y1 = idle_box(actor, size)
        width, height = standing_size(actor, size)
        manifest["anchor"] = {"x": round((x0 + x1) / 2), "y": y1, "width": width, "height": height}
        path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"{actor:18} anchor {manifest['anchor']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
