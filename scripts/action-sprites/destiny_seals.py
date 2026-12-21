"""
Selos do Mapa de Destinos da Floresta e ícones de laço, feitos no PixelLab (Project/adr/020-phase-10-pixel-art-direction.md).

    python scripts/action-sprites/destiny_seals.py

Os originais ficam fora do git, em `assets-raw/pixellab/selos/`: duas folhas de ícones, a cera em branco e os laços.
Grava em `Frontend/public/sprites/map/`:
  selos.webp    uma coluna de 60 px por marca, na ordem de SEALS: em cima aceso, embaixo a silhueta de quem não passou lá
  lacos.webp    cinco ícones de 48 px, do laço mais fraco ao mais forte
A ordem é a mesma de `SEAL_ORDER` em `Frontend/features/hero/composables/destinyMap.ts`.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab" / "selos"
OUT = REPO / "Frontend" / "public" / "sprites" / "map"
CELL = 60
FOREST, EXTRA, WAX, BONDS = "folha-1.png", "folha-2.png", "cera-1.png", "lacos-1.png"
# marca: folha e área do ícone nela
SEALS = {
    "tome": (FOREST, (7, 9, 48, 46)),
    "luz-guardada": (FOREST, (59, 4, 89, 48)),
    "fiapo": (FOREST, (101, 8, 139, 46)),
    "goblin-fugiu": (FOREST, (147, 100, 186, 139)),
    "segredo-grolm": (EXTRA, (0, 0, 52, 48)),
    "frieza": (FOREST, (12, 52, 44, 93)),
    "verdade-bram": (FOREST, (55, 53, 94, 93)),
    "bram-poupado": (FOREST, (7, 147, 49, 182)),
    "nara": (FOREST, (102, 54, 138, 92)),
    "sino": (FOREST, (149, 53, 182, 93)),
    "badalo-levado": (EXTRA, (56, 0, 96, 48)),
    "grolm-livre": (FOREST, (10, 100, 45, 137)),
    "grolm-preso": (FOREST, (56, 103, 93, 138)),
    "nome-lio": (FOREST, (105, 101, 136, 137)),
}
PLATE = np.array([46, 34, 44])  # fundo escuro do selo, para o ícone vermelho não sumir na cera vermelha
SHADOW = (84, 74, 88)


def solid(image: Image.Image) -> np.ndarray:
    pixels = np.asarray(image.convert("RGBA")).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 127, 255, 0)
    return pixels


def wax_ring() -> np.ndarray:
    wax = solid(Image.open(RAW / WAX))
    yy, xx = np.mgrid[: wax.shape[0], : wax.shape[1]]
    plate = np.hypot(xx - 27.5, yy - 27.5) < 21
    light = wax[plate][:, :3].mean(axis=-1, keepdims=True)
    wax[plate, :3] = (PLATE * (0.75 + light / 180)).clip(0, 255)
    return wax


def snuff_lantern(icon: np.ndarray) -> None:
    """A lanterna veio acesa, e a marca é de luz guardada."""
    rgb = icon[..., :3].astype(int)
    flame = (rgb[..., 0] - rgb[..., 2] > 60) & (rgb[..., 0] > 120) & (icon[..., 3] > 0)
    icon[flame, :3] = rgb[flame].mean(axis=-1, keepdims=True) * np.array([0.42, 0.48, 0.56])


def seal(wax: np.ndarray, icon: np.ndarray) -> Image.Image:
    cell = Image.new("RGBA", (CELL, CELL))
    ring, mark = Image.fromarray(wax), Image.fromarray(icon)
    mark = mark.crop(mark.getbbox())
    for piece in (ring, mark):
        cell.alpha_composite(piece, ((CELL - piece.width) // 2, (CELL - piece.height) // 2))
    return cell


def main() -> int:
    missing = [name for name in (FOREST, EXTRA, WAX, BONDS) if not (RAW / name).is_file()]
    if missing:
        sys.exit(f"erro: {', '.join(missing)} não encontrados em {RAW} (veja o topo deste arquivo)")
    sheets = {name: Image.open(RAW / name).convert("RGBA") for name in (FOREST, EXTRA)}
    wax = wax_ring()
    cold = wax.copy()
    cold[..., :3] = (wax[..., :3].mean(axis=-1, keepdims=True) * np.array([0.62, 0.58, 0.7])).clip(0, 255)
    out = Image.new("RGBA", (CELL * len(SEALS), CELL * 2))
    for column, (name, (sheet, area)) in enumerate(SEALS.items()):
        icon = solid(sheets[sheet].crop(area))
        if name == "luz-guardada":
            snuff_lantern(icon)
        out.paste(seal(wax, icon), (column * CELL, 0))
        icon[icon[..., 3] > 0, :3] = SHADOW
        out.paste(seal(cold, icon), (column * CELL, CELL))
    for image, name in ((out, "selos"), (Image.fromarray(solid(Image.open(RAW / BONDS))), "lacos")):
        image.save(OUT / f"{name}.webp", "WEBP", lossless=True, quality=100, method=6)
        print(f"SELOS {name} {image.size}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
