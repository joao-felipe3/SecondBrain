"""Cenário do Salão de Crônicas gerado com o Gemini (gasta crédito pago: rode só o que precisar).

Uso (na raiz do repositório):
  python scripts/chronicles_scene.py          # gera o original (1 chamada) e exporta
  python scripts/chronicles_scene.py clean    # só tira os papéis do quadro do original (1 chamada)
  python scripts/chronicles_scene.py export   # só converte o original, sem chamada

O original fica em assets-raw/chronicles/ (fora do git). O estilo vem das artes das outras salas.
"""
import io
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'Frontend' / 'scripts' / 'hall-life'))
import common as C  # noqa: E402  (cliente do Gemini do pipeline do Saguão)

RAW = ROOT / 'assets-raw' / 'chronicles' / 'salao-quadro.png'
IMAGES = ROOT / 'Frontend' / 'public' / 'imagens'
OUT = IMAGES / 'Chronicles-expandido.webp'
MODEL = 'gemini-3-pro-image'

PROMPT = (
    'Match EXACTLY the illustration style of the reference images: hand-drawn 2D medieval fantasy game art, '
    'dark brown outlines, cel shading with a few flat tones per material, same guild building, same camera '
    '(straight frontal view of a room, eye level, camera pulled back so the whole wall and the floor are '
    'visible). The references are other rooms of the guild: copy the style and architecture, not their '
    'furniture layout. Paint a NEW room: the Hall of Chronicles, the guild archive where the deeds of the '
    'adventurers are written down. Stone walls, dark timber beams, two iron lanterns. In the CENTRE of the back '
    'wall, a very large wooden notice board, about three metres wide and two metres tall, made of thick dark '
    'planks with a heavy carved timber frame, a wide empty flat surface with only a few iron nails, small '
    'rope loops and a pair of iron hooks along the top; the board surface is completely EMPTY and clear, with '
    'no papers, no notes, no scrolls and no writing on it. Hanging above the board, a small banner with a quill. '
    'Human scale cues so the board reads as a big piece of furniture: a wooden stool, a barrel and a stack of '
    'old crates at its foot, a wooden ladder leaning against the wall at one side, a plain wooden door at the far '
    'left, and one low bookshelf with a few tomes at the far right. The whole room is calm and uncluttered. Plank '
    'floor with a worn rug. Night, candle light: every material keeps its own colour (grey-beige stone, brown '
    'wood, red and blue cloth), and the warm glow stays close to the flames; no orange wash over the whole image. '
    'No people, animals or creatures. No text, letters, numbers, watermarks or borders around the image.'
)


# se o modelo pintar papéis no quadro mesmo assim, uma segunda chamada os tira (só com `clean`)
CLEAN = (
    'Edit this image: remove every paper, note and scroll from the wooden notice board so its planks are '
    'completely empty, and keep everything else exactly as it is: same framing, beams, lanterns, banner, stool, '
    'barrel, crates, ladder, door, bookshelf, rug and floor. No text, no people.'
)


def reference(name: str) -> Image.Image:
    image = Image.open(IMAGES / name).convert('RGB')
    return image.resize((1600, round(image.height * 1600 / image.width)), Image.LANCZOS)


def call(prompt: str, refs: list[Image.Image]) -> None:
    data = C.call_gemini_edit(C.load_env_key(), MODEL, prompt, refs, '16:9', '2K')
    RAW.parent.mkdir(parents=True, exist_ok=True)
    Image.open(io.BytesIO(data)).save(RAW)


def clean() -> None:
    painted = Image.open(RAW).convert('RGB')
    painted.save(RAW.with_name('salao-quadro-com-papeis.png'))
    call(CLEAN, [painted])


def generate() -> None:
    refs = [reference('Day-expandido.webp'), reference('Calendar-expandido.webp')]
    call(PROMPT, refs)


# o quadro ocupa o meio da pintura: o enquadramento chega perto dele (frações da imagem original)
CROP_LEFT, CROP_TOP, CROP_WIDTH = 0.167, 0.258, 0.667


def export() -> None:
    source = Image.open(RAW).convert('RGB')
    width = round(source.width * CROP_WIDTH)
    height = round(width * 9 / 16)
    left, top = round(source.width * CROP_LEFT), round(source.height * CROP_TOP)
    scene = source.crop((left, top, left + width, top + height)).resize((2560, 1440), Image.LANCZOS)
    scene.save(OUT, quality=82, method=6)
    print(OUT, source.size, OUT.stat().st_size)


if __name__ == '__main__':
    if sys.argv[1:] == ['clean']:
        clean()
    elif sys.argv[1:] != ['export']:
        generate()  # a limpeza só roda se a pintura vier com papéis: `python scripts/chronicles_scene.py clean`
    export()
