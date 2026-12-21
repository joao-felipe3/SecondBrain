"""
Arte das Minas, do Pântano e das Ruínas (Project/adr/020-phase-10-pixel-art-direction.md, seção 10), para a prova no /hero-lab.

    python scripts/action-sprites/region_art.py
    python scripts/action-sprites/story_people.py

Os originais ficam fora do git, em `assets-raw/pixellab/{minas-r2,pantano-r3,ruinas-r3,selos-r3}/`. Grava em
`Frontend/public/sprites/`:
  regions/<região>/<peça>.webp    objetos e variações, no tamanho original
  regions/selos/<marca>.webp      o selo de cera de cada marca, 60 px (a cera é a de `destiny_seals.py`)
  regions/arquivista-restaurando  o gesto do arquivista, como folha de ação
  scenes/cabana-*-px.webp         o interior das duas cabanas
e prepara em `assets-raw/pixellab/personagens/` a mineira, Bartô e Nara sentada, que o `story_people.py` monta.
A lista de peças é a mesma de `Frontend/features/hero/composables/regionArt.ts`.
O que o PixelLab não acertou é desenhado aqui: a pilha de peitorais, o trecho raspado do muro, a linha da página,
os nomes na passarela, a pauta dos alaúdes, a emenda da página e a queimadura do livro.
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

import destiny_seals

REPO = Path(__file__).resolve().parents[2]
RAW = REPO / "assets-raw" / "pixellab"
SPRITES = REPO / "Frontend" / "public" / "sprites"
OUT = SPRITES / "regions"
INK = (28, 20, 28, 255)
PAPER_LIGHT = (236, 230, 214, 255)

# peça publicada: original
PIECES = {
    "minas": {
        "livro": "minas-r2/livro",
        "portao": "minas-r2/portao-c",
        "cadinho": "minas-r2/cadinho-b",
        "armadura-pequena": "minas-r2/peitoral",
        "suporte": "minas-r2/suporte",
        "carrinho": "minas-r2/carrinho-b",
        "chaleira": "minas-r2/chaleira",
        "rebite": "minas-r2/rebite",
        "lamina": "minas-r2/lamina",
        "minerio": "minas-r2/minerio",
    },
    "pantano": {
        "arvore-das-fitas": "pantano-r3/arvore-b",
        "galho": "pantano-r3/galho-b",
        "balsa": "pantano-r3/balsa",
        "ponte": "pantano-r3/ponte-a",
        "caixinha": "pantano-r3/caixinha",
        "junco": "pantano-r3/junco",
        "fita-ativa": "pantano-r3/fita-ativa-b",
        "fita-cumprida": "pantano-r3/fita-cumprida",
        "fita-solta": "pantano-r3/fita-solta-b",
        "pip-sem-capuz": "pantano-r3/pip-sem-capuz-b",
    },
    "ruinas": {
        "elmo-ajoelhado": "ruinas-r3/elmo-ajoelhado",
        "escriba-rosto": "ruinas-r3/escriba-rosto",
        "ivo-cantando": "ruinas-r3/ivo-cantando",
        "mesa": "ruinas-r3/mesa-b",
        "arco": "ruinas-r3/arco-b",
    },
}
# marca: a ordem dos oito ícones em cada folha, em células de 48 px
SEALS = {
    "minas": ("mineira-livre", "badalo-devolvido", "ordem-de-aldren", "livro-queimado",
              "pedra-pronta", "molde-gloin", "molde-guardado", "forja-apagada"),
    "pantano": ("fita-sapo", "chama-seguida", "emboscada-negociada", "nara-resgatada",
                "promessa", "fitas-soltas", "carta-entregue", "fita-de-lio"),
    "ruinas": ("armadura-lembrada", "pagina", "sino-guardado", "cancao-verdade",
               "cancao-esperanca", "esquecer-aceito", "rosto-de-lio", "partitura-achada"),
    "salao": ("estandarte-levado", "nara-fica", "resposta-lio", "resposta-aldren",
              "manto-de-lio", "final-inteiro", "final-rachado", "final-desarmado"),
}


def load(name: str) -> Image.Image:
    return Image.open(RAW / f"{name}.png").convert("RGBA")


def save(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", lossless=True, quality=100, method=6)


def pile() -> Image.Image:
    """Filas sobrepostas de um peitoral só: todos iguais, como a história pede."""
    plate = load("minas-r2/peitoral")
    plate = plate.crop(plate.getbbox())
    width, height = plate.size
    step_x, step_y = width - 2, max(8, height * 6 // 10)
    rows = (2, 3, 3, 4, 4)
    out = Image.new("RGBA", (max(rows) * step_x + 4, step_y * (len(rows) - 1) + height + 2))
    for row, count in enumerate(rows):
        start = (out.width - (count - 1) * step_x - width) // 2
        for k in range(count):
            out.alpha_composite(plate, (start + k * step_x, row * step_y))
    return out


def scraped_wall() -> Image.Image:
    """Os nomes de um muro com o trecho raspado do outro."""
    patch = load("ruinas-r3/muro-a").crop((18, 24, 46, 46)).resize((24, 18), Image.Resampling.NEAREST)
    wall = load("ruinas-r3/muro-b")
    wall.paste(patch, (30, 34))
    draw = ImageDraw.Draw(wall)
    draw.rectangle((30, 34, 53, 51), outline=INK)
    for point in ((30, 38), (30, 39), (31, 45), (40, 34), (41, 34), (49, 34)):
        draw.point(point, fill=patch.getpixel((12, 9)))
    return wall


def written_page() -> Image.Image:
    page = load("ruinas-r3/pagina")
    draw = ImageDraw.Draw(page)
    for x0, x1, rise in ((10, 12, 0), (14, 15, 1), (17, 20, 0), (22, 23, 1)):
        draw.line((x0, 16 - rise, x1, 16), fill=(92, 62, 48, 255))
    return page


def named_boardwalk() -> Image.Image:
    """Um nome por tábua, cada um de uma cor. Nesse tamanho não há letra legível, só o rabisco."""
    bridge = load("pantano-r3/ponte-a")
    draw = ImageDraw.Draw(bridge)
    colors = ((232, 196, 92, 255), (196, 92, 88, 255), (104, 156, 190, 255), (132, 170, 104, 255))
    glyphs = (("101", "111", "101"), ("110", "100", "111"), ("010", "111", "101"), ("111", "010", "010"),
              ("100", "100", "111"))
    for row, y in enumerate((14, 23, 32, 41)):
        for k in range(4):
            for j, line in enumerate(glyphs[(row * 2 + k) % len(glyphs)]):
                for i, on in enumerate(line):
                    if on == "1":
                        draw.point((24 + k * 4 + i, y + j), fill=colors[row])
    return bridge


def staff(icon: Image.Image, closed: bool) -> None:
    """Alaúde em cima, pauta embaixo: fechada com barra, ou aberta, sumindo à direita."""
    lute = icon.crop(icon.getbbox())
    icon.paste((0, 0, 0, 0), (0, 0, 48, 48))
    icon.alpha_composite(lute, ((48 - lute.width) // 2, 3))
    draw = ImageDraw.Draw(icon)
    for y in (36, 39, 42):
        draw.line((11, y, 36 if closed else 27, y), fill=PAPER_LIGHT)
        if not closed:
            for x in (30, 33, 36):
                draw.point((x, y), fill=PAPER_LIGHT)
    draw.line((11, 36, 11, 42), fill=PAPER_LIGHT)
    if closed:
        draw.line((36, 36, 36, 42), fill=PAPER_LIGHT)


def seam(icon: Image.Image) -> None:
    mask = icon.getchannel("A").copy()
    points = ((24, 5), (21, 12), (27, 19), (22, 26), (26, 33), (23, 41))
    draw = ImageDraw.Draw(icon)
    draw.line(points, fill=INK)
    draw.line([(x + 1, y) for x, y in points], fill=(255, 244, 222, 255))
    icon.putalpha(mask)


def burn(icon: Image.Image) -> Image.Image:
    pixels = np.asarray(icon).copy()
    yy, xx = np.mgrid[:48, :48]
    noise = np.random.default_rng(3).integers(-3, 4, (16, 16)).repeat(3, 0).repeat(3, 1)
    distance = np.hypot(xx - 40, yy - 10) + noise
    seen = pixels[..., 3] > 0
    pixels[seen, :3] = (pixels[seen, :3] * np.array([0.72, 0.62, 0.6])).astype(np.uint8)
    pixels[seen & (distance < 19), :3] = (34, 24, 24)
    pixels[seen & (distance >= 19) & (distance < 21), :3] = (232, 126, 44)
    pixels[seen & (distance < 10), 3] = 0
    return Image.fromarray(pixels)


def crack(icon: Image.Image) -> Image.Image:
    """A rachadura do elmo: o PixelLab desenhou um elmo liso."""
    mask = icon.getchannel("A").copy()
    points = ((25, 6), (22, 13), (27, 20), (23, 27))
    draw = ImageDraw.Draw(icon)
    draw.line(points, fill=INK)
    draw.line([(x + 1, y) for x, y in points], fill=(236, 236, 242, 255))
    icon.putalpha(mask)
    return icon


def seal_icon(sheet: Image.Image, index: int, name: str) -> np.ndarray:
    left, top = index % 4 * 48, index // 4 * 48
    art = sheet.crop((left, top, left + 48, top + 48))
    if name == "mineira-livre":  # a folha trouxe um abajur: usa o suporte das Minas
        art = load("minas-r2/suporte")
    art = art.crop(art.getbbox())
    icon = Image.new("RGBA", (48, 48))
    icon.alpha_composite(art, ((48 - art.width) // 2, (48 - art.height) // 2))
    if name.startswith("cancao"):
        staff(icon, closed=name == "cancao-verdade")
    elif name == "pagina":
        seam(icon)
    elif name == "final-rachado":
        icon = crack(icon)
    elif name == "livro-queimado":
        icon = burn(icon)
    return destiny_seals.solid(icon)


def seals() -> None:
    wax = destiny_seals.wax_ring()
    for region, names in SEALS.items():
        sheet = load(f"selos-r3/folha-{region}")
        for index, name in enumerate(names):
            save(destiny_seals.seal(wax, seal_icon(sheet, index, name)), OUT / "selos" / f"{name}.webp")


def gesture() -> None:
    """O arquivista restaurando: vai e volta, porque o último quadro não emenda no primeiro."""
    frames = [load(f"ruinas-r3/gesto/{k}") for k in range(9)]
    frames += frames[-2:0:-1]
    left, top, right, bottom = frames[0].getbbox()
    size = 128
    place = (size // 2 - (left + right) // 2, 120 - bottom)
    sheet = Image.new("RGBA", (size * len(frames), size))
    for k, frame in enumerate(frames):
        sheet.paste(frame, (k * size + place[0], place[1]))
    folder = OUT / "arquivista-restaurando"
    save(sheet, folder / "idle.webp")
    action = {"sheet": "/sprites/regions/arquivista-restaurando/idle.webp", "frames": len(frames), "fps": 8, "loop": True}
    manifest = {"version": 1, "actorId": "regions-arquivista-restaurando", "frameSize": size, "layers": ["base"]}
    manifest |= {"actions": {"idle": action}, "pixel": True,
                 "anchor": {"x": size // 2, "y": 120, "width": right - left, "height": bottom - top}}
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def clear_background(portrait: Image.Image) -> Image.Image:
    """O retrato da mineira veio com fundo liso: apaga o que encosta na borda com a mesma cor."""
    pixels = np.asarray(portrait).copy()
    same = np.abs(pixels[..., :3].astype(int) - pixels[0, 0, :3].astype(int)).sum(axis=-1) < 12
    labels, _ = ndimage.label(same)
    edge = np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])
    pixels[np.isin(labels, edge[edge > 0]), 3] = 0
    return Image.fromarray(pixels)


def grey_scarf(portrait: Image.Image) -> Image.Image:
    """Na lama o lenço já perdeu a cor: passa para cinza o vermelho vivo da metade de baixo."""
    pixels = np.asarray(portrait).copy()
    red, green, blue = (pixels[..., k].astype(int) for k in range(3))
    scarf = (red > 60) & (red > green * 1.8) & (red > blue * 1.3)
    scarf[: pixels.shape[0] * 55 // 100] = False  # o cabelo ruivo fica
    grey = pixels[scarf, :3].mean(axis=-1, keepdims=True) * np.array([1.05, 1.05, 1.15])
    pixels[scarf, :3] = grey.clip(0, 255)
    return Image.fromarray(pixels)


def people() -> None:
    """Deixa os três personagens no formato que o story_people.py lê."""
    folder = RAW / "personagens"
    miner = [load(f"minas-r2/gesto/{k}") for k in range(9)]
    toad = load("pantano-r3/barto")
    nara = load("pantano-r3/nara-sentada")
    cast = {
        # o parado repete o desenho; o gesto vai e volta
        "mineira": ([load("minas-r2/mineira")] * 2, miner + miner[-2::-1], clear_background(load("minas-r2/retrato-mineira"))),
        "barto": ([toad] * 2, [toad] * 3, load("pantano-r3/barto-retrato")),
        "nara-sentada": ([nara] * 2, [nara] * 3, grey_scarf(load("personagens/retrato/nara"))),
    }
    for name, (idle, moves, portrait) in cast.items():
        for action, frames in (("idle", idle), ("gesto", moves)):
            target = folder / name / action
            shutil.rmtree(target, ignore_errors=True)
            target.mkdir(parents=True)
            for k, frame in enumerate(frames):
                frame.save(target / f"{k:02}.png")
        portrait.save(folder / "retrato" / f"{name}.png")


def main() -> int:
    for region, pieces in PIECES.items():
        for name, source in pieces.items():
            save(load(source), OUT / region / f"{name}.webp")
    save(pile(), OUT / "minas" / "pilha.webp")
    save(named_boardwalk(), OUT / "pantano" / "passarela-nomes.webp")
    save(scraped_wall(), OUT / "ruinas" / "muro.webp")
    save(written_page(), OUT / "ruinas" / "pagina.webp")
    for hut, source in (("cabana-korga-px", "cabana-korga"), ("cabana-morga-px", "cabana-morga")):
        save(load(f"pantano-r3/{source}"), SPRITES / "scenes" / f"{hut}.webp")
    seals()
    gesture()
    people()
    print("REGIOES ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
