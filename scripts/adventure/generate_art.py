"""Arte do acampamento da Aventura gerada com o Gemini (gasta crédito pago: rode só o que precisar).

Uso (na raiz do repositório):
  python scripts/adventure/generate_art.py camp            # gera o acampamento (1 chamada)
  python scripts/adventure/generate_art.py floresta        # gera o fundo do foco na floresta (1 chamada)
  python scripts/adventure/generate_art.py rapaz           # gera um retrato: rapaz, goblin ou grolm (1 chamada)
  python scripts/adventure/generate_art.py export camp rapaz   # converte os originais, sem chamada

Os originais ficam em assets-raw/adventure/ (fora do git). O estilo vem das artes do Saguão.
"""
import io
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'Frontend' / 'scripts' / 'hall-life'))
import common as C  # noqa: E402  (cliente do Gemini do pipeline do Saguão)

RAW = ROOT / 'assets-raw' / 'adventure'
PUBLIC = ROOT / 'Frontend' / 'public' / 'sprites' / 'adventure'
MODEL = 'gemini-3-pro-image'
PORTRAIT_SIZE = 192
# retoques locais sobre os originais aprovados (refaça se gerar de novo)
BUSTS = {  # recorte quadrado do original 1024x1024
    'rapaz': (147, 40, 800, 693),  # deixa de fora uma chama no canto
    'goblin': (168, 120, 888, 840),
}
SCENES = {'camp': 'acampamento-floresta.webp', 'floresta': 'floresta-foco.webp'}
LANTERN = (408, 732, 452, 800)  # vidro da lanterna no cenário 1920x1080, que veio aceso

STYLE = (
    'Match EXACTLY the illustration style of the reference image(s): hand-drawn 2D medieval fantasy game art, '
    'dark brown outlines, cel shading with a few flat tones per material, warm firelight against cool shadows. '
    'No text, letters, watermarks, frames or borders. '
)

CAMP = (
    STYLE
    + 'The reference is a guild hall interior: use it ONLY for the drawing style, not for its content. '
    'Paint a NEW wide landscape background: an adventurers camp at night in a clearing of an old pine forest, '
    'with thin mist between the trunks and a crescent moon. On the RIGHT side of the frame, a small crackling '
    'campfire ringed with stones, with a cooking pot, at about two thirds of the height. On the LEFT side, a '
    'patched canvas tent with a bedroll, a backpack and a lantern that is not lit. The CENTER and the lower '
    'centre of the picture stay calm and uncluttered (dark ground and grass), because a dialogue box goes there. '
    'A narrow trail leads into the misty forest in the middle distance. Absolutely no people, animals or '
    'creatures anywhere.'
)

FOREST = (
    STYLE
    + 'The reference is a camp at night in a pine forest, already in the right style: keep the same forest, night, '
    'moon, mist and drawing style, but paint a DIFFERENT place with NO tent, NO campfire, NO lantern, NO backpack '
    'and no camp objects at all. It is a side-view game battle background: a wide flat strip of bare trodden earth '
    'runs across the lower third of the frame, where two small characters will stand, one at about one third of '
    'the width and one at about two thirds, both at about three quarters of the height, so that whole area stays '
    'clear, plain and readable. Around it, ferns, roots, mushrooms and a fallen log at the far edges; thick old '
    'pines framing the left and right sides; a misty forest trail receding in the middle. The top centre stays '
    'calm and dark, because a clock goes there. Moonlight from above, a little cooler and clearer than the '
    'reference. Absolutely no people, animals or creatures anywhere.'
)

RAPAZ = (
    STYLE
    + 'The references are portraits of other characters: copy their rendering, proportions and level of detail, '
    'not their faces or clothes. Paint ONE new character: a village boy of about fourteen, messy brown hair, '
    'freckles, a smudge of mud on the cheek, a simple patched linen tunic with a rope belt and a short worn '
    'brown shoulder cape. He looks tired and in pain but hopeful, facing slightly to the right. Head and '
    'shoulders bust, centred, filling most of the square, warm light from the lower right. The background is '
    'one perfectly flat, uniform pure magenta (#FF00FF) with no shading, shadow or gradient, and there is no '
    'magenta or purple anywhere on the character.'
)


BUST_OF = (
    'The FIRST reference is a crude flat mock-up of a goblin: take ONLY the species from it (green skin, long '
    'pointed ears, yellow eyes), and draw it as a real illustrated character, not as a mannequin of balls and '
    'sticks. The OTHER references give the drawing style, proportions and level of detail: copy those. Head and '
    'shoulders bust, centred, filling most of the square, facing slightly to the left, warm light from the lower '
    'left. The background is one perfectly flat, uniform pure magenta (#FF00FF) with no shading, shadow, fire or '
    'gradient, and there is no magenta or purple anywhere on the character. '
)

