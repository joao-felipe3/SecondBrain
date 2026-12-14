#!/usr/bin/env python
"""
Empacota os quadros renderizados em folhas WebP + manifest.json (Fase 10, itens 46 e 47).

Entrada: uma pasta com uma subpasta por ação, cada uma com os PNGs na ordem do nome
(`frames/idle/frame_0001.png`, ...). Saída: uma tira horizontal por ação e o `manifest.json`
que o `ActionSpritePlayer` lê.

    python scripts/action-sprites/pack_sprites.py --frames tmp/frames --actor hero/aprendiz \
        --require idle,run,attack,gather

Nada é gravado se alguma ação faltar, tiver quadros inválidos ou passar do orçamento.
"""
from __future__ import annotations

import argparse
import io
import json
import re
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
SPRITES_DIR = REPO / "Frontend" / "public" / "sprites"

# repete ou toca uma vez; `defeat` é a ação de derrota dos monstros
ACTION_LOOPS = {
    "idle": True,
    "run": True,
    "attack": True,
    "defend": True,
    "hit": False,
    "victory": False,
    "gather": True,
    "flee": True,
    "hide": True,
    "defeat": False,
}
WEBP_MAX_SIDE = 16383


class PackError(Exception):
    pass


def natural_key(path: Path) -> list:
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", path.name)]


def action_meta(folder: Path) -> dict:
    """O render grava o ritmo e o espelhamento de cada ação em `meta.json`."""
    meta = folder / "meta.json"
    return json.loads(meta.read_text(encoding="utf-8")) if meta.is_file() else {}


def build_sheet(action: str, folder: Path, size: int, quality: int, lossless: bool = False) -> tuple[bytes, int]:
    files = sorted(folder.glob("*.png"), key=natural_key)
    if not files:
        raise PackError(f"{action}: nenhum PNG em {folder}")
    if size * len(files) > WEBP_MAX_SIDE:
        raise PackError(
            f"{action}: {len(files)} quadros de {size}px passam do limite do WebP "
            f"(máximo {WEBP_MAX_SIDE // size}). Renderize pulando quadros."
        )

    mirror = action_meta(folder).get("mirror", False)
    sheet = Image.new("RGBA", (size * len(files), size), (0, 0, 0, 0))
    source_size = None
    for index, file in enumerate(files):
        with Image.open(file) as image:
            if image.width != image.height:
                raise PackError(f"{action}: {file.name} não é quadrado ({image.width}x{image.height})")
            if source_size and image.size != source_size:
                raise PackError(f"{action}: {file.name} tem tamanho diferente dos outros quadros")
            source_size = image.size
            frame = image.convert("RGBA")
        if frame.width != size:
            # pixel art não pode ser suavizada
            frame = frame.resize((size, size), Image.Resampling.NEAREST if lossless else Image.Resampling.LANCZOS)
        if mirror:
            frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        sheet.paste(frame, (index * size, 0))

    if sheet.getchannel("A").getextrema() == (255, 255):
        raise PackError(f"{action}: os quadros não têm fundo transparente")

    buffer = io.BytesIO()
    if lossless:
        sheet.save(buffer, "WEBP", lossless=True, quality=100, method=6)
    else:
        sheet.save(buffer, "WEBP", quality=quality, method=6)
    return buffer.getvalue(), len(files)


def pack(args: argparse.Namespace) -> None:
    frames_dir = Path(args.frames)
    if not frames_dir.is_dir():
        raise PackError(f"pasta de quadros não encontrada: {frames_dir}")

    found = {entry.name: entry for entry in frames_dir.iterdir() if entry.is_dir()}
    unknown = sorted(set(found) - set(ACTION_LOOPS))
    if unknown:
        raise PackError(f"ação desconhecida: {', '.join(unknown)} (válidas: {', '.join(ACTION_LOOPS)})")
    required = [name.strip() for name in args.require.split(",") if name.strip()]
    missing = [name for name in required if name not in found]
    if missing:
        raise PackError(f"faltam ações: {', '.join(missing)}")
    if not found:
        raise PackError(f"nenhuma pasta de ação em {frames_dir}")

    actor = args.actor.strip("/")
    if not re.fullmatch(r"[a-z0-9-]+(/[a-z0-9-]+)*", actor):
        raise PackError(f"ator inválido: {args.actor} (ex.: hero/aprendiz, monsters/goblin)")

    sheets: dict[str, tuple[bytes, int]] = {}
    over_budget = []
    for action in ACTION_LOOPS:
        if action not in found:
            continue
        data, count = build_sheet(action, found[action], args.size, args.quality, args.lossless)
        if len(data) > args.max_kb * 1024:
            over_budget.append(f"{action} ({len(data) // 1024} KB)")
        sheets[action] = (data, count)
    if over_budget:
        raise PackError(f"acima do orçamento de {args.max_kb} KB: {', '.join(over_budget)}")

    out_dir = SPRITES_DIR / actor
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {
        "version": 1,
        "actorId": actor.replace("/", "-"),
        "frameSize": args.size,
        "layers": ["base"],
        "actions": {},
    }
    if args.lossless:
        manifest["pixel"] = True  # o player amplia por inteiro e sem suavizar
    for action, (data, count) in sheets.items():
        (out_dir / f"{action}.webp").write_bytes(data)
        manifest["actions"][action] = {
            "sheet": f"/sprites/{actor}/{action}.webp",
            "frames": count,
            "fps": int(action_meta(found[action]).get("fps", args.fps)),
            "loop": True if action in args.loop else ACTION_LOOPS[action],
        }
        print(f"{action:8} {count:3} quadros  {len(data) / 1024:7.1f} KB")
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"manifest em {out_dir / 'manifest.json'}")


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")  # o terminal do Windows usa cp1252
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--frames", required=True, help="pasta com uma subpasta de PNGs por ação")
    parser.add_argument("--actor", required=True, help="destino em public/sprites, ex.: hero/aprendiz")
    parser.add_argument("--require", default="idle", help="ações obrigatórias, separadas por vírgula")
    parser.add_argument("--size", type=int, default=256, help="lado do quadro na folha")
    parser.add_argument("--loop", default="", help="ações que repetem, mesmo sendo de uma vez só (ex.: hit)")
    parser.add_argument("--fps", type=int, default=12)
    parser.add_argument("--quality", type=int, default=88)
    parser.add_argument("--lossless", action="store_true", help="pixel art: WebP sem perda e sem suavizar")
    parser.add_argument("--max-kb", type=int, default=250, help="orçamento por folha")
    try:
        args = parser.parse_args()
        args.loop = {name.strip() for name in args.loop.split(",") if name.strip()}
        pack(args)
    except PackError as error:
        print(f"erro: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
