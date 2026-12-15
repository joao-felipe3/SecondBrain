"""Cenário do Salão de Crônicas gerado com o Gemini (gasta crédito pago: rode só o que precisar).

Uso (na raiz do repositório):
  python scripts/chronicles_scene.py          # gera o original e limpa a parede (2 chamadas) e exporta
  python scripts/chronicles_scene.py clean    # só tira os pergaminhos do original (1 chamada)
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

RAW = ROOT / 'assets-raw' / 'chronicles' / 'salao.png'
IMAGES = ROOT / 'Frontend' / 'public' / 'imagens'
OUT = IMAGES / 'Chronicles-expandido.webp'
MODEL = 'gemini-3-pro-image'

PROMPT = (
    'Match EXACTLY the illustration style of the reference images: hand-drawn 2D medieval fantasy game art, '
    'dark brown outlines, cel shading with a few flat tones per material, same guild building, same camera '
    '(straight frontal view of a room, eye level). The references are other rooms of the guild: copy the style '
    'and architecture, not their furniture layout. Paint a NEW room: the Hall of Chronicles, the guild archive '
    'where the deeds of the adventurers are written down. Stone walls and dark timber beams, two iron lanterns. '
    'On the LEFT and RIGHT edges, tall wooden bookshelves packed with old tomes and rolled scrolls. At the top '
    'centre, a carved wooden rafter with a hanging banner that shows a quill, and below it plain calm stone '
    'wall. The whole CENTER of the picture is quiet and uncluttered, because three parchment panels are drawn '
    'over it. At the bottom, a plank floor with a rug, and at the lower corners a lectern with an open book and '
    'a candle on one side and a small writing desk with inkwell and quill on the other. Night, candle light: '
    'every material keeps its own colour (grey-beige stone, brown wood, red and blue cloth), and the warm glow '
    'stays close to the flames; no orange wash over the whole image. No people, animals or creatures. No text, '
    'letters, numbers, watermarks, frames or borders.'
)


# o modelo pinta pergaminhos na parede, menores que os painéis da página: uma segunda chamada tira
CLEAN = (
    'Edit this image: remove the three blank parchment sheets on the back wall completely and paint the same '
    'grey-beige stone blocks behind them, continuing the wall and its candle light naturally. Keep everything '
    'else exactly as it is: same framing, beams, lanterns, banner, bookshelves, lectern, desk, rug and floor. '
    'No text, no people.'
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
    painted.save(RAW.with_name('salao-com-pergaminhos.png'))
    call(CLEAN, [painted])


def generate() -> None:
    refs = [reference('Day-expandido.webp'), reference('Calendar-expandido.webp')]
    call(PROMPT, refs)


def export() -> None:
    source = Image.open(RAW).convert('RGB')
    width = min(source.width, round(source.height * 16 / 9))
    height = round(width * 9 / 16)
    left, top = (source.width - width) // 2, (source.height - height) // 2
    scene = source.crop((left, top, left + width, top + height)).resize((2560, 1440), Image.LANCZOS)
    scene.save(OUT, quality=82, method=6)
    print(OUT, source.size, OUT.stat().st_size)


if __name__ == '__main__':
    if sys.argv[1:] == ['clean']:
        clean()
    elif sys.argv[1:] != ['export']:
        generate()
        clean()
    export()