GOBLIN = (
    STYLE
    + BUST_OF
    + 'Paint a THIN young goblin: skinny neck, sunken cheeks, big wary eyes, a torn ragged vest and a cord '
    'necklace with a small bone. He is hungry and suspicious, not evil.'
)

GROLM = (
    STYLE
    + BUST_OF
    + 'Paint Grolm, the goblin LEADER: older, heavy and broad-shouldered, a scar across one eye, a notched ear '
    'with iron rings, a fur collar over a dented iron pauldron. Dark shadows under his eyes: he has not slept '
    'for days. Menacing but exhausted.'
)


def reference(path: Path, width: int, box: tuple[int, int, int, int] | None = None) -> Image.Image:
    image = Image.open(path).convert('RGBA')
    if box:
        image = image.crop(box)
    height = round(image.height * width / image.width)
    flat = Image.new('RGBA', (width, height), (40, 30, 30, 255))
    flat.alpha_composite(image.resize((width, height), Image.LANCZOS))
    return flat.convert('RGB')


JOBS = {
    'camp': {
        'prompt': CAMP,
        'refs': [(ROOT / 'Frontend/art-source/scenes/Entrada-expandida.png', 1600)],
        'aspect': '16:9',
        'size': '2K',
    },
    'floresta': {
        'prompt': FOREST,
        'refs': [(PUBLIC / 'acampamento-floresta.webp', 1600)],
        'aspect': '16:9',
        'size': '2K',
    },
    'rapaz': {
        'prompt': RAPAZ,
        'refs': [(PUBLIC / 'portraits' / 'agda.webp', 768), (PUBLIC / 'portraits' / 'nara.webp', 768)],
        'aspect': '1:1',
        'size': '1K',
    },
}

# o primeiro é o goblin do combate (a espécie); os outros, o estilo
GOBLIN_REFS = [
    (ROOT / 'Frontend/public/sprites/monsters/goblin/attack.webp', 768, (35, 6, 139, 110)),
    (PUBLIC / 'portraits' / 'rapaz.webp', 768),
    (PUBLIC / 'portraits' / 'bram.webp', 768),
]
for job_name, job_prompt in (('goblin', GOBLIN), ('grolm', GROLM)):
    JOBS[job_name] = {'prompt': job_prompt, 'refs': GOBLIN_REFS, 'aspect': '1:1', 'size': '1K'}


def generate(name: str) -> None:
    job = JOBS[name]
    refs = [reference(*ref) for ref in job['refs']]
    data = C.call_gemini_edit(C.load_env_key(), MODEL, job['prompt'], refs, job['aspect'], job['size'])
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / f'{name}.png'
    image = Image.open(io.BytesIO(data))
    image.save(out)
    print(out, image.size)


def key_magenta(image: Image.Image) -> Image.Image:
    """Troca o fundo magenta por transparência e tira o rosado da borda."""
    image = image.convert('RGBA')
    pixels = []
    for r, g, b, _ in image.get_flattened_data():
        spill = min(r, b) - g  # quanto o pixel puxa para o magenta
        alpha = 255 if spill <= 40 else 0 if spill >= 140 else round(255 * (140 - spill) / 100)
        if spill > 20:
            cut = spill - 20
            r, b = r - cut, b - cut
        pixels.append((r, g, b, alpha))
    image.putdata(pixels)
    return image


def unlit(scene: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Apaga a lanterna: acender a lamparina é uma escolha do jogo."""
    dark = ImageEnhance.Brightness(ImageEnhance.Color(scene).enhance(0.25)).enhance(0.42)
    mask = Image.new('L', scene.size, 0)
    ImageDraw.Draw(mask).ellipse(box, fill=255)
    return Image.composite(dark, scene, mask.filter(ImageFilter.GaussianBlur(5)))


def export(name: str) -> None:
    source = Image.open(RAW / f'{name}.png')
    if name in SCENES:
        source = source.convert('RGB')
        ratio = 16 / 9
        width = min(source.width, round(source.height * ratio))
        height = round(width / ratio)
        left, top = (source.width - width) // 2, (source.height - height) // 2
        out = PUBLIC / SCENES[name]
        scene = source.crop((left, top, left + width, top + height)).resize((1920, 1080), Image.LANCZOS)
        (unlit(scene, LANTERN) if name == 'camp' else scene).save(out, quality=82, method=6)
    else:
        out = PUBLIC / 'portraits' / f'{name}.webp'
        key_magenta(source.crop(BUSTS.get(name, (0, 0, *source.size)))).resize((PORTRAIT_SIZE, PORTRAIT_SIZE), Image.LANCZOS).save(out, quality=88, method=6)
    print(out, out.stat().st_size)


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == 'export':
        for item in args[1:]:
            export(item)
    elif len(args) == 1 and args[0] in JOBS:
        generate(args[0])
        export(args[0])
    else:
        sys.exit(__doc__)
