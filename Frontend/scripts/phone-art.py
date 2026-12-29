"""Recortes da arte das salas para o celular (public/imagens/phone).

A arte das salas foi pintada para telas deitadas. No celular cada sala mostra só um pedaço dela, na faixa do topo
(`components/layout/PhoneRoom.vue`). Rode de `Frontend/` depois de trocar a arte de uma sala:

    python scripts/phone-art.py
"""

from pathlib import Path

from PIL import Image

import phone_chronicles

ART = Path('public/imagens')
OUT = ART / 'phone'

# nome: (arte, x, y, largura em fração da imagem, proporção largura/altura, largura final em px)
CROPS = {
    'hall': ('Entrada-expandida', 0.27, 0.17, 0.40, 360 / 330, 1080),
    'mural': ('Mural-expandido', 0.14, 0.0, 0.42, 2.4, 1080),
    # a parede inteira do mural; `PhoneMuralStage.vue` prende as chamas a este mesmo corte
    'mural-room': ('Mural-expandido', 200 / 4800, 0.0, 3750 / 4800, 3750 / 2010, 1440),
    'library': ('Projects-expandido', 0.29, 0.0, 0.42, 2.4, 1080),
    # o quadro de campanhas com as duas tochas; `PhoneAgendaStage.vue` prende as chamas a este mesmo corte
    'agenda-room': ('Calendar-expandido', 696 / 3840, 0.0, 2448 / 3840, 2448 / 1693, 1224),
    # o gabinete da mesa para cima, com a tocha e o braseiro; `PhoneDayStage.vue` prende as chamas a este mesmo corte
    'day-room': ('Day-expandido', 427 / 3840, 600 / 2161, 2983 / 3840, 2983 / 1420, 1224),
    # a lousa da oficina entre os estandartes, com a placa em cima; `PhoneEvolutionStage.vue` usa este mesmo corte
    'evolution-room': ('Evolution-expandido', 390 / 3840, 30 / 2160, 3060 / 3840, 3060 / 1557, 1224),
    # o quadro da taverna entre as prateleiras; o pergaminho fica no meio e `PhoneShopStage.vue` usa este mesmo corte
    'tavern-room': ('Shop-expandido', 750 / 3840, 324 / 2143, 2292 / 3840, 2292 / 1167, 1179),
    # a Torre de Vigília: a janela da sala da agenda ao anoitecer e, no pé, a mesa do gabinete
    'tower-room': ('Calendar-expandido', 34 / 800, 451 / 2143, 234 / 800, 2.285, 786),
    'tower-desk': ('Day-expandido', 232 / 800, 1358 / 2161, 336 / 800, 6.4, 1120),
    # a faixa que fecha a estante de Projetos: a poltrona, o tapete e a escrivaninha
    'library-strip': ('Projects-expandido', 0.0, 838 / 1440, 1.0, 786 / 160, 786),
    'plank': ('Mural-expandido', 0.215, 0.36, 0.12, 1, 500),
}


def shop_detail(left, top, width, height, out_width):
    """Um detalhe da taverna, em px da arte inteira: as vinhetas do cardápio, a lareira e o balcão."""
    return ('Shop-expandido', left / 3840, top / 2143, width / 3840, width / height, out_width)


# as vinhetas quadradas do cardápio (`features/shop/utils/vignette.ts`)
for name, x, y, side in (
    ('lute', 2589, 990, 348),
    ('mug', 1295, 1356, 189),
    ('book', 2364, 1356, 252),
    ('jars', 975, 882, 210),
    ('chest', 966, 1152, 228),
    ('bottles', 978, 660, 216),
):
    CROPS[f'tavern-{name}'] = shop_detail(x, y, side, side, 192)
CROPS['tavern-fire'] = shop_detail(3165, 1365, 450, 570, 158)
CROPS['tavern-counter'] = shop_detail(450, 1164, 2520, 456, 1105)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    for name, (art, x, y, w, ratio, width) in CROPS.items():
        image = Image.open(ART / f'{art}.webp').convert('RGB')
        left, top = x * image.width, y * image.height
        crop_w = w * image.width
        box = (round(left), round(top), round(left + crop_w), round(top + crop_w / ratio))
        if box[2] > image.width or box[3] > image.height:
            raise SystemExit(f'{name}: o recorte {box} passa da arte {image.size}')
        target = OUT / f'{name}.webp'
        image.crop(box).resize((width, round(width / ratio)), Image.LANCZOS).save(target, quality=76, method=6)
        print(f'{name}: {target.stat().st_size // 1024} KB')
    for target in (phone_chronicles.room(), phone_chronicles.cotton()):
        print(f'{target.stem}: {target.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
