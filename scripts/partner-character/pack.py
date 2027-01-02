"""
Junta a arte do personagem querido da campanha num arquivo só, para enviar em Configurações → Jogo (ADR-053).

    python scripts/partner-character/pack.py <pasta> <arquivo.json> --face 514 388 125 [--name Nome] [--accessory Nome]

A pasta tem `avatar.png` (2:3, a pintura), `portrait.png` (96×96), `idle.webp` e `gesture.webp` (quadros de 128×128 lado a
lado, pés na linha 120, olhando para a esquerda). Com `--accessory Nome`, entra também uma peça que se põe e tira:
`accessory-avatar.png`, `accessory-portrait.png`, `accessory-idle.webp` e `accessory-gesture.webp`, só com a peça, em fundo
transparente e no mesmo tamanho das outras.

As poses da cartógrafa são opcionais: `draw.webp` (desenhando no caderno, em laço), `gather.webp` (colhe e termina de pé),
`sit.webp` (sentada perto do fogo, em laço), `walk.webp` (andando para a esquerda, em laço, com o pé apoiado recuando uns
3,5 px por quadro) e `ending.png` (16:9, os dois voltando para casa). O acessório pode ter as mesmas.

`--face` é o centro e o meio lado do rosto na pintura. Pasta e arquivo ficam FORA do git: o repositório é público, e a arte retrata alguém de verdade.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

FRAME = 128
GROUND = 120
LIMIT = 400_000  # o mesmo do servidor (partner-character.schema.ts)
FPS = {"idle": 6, "gesture": 8, "draw": 5, "gather": 7, "sit": 2, "walk": 8}
NEEDED = ("idle", "gesture")


def embed(image: Image.Image, **options) -> str:
    buffer = io.BytesIO()
    image.save(buffer, "WEBP", method=6, **options)
    text = "data:image/webp;base64," + base64.b64encode(buffer.getvalue()).decode()
    if len(text) > LIMIT:
        sys.exit(f"erro: imagem grande demais ({len(text)} letras, o limite é {LIMIT})")
    return text


def would_be_committed(path: Path) -> bool:
    """Dentro de um repositório git e sem estar ignorado."""
    git = ["git", "-C", str(path.parent), "check-ignore", "-q", str(path)]
    return subprocess.run(git, capture_output=True).returncode == 1


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--face", type=int, nargs=3, required=True, metavar=("X", "Y", "MEIO_LADO"))
    parser.add_argument("--name", default="")
    parser.add_argument("--accessory", default="")
    args = parser.parse_args()
    out = args.out.resolve()
    if would_be_committed(out):
        sys.exit("erro: escolha um destino fora do repositório")

    avatar = Image.open(args.folder / "avatar.png").convert("RGB")
    x, y, half = args.face
    box = (x - half, y - half, x + half, y + half)

    def face(image: Image.Image) -> Image.Image:
        return image.crop(box).resize((192, 192), Image.LANCZOS)

    art = {
        "avatar": embed(avatar, quality=86),
        "face": embed(face(avatar), quality=88),
        "portrait": embed(Image.open(args.folder / "portrait.png").convert("RGBA"), lossless=True),
    }
    poses = {pose: fps for pose, fps in FPS.items() if pose in NEEDED or (args.folder / f"{pose}.webp").exists()}
    ending = args.folder / "ending.png"
    if ending.exists():
        art["ending"] = embed(Image.open(ending).convert("RGB"), lossless=True)
    for action, fps in poses.items():
        sheet = Image.open(args.folder / f"{action}.webp").convert("RGBA")
        art[action] = {"sheet": embed(sheet, lossless=True), "frames": sheet.width // FRAME, "fps": fps}
        if action == "idle":
            left, top, right, _ = sheet.crop((0, 0, FRAME, FRAME)).getbbox()
            art["anchor"] = {"x": FRAME // 2, "y": GROUND, "width": right - left, "height": GROUND - top}
    if args.accessory:
        pieces = {part: args.folder / f"accessory-{part}.png" for part in ("avatar", "portrait")}
        pieces |= {part: args.folder / f"accessory-{part}.webp" for part in poses}
        pieces = {part: path for part, path in pieces.items() if part in (*NEEDED, "avatar", "portrait") or path.exists()}
        if (args.folder / "accessory-ending.png").exists():
            pieces["ending"] = args.folder / "accessory-ending.png"
        images = {part: Image.open(path).convert("RGBA") for part, path in pieces.items()}
        if images["avatar"].size != avatar.size:
            sys.exit("erro: accessory-avatar.png precisa ter o tamanho de avatar.png")
        art["accessory"] = {
            "name": args.accessory,
            "avatar": embed(images["avatar"], quality=88),
            "face": embed(face(images["avatar"]), quality=88),
            **{part: embed(images[part], lossless=True) for part in images if part != "avatar"},
        }
    data = {"type": "secondbrain-partner-character", "version": 1, "name": args.name, "art": art}
    out.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print(f"{out}: {out.stat().st_size // 1024} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
