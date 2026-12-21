"""
Efeitos dos momentos do foco (Project/adr/020-phase-10-pixel-art-direction.md): o Fluxo, "o escudo segurou", o crítico e a Abertura Relâmpago.
Feitos no `vfx_workbench` do PixelLab, que é grátis para assinantes, e salvos em "My effects" como
"SecondBrain - Fluxo (foco)" e "SecondBrain - O escudo segurou (foco)".

    python scripts/action-sprites/focus_moments.py

Lê as folhas e o JSON exportados de `assets-raw/pixellab/vfx-foco/` (fora do git), põe a origem do efeito no centro de
um quadro quadrado, para a tela poder pôr o centro do quadro no herói, leva as cores à paleta do jogo e grava em
`Frontend/public/sprites/vfx/`: `fluxo.webp` e `escudo.webp` (tiras de quadros quadrados) e as medidas no `vfx.json`.
Rode depois do `vfx_pixel.py`, que reescreve o `vfx.json` mantendo o que já existe.
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

from pixelate import load_palette, to_palette

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "vfx-foco"
OUT = REPO / "Frontend" / "public" / "sprites" / "vfx"
# nome: (origem do efeito no quadro original, quadros finais que se apagam aos poucos)
EFFECTS = {
    "fluxo": ((28, 49), 0),
    "escudo": ((20, 29), 4),
    "critico": ((31, 27), 0),
    "abertura": ((44, 124), 0),
}


def strip(name: str, origin: tuple[int, int], fade: int) -> tuple[Image.Image, int, int, int]:
    sheet = Image.open(RAW / f"{name}.png").convert("RGBA")
    meta = json.loads((RAW / f"{name}.json").read_text(encoding="utf-8"))
    cells = [sheet.crop((f["frame"]["x"], f["frame"]["y"], f["frame"]["x"] + f["frame"]["w"], f["frame"]["y"] + f["frame"]["h"])) for f in meta["frames"]]
    width, height = cells[0].size
    ox, oy = origin
    # o quadro quadrado vai até onde o efeito chega a partir da origem, para a origem ficar no centro
    size = 2 * max(ox, width - ox, oy, height - oy)
    out = Image.new("RGBA", (size * len(cells), size))
    for index, cell in enumerate(cells):
        left = len(cells) - fade
        if fade and index >= left:  # o último quadro de um laço ficaria parado na tela: apaga aos poucos
            keep = 1 - (index - left + 1) / (fade + 1)
            alpha = cell.getchannel("A").point(lambda a: int(a * keep))
            cell.putalpha(alpha)
        out.alpha_composite(cell, (index * size + size // 2 - ox, size // 2 - oy))
    fps = round(1000 / meta["frames"][0]["duration"])
    return out, len(cells), size, fps


def main() -> None:
    palette = load_palette(Path(__file__).resolve().parent / "palette.json")
    path = OUT / "vfx.json"
    info = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    for name, (origin, fade) in EFFECTS.items():
        image, frames, size, fps = strip(name, origin, fade)
        to_palette(image, palette).save(OUT / f"{name}.webp", "WEBP", lossless=True, quality=100, method=6)
        info[name] = {"sheet": f"/sprites/vfx/{name}.webp", "frames": frames, "size": size, "fps": fps}
        print(name, frames, "quadros de", size, "px a", fps, "fps")
    path.write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
