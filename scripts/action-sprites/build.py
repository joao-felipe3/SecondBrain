#!/usr/bin/env python
"""
Um comando: dos FBX do Mixamo às folhas que o app toca (Fase 10, itens 46 e 47).

    python scripts/action-sprites/build.py ybot
    python scripts/action-sprites/build.py aprendiz-px --no-render   # só reduz e empacota os quadros já renderizados

Lê `actors/<nome>.json`, renderiza no Blender e empacota. Os quadros ficam em `assets-raw/frames/<nome>/`
(fora do git). Defina `BLENDER` se o executável não estiver na pasta padrão.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]


def find_blender() -> str:
    if os.environ.get("BLENDER"):
        return os.environ["BLENDER"]
    installed = sorted(Path("C:/Program Files/Blender Foundation").glob("Blender */blender.exe"))
    if installed:
        return str(installed[-1])
    found = shutil.which("blender")
    if found:
        return found
    sys.exit("erro: Blender não encontrado (defina a variável BLENDER)")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    no_render = "--no-render" in sys.argv
    if no_render:
        sys.argv.remove("--no-render")
    if len(sys.argv) not in (2, 3):
        sys.exit("uso: python scripts/action-sprites/build.py <nome do ator em actors/> [camada,camada…]")
    only = sys.argv[2] if len(sys.argv) == 3 else ""
    config_path = HERE / "actors" / f"{sys.argv[1]}.json"
    if not config_path.is_file():
        sys.exit(f"erro: não existe {config_path}")
    config = json.loads(config_path.read_text(encoding="utf-8"))
    frames = REPO / "assets-raw" / "frames" / sys.argv[1]
    if not only and not no_render:  # com camadas escolhidas, os quadros das outras ficam como estão
        shutil.rmtree(frames, ignore_errors=True)

    if not no_render:
        print("renderizando no Blender (alguns minutos)…", flush=True)
        render = subprocess.run(
            [
                find_blender(), "-b", "--factory-startup", "--python-exit-code", "1",
                "-P", str(HERE / "blender_render.py"),
                "--", "--config", str(config_path), "--out", str(frames), "--only", only,
            ],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )  # fmt: skip
        # o Blender é muito falador: só o resumo, ou o fim do log quando falha
        output = (render.stdout + render.stderr).splitlines()
        if render.returncode != 0:
            print("\n".join(output[-30:]), file=sys.stderr)
            return render.returncode
        print("\n".join(line for line in output if line.startswith("QUADROS")), flush=True)

    size = config["size"]
    pixel = config.get("pixel")
    if pixel:
        # direção de arte de 12/12/2026: os quadros viram pixel art antes de empacotar
        pixel_frames = frames.with_name(frames.name + "-px")
        result = subprocess.run(
            [
                sys.executable, str(HERE / "pixelate.py"), str(frames), str(pixel_frames),
                "--body", str(pixel.get("body", 64)), "--colors", str(pixel.get("colors", 28)),
                *(["--selout"] if pixel.get("selout") else []), "--rim", str(pixel.get("rim", 0)),
                *(["--palette", str(HERE / pixel["palette"])] if pixel.get("palette") else []),
                *(["--exclude", ",".join(pixel["exclude"])] if pixel.get("exclude") else []),
                *(["--keep", ",".join(pixel["keep"])] if pixel.get("keep") else []),
                *(["--eyes", str(pixel["eyes"])] if "eyes" in pixel else []),
                *(["--head", str(REPO / pixel["head"])] if pixel.get("head") else []),
                *(["--depth", str(frames.with_name(frames.name + "-depth"))] if pixel.get("depth") else []),
                *(["--head-scale", str(pixel["headScale"])] if "headScale" in pixel else []),
                *(["--materials", str(REPO / pixel["materials"])] if pixel.get("materials") else []),
            ],
            capture_output=True, text=True, encoding="utf-8",
        )  # fmt: skip
        print(result.stdout.strip(), result.stderr.strip(), flush=True)
        if result.returncode != 0:
            return result.returncode
        size = int(next(line for line in result.stdout.splitlines() if line.startswith("SIDE")).split()[1])
        frames = pixel_frames

    layers = config.get("layers")
    for layer in (only.split(",") if only else layers) or [None]:
        actor = config["actor"] if layer in (None, "base") else f"{config['actor']}/{layer}"
        code = subprocess.run(
            [
                sys.executable, str(HERE / "pack_sprites.py"),
                "--frames", str(frames / layer if layer else frames), "--actor", actor,
                "--require", ",".join(config["actions"]),
                "--size", str(size),
                "--max-kb", str(config.get("maxKb", 250)),
                "--loop", ",".join(config.get("loops", [])),
                *(["--lossless"] if pixel else []),
            ]
        ).returncode  # fmt: skip
        if code != 0:
            return code
    if layers:
        # o manifesto do corpo aponta para o manifesto de cada camada de equipamento
        path = REPO / "Frontend" / "public" / "sprites" / config["actor"] / "manifest.json"
        manifest = json.loads(path.read_text(encoding="utf-8"))
        manifest["layers"] = layers
        manifest["gear"] = {
            layer: f"/sprites/{config['actor']}/{layer}/manifest.json" for layer in layers if layer != "base"
        }
        path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    # o palco escala o ator pela altura do corpo parado e apoia os pés no chão
    return subprocess.run([sys.executable, str(HERE / "bounds.py"), config["actor"]]).returncode


if __name__ == "__main__":
    sys.exit(main())
