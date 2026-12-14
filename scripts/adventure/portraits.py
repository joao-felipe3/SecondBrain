"""Retratos do acampamento da Aventura, recortados das artes que o app já tem.

NPCs: vinhetas do Saguão (public/vfx/hall-life). Goblins: primeiro quadro do `idle` do combate.
Uso (na raiz do repositório): python scripts/adventure/portraits.py
"""
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parents[2] / 'Frontend' / 'public'
OUT = PUBLIC / 'sprites' / 'adventure' / 'portraits'
SIZE = 192

# nome: (arquivo, recorte quadrado em pixels da arte de origem)
CROPS = {
    'agda': ('vfx/hall-life/receptionist/a.webp', (56, 8, 232, 184)),
    'brasa': ('vfx/hall-life/hearth-cat/a.webp', (16, 18, 98, 100)),
    'nara': ('vfx/hall-life/planners-table/a.webp', (46, 6, 146, 106)),
    'bram': ('vfx/hall-life/planners-table/a.webp', (158, 16, 258, 116)),
    'goblin': ('sprites/monsters/goblin/attack.webp', (35, 6, 139, 110)),
    'grolm': ('sprites/monsters/goblin/attack.webp', (4096 + 20, 8, 4096 + 150, 138)),
}

OUT.mkdir(parents=True, exist_ok=True)
for name, (source, box) in CROPS.items():
    portrait = Image.open(PUBLIC / source).convert('RGBA').crop(box)
    portrait.resize((SIZE, SIZE), Image.LANCZOS).save(OUT / f'{name}.webp', quality=88, method=6)
    print(name)
