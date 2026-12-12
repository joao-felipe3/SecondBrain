"""Folha de contato para olhar um ator: uma linha por ação, até 12 quadros. Uso: python contact.py monsters/goblin saida.png"""
import sys
from pathlib import Path
from PIL import Image
actor, out = sys.argv[1], sys.argv[2]
root = Path(__file__).resolve().parents[2] / "Frontend" / "public" / "sprites" / actor
rows = []
for f in sorted(root.glob("*.webp")):
    im = Image.open(f).convert("RGBA")
    n = im.width // im.height
    step = max(1, n // 8)
    rows.append([im.crop((i * im.height, 0, (i + 1) * im.height, im.height)) for i in range(0, n, step)][:8])
h = 160
sheet = Image.new("RGBA", (8 * h, len(rows) * h), (110, 110, 110, 255))
for r, frames in enumerate(rows):
    for c, fr in enumerate(frames):
        sheet.alpha_composite(fr.resize((h, h)), (c * h, r * h))
sheet.convert("RGB").save(out)
