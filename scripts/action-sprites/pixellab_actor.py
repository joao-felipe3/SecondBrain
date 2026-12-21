"""
Folhas de um ator animado no PixelLab (prova de 12/2026, `Project/adr/020-phase-10-pixel-art-direction.md`), no mesmo formato dos
atores que vêm do 3D (`build.py`): leva os quadros para a paleta do jogo, troca o contorno preto pelo contorno colorido
do `pixelate.py`, monta os tempos e chama `pack_sprites.py` e `bounds.py`.

    python scripts/action-sprites/pixellab_actor.py scripts/action-sprites/actors/grolm-px.json

`source` é a pasta `animations` do zip do personagem, fora do git (`assets-raw/pixellab/`). Em cada ação, `order` é a
ordem dos quadros na folha: repetir um número segura a pose. "idle:0" usa um quadro de outra ação. `directions` troca a
direção de uma ação só (a fuga do herói vira de costas para o inimigo).
`fade` pinta as laterais raspadas do cabelo, que o PixelLab faz cinza.
`anchor` corrige a medida do `bounds.py` quando a arma puxa o meio do desenho para fora do corpo.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
from pixelate import load_palette, shift, stylize, to_palette  # noqa: E402

MARGIN = 4  # o contorno novo não pode encostar na borda do quadro
DARK = 60  # o contorno do PixelLab: pixel da borda com o canal mais claro abaixo disto
FADE_MIN = 10  # menor mancha que conta como lateral raspada do cabelo, em pixels


def restyle(frame: Image.Image, palette: Image.Image, grey_edge: int = 0) -> Image.Image:
    """Paleta do jogo e contorno colorido no lugar do preto, sem engordar a silhueta. `grey_edge` também conta como
    contorno o cinza da borda até esse brilho, que sobra em volta de quem se mexe muito."""
    padded = Image.new("RGBA", (frame.width + 2 * MARGIN, frame.height + 2 * MARGIN))
    padded.paste(frame, (MARGIN, MARGIN))
    rgba = np.asarray(padded).astype(np.float32)
    solid = rgba[..., 3] > 127
    inside = shift(solid, 1, 0) & shift(solid, -1, 0) & shift(solid, 0, 1) & shift(solid, 0, -1)
    outline = solid & ~inside & (rgba[..., :3].max(axis=-1) < DARK)
    if grey_edge:
        spread = rgba[..., :3].max(axis=-1) - rgba[..., :3].min(axis=-1)
        outline |= solid & ~inside & (rgba[..., :3].max(axis=-1) < grey_edge) & (spread < 26)
    colors = np.asarray(to_palette(padded, palette).convert("RGB")).astype(np.float32)
    return stylize(colors, solid & ~outline, True, 0.0)


def tint_fade(frame: Image.Image, tones: list[str]) -> Image.Image:
    """O PixelLab pinta de cinza as laterais raspadas do cabelo. A mancha cinza mais alta do desenho, encostada no
    cabelo, vai para os tons de `fade` (do escuro ao claro); as lentes dos óculos são manchas menores e ficam."""
    rgba = np.asarray(frame).copy()
    rgb = rgba[..., :3].astype(int)
    top = rgb.max(axis=-1)
    grey = (rgba[..., 3] > 127) & (rgb[..., 2] >= rgb[..., 0] - 6) & (top > DARK) & (top < 175)
    todo = {(int(y), int(x)) for y, x in zip(*np.nonzero(grey))}
    patches = []
    while todo:
        stack, patch = [todo.pop()], []
        while stack:
            y, x = stack.pop()
            patch.append((y, x))
            for spot in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if spot in todo:
                    todo.remove(spot)
                    stack.append(spot)
        if len(patch) >= FADE_MIN:
            patches.append(patch)
    if patches:
        colors = [tuple(bytes.fromhex(tone)) for tone in tones]
        for y, x in min(patches, key=min):
            step = (top[y, x] - DARK) * len(colors) // (115 - DARK)
            rgba[y, x, :3] = colors[min(step, len(colors) - 1)]
    return Image.fromarray(rgba, "RGBA")


def load_frame(config: dict, action: str, ref: int | str) -> Image.Image:
    if isinstance(ref, str):
        action, ref = ref.split(":")
    direction = config.get("directions", {}).get(action, config["direction"])
    path = REPO / config["source"] / action / direction / f"frame_{int(ref):03d}.png"
    return Image.open(path).convert("RGBA")


def center(frame: Image.Image, side: int) -> Image.Image:
    """O PixelLab aumenta o quadro das ações largas, sempre pelo centro: assim todas voltam a ter o mesmo tamanho."""
    if frame.size == (side, side):
        return frame
    out = Image.new("RGBA", (side, side))
    out.paste(frame, ((side - frame.width) // 2, (side - frame.height) // 2))
    return out


def main() -> int:
    config = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if not (REPO / config["source"]).is_dir():
        sys.exit(f"erro: animações não encontradas em {config['source']} (veja o topo deste arquivo)")
    palette = load_palette(HERE / config["palette"], config.get("exclude"), config.get("extra"))
    frames = Path(tempfile.mkdtemp(prefix="pixellab-"))
    try:
        size = 0
        side = max(
            max(load_frame(config, action, ref).size) for action, spec in config["actions"].items() for ref in spec["order"]
        )
        for action, spec in config["actions"].items():
            (frames / action).mkdir()
            for index, ref in enumerate(spec["order"]):
                frame = center(load_frame(config, action, ref), side)
                if config.get("fade"):
                    frame = tint_fade(frame, config["fade"])
                image = restyle(frame, palette, config.get("greyEdge", 0))
                size = image.width
                image.save(frames / action / f"frame_{index:04d}.png")
            (frames / action / "meta.json").write_text(json.dumps({"fps": spec["fps"]}), encoding="utf-8")
        code = subprocess.run(
            [
                sys.executable, str(HERE / "pack_sprites.py"), "--frames", str(frames), "--actor", config["actor"],
                "--require", ",".join(config["actions"]), "--size", str(size), "--lossless",
                "--loop", ",".join(config.get("loops", [])),
            ]
        ).returncode  # fmt: skip
    finally:
        shutil.rmtree(frames)
    code = code or subprocess.run([sys.executable, str(HERE / "bounds.py"), config["actor"]]).returncode
    if code == 0 and config.get("anchor"):
        path = REPO / "Frontend" / "public" / "sprites" / config["actor"] / "manifest.json"
        manifest = json.loads(path.read_text(encoding="utf-8"))
        manifest["anchor"].update(config["anchor"])
        path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
