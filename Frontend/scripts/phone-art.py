"""Recortes da arte das salas para o celular (public/imagens/phone).

A arte das salas foi pintada para telas deitadas. No celular cada sala mostra só um pedaço dela, na faixa do topo
(`components/layout/PhoneRoom.vue`). Rode de `Frontend/` depois de trocar a arte de uma sala:

    python scripts/phone-art.py
"""

from pathlib import Path

from PIL import Image, ImageEnhance, ImageOps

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
    # a arena no mapa de Athenodora: o topo do Campo de Treino, que ainda não tem uma sala pintada
    'training-arena': ('city/athenodora-map', 715 / 2752, 500 / 1536, 750 / 2752, 1500 / 690, 1000),
    # a bancada da Cozinha, da janela ao livro de receitas: o topo da Casa (`PhoneHouseHome.vue`)
    'house-kitchen': ('Cozinha-expandido', 30 / 3840, 1080 / 2161, 1560 / 3840, 1560 / 627, 1000),
    # as caixas de fruta e a barraca, sem o toldo: o topo do Mercado (`PhoneMarketHome.vue`)
    'market-stall': ('Mercado-expandido', 0.0, 1003 / 2161, 1092 / 3840, 1092 / 446, 1000),
    # o canto da poltrona na biblioteca, com a estante e o baú: a entrada do Quarto (`PhoneRoomGate.vue`) e, mais de perto,
    # o topo dele (`PhoneRoomHome.vue`), até ter uma sala pintada
    'room-door': ('Projects-expandido', 0.0, 411 / 1440, 828 / 2560, 828 / 853, 1000),
    'room-corner': ('Projects-expandido', 0.0, 733 / 1440, 1043 / 2560, 1043 / 442, 1000),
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

ACADEMY = 'academy/academia-salao'


def academy_detail(left, top, width, height, out_width):
    """Um pedaço do salão da Academia, em px da arte com 2576 de largura."""
    return (ACADEMY, left / 2576, top / 1449, width / 2576, width / height, out_width)


# a mesa dos sábios (globo, luminária, busto e mapa) e o livro do púlpito, no topo das páginas da trilha
CROPS['academy-room'] = academy_detail(1772, 790, 802, 338, 1080)
CROPS['academy-book'] = academy_detail(1985, 930, 575, 205, 1000)
# o topo de cada ferramenta: o objeto dela fica à direita, longe do título (`PhoneAcademyPage.vue`)
for name, x, y, width in (
    ('map', 1618, 757, 824),  # o mapa da parede: Roteiro
    ('books', 337, 1133, 541),  # a pilha de livros: Materiais
    ('sage', 1674, 824, 644),  # o busto: Tutor
    ('scrolls', 1217, 1072, 515),  # os pergaminhos: Cartões
    ('quill', 595, 1042, 541),  # a pena e o tinteiro: Quizzes
    ('window', 663, 309, 889),  # a rosácea: Progresso
    ('owl', 1744, 1113, 824),  # a coruja do púlpito: os ajustes da trilha
):
    CROPS[f'academy-{name}'] = academy_detail(x, y, width, width * 92 / 393, 786)

# os medalhões da trilha numa tira só, na ordem de `PhoneAcademyMedal.vue`: centro e lado
ACADEMY_MEDALS = (
    (2310, 820, 175),  # o mapa da parede
    (718, 1188, 120),  # a pilha de livros
    (2388, 1046, 205),  # o livro aberto
    (2142, 892, 125),  # o busto
    (1622, 1150, 120),  # os pergaminhos
    (972, 1108, 118),  # a pena e o tinteiro
    (1288, 98, 190),  # a árvore da rosácea
    (1870, 1030, 165),  # o globo
    (2366, 1180, 130),  # a coruja
)
MEDAL_SIDE = 144


# os medalhões do Campo de Treino, na ordem de `PhoneTrainingMedal.vue`: arte, canto de cima e lado, em px da arte inteira
TRAINING_MEDALS = (
    ('city/athenodora-map', 952, 340, 105),  # o relógio da torre: Semana
    ('Evolution-expandido', 3130, 1528, 400),  # as plantas crescendo: Evolução
    ('Day-expandido', 2822, 1440, 422),  # o braseiro: Cardio
    ('Evolution-expandido', 660, 1283, 238),  # a ampulheta: Ciclo
    ('Day-expandido', 330, 1190, 354),  # a armadura: Exercícios
    ('Evolution-expandido', 376, 1260, 322),  # as poções: Dor
)

# os medalhões da Casa, na ordem de `PhoneHouseMedal.vue`: arte, canto de cima e lado, em px da arte inteira
HOUSE_MEDALS = (
    ('Cozinha-expandido', 859, 725, 330),  # o quadro com as sete etiquetas: Cardápio
    ('Cozinha-expandido', 1758, 1264, 380),  # o prato na bancada: O que comi
    ('Cozinha-expandido', 997, 1165, 430),  # o livro no apoio: Receitas
    ('Cozinha-expandido', 2399, 1132, 400),  # a balança: Revisão
    ('Mercado-expandido', 326, 1418, 740),  # a cesta de compras: Mercado
    ('Cozinha-expandido', 2686, 286, 340),  # a lanterna acesa: Quarto
    ('Cozinha-expandido', 2705, 925, 370),  # o avental: Perfil
    ('Cozinha-expandido', 3278, 1330, 460),  # o caldeirão no fogo: a refeição escolhida
)

# os medalhões do Mercado, na ordem de `PhoneMarketMedal.vue`
MARKET_MEDALS = (
    ('Mercado-expandido', 432, 1476, 600),  # a cesta cheia: a lista
    ('Mercado-expandido', 672, 732, 348),  # os potes na prateleira: Despensa
    ('Mercado-expandido', 2988, 1464, 492),  # o caldeirão no fogo: Cozinhar
    ('Mercado-expandido', 2892, 684, 240),  # a lanterna acesa: Lembretes
    ('Mercado-expandido', 3324, 684, 288),  # a placa da casa: Cardápio
)

# os medalhões do Quarto, na ordem de `PhoneRoomMedal.vue`; o último número clareia as artes mais escuras
ROOM_MEDALS = (
    ('Day-expandido', 1223, 1271, 322, 1.25),  # a carta e a pena: Assuntos
    ('Projects-expandido', 2152, 875, 291, 1.25),  # as anotações na mesa: a página da pessoa
    ('Evolution-expandido', 3290, 1455, 360, 1.25),  # as flores: Cuidado
    ('Shop-expandido', 3157, 844, 284),  # o baú: Presentes
    ('Shop-expandido', 2484, 967, 398),  # o alaúde: Encontros
    ('Day-expandido', 2276, 1403, 247),  # o livro: Diário
)


def medal_strip(name, medals) -> Path:
    strip = Image.new('RGB', (MEDAL_SIDE * len(medals), MEDAL_SIDE))
    for index, (art, left, top, side, *light) in enumerate(medals):
        image = Image.open(ART / f'{art}.webp').convert('RGB')
        box = tuple(round(v) for v in (left, top, left + side, top + side))
        medal = image.crop(box).resize((MEDAL_SIDE, MEDAL_SIDE), Image.LANCZOS)
        if light:
            medal = ImageEnhance.Brightness(medal).enhance(light[0])
        strip.paste(medal, (index * MEDAL_SIDE, 0))
    target = OUT / f'{name}.webp'
    strip.save(target, quality=80, method=6)
    return target


def academy_medals() -> Path:
    scale = Image.open(ART / f'{ACADEMY}.webp').width / 2576
    return medal_strip(
        'academy-medals',
        [
            (ACADEMY, (x - side / 2) * scale, (y - side / 2) * scale, side * scale)
            for x, y, side in ACADEMY_MEDALS
        ],
    )


# o topo de cada página do Campo de Treino: (arte, x, y, largura, espelhar). O desenho fica à direita, longe do título.
TRAINING_TOPS = {
    'week': ('city/athenodora-map', 560, 318, 560, False),
    'plants': ('Evolution-expandido', 2400, 1560, 1230, False),
    'fire': ('Day-expandido', 2290, 1420, 1080, False),
    'cycle': ('Evolution-expandido', 640, 1245, 1000, True),
    'arms': ('Day-expandido', 300, 1175, 960, True),
    'potions': ('Evolution-expandido', 370, 1265, 1000, True),
}


# o topo de cada página da Casa, todos da Cozinha pintada
HOUSE_TOPS = {
    'plan': ('Cozinha-expandido', 408, 787, 816, False),
    'intake': ('Cozinha-expandido', 1152, 1325, 1056, False),
    'recipes': ('Cozinha-expandido', 240, 1219, 1296, False),
    'review': ('Cozinha-expandido', 1416, 1140, 1600, False),
    'profile': ('Cozinha-expandido', 1992, 763, 1200, False),
}

# o topo de cada página do Mercado
MARKET_TOPS = {
    'list': ('Mercado-expandido', 0, 1152, 1092, False),
    'pantry': ('Mercado-expandido', 0, 804, 1092, False),
    'cook': ('Mercado-expandido', 2328, 1536, 1248, False),
}

# o topo de cada lugar do Quarto
ROOM_TOPS = {
    'letters': ('Day-expandido', 560, 1290, 1080, False),
    'person': ('Projects-expandido', 1700, 868, 800, False),
    'care': ('Evolution-expandido', 2620, 1500, 1160, False),
    'gifts': ('Shop-expandido', 2560, 850, 960, False),
    'dates': ('Shop-expandido', 1900, 1000, 1000, False),
    'journal': ('Day-expandido', 1560, 1400, 1080, False),
}


def page_top(room: str, name: str, spec) -> Path:
    art, x, y, width, mirror = spec
    box = (x, y, x + width, y + round(width * 0.24))
    image = Image.open(ART / f'{art}.webp').convert('RGB').crop(box)
    target = OUT / f'{room}-{name}.webp'
    image = ImageOps.mirror(image) if mirror else image
    image.resize((1000, 240), Image.LANCZOS).save(target, quality=76, method=6)
    return target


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
    for target in (
        phone_chronicles.room(),
        phone_chronicles.cotton(),
        academy_medals(),
        medal_strip('training-medals', TRAINING_MEDALS),
        medal_strip('house-medals', HOUSE_MEDALS),
        medal_strip('market-medals', MARKET_MEDALS),
        medal_strip('room-medals', ROOM_MEDALS),
        *(page_top('training', name, spec) for name, spec in TRAINING_TOPS.items()),
        *(page_top('house', name, spec) for name, spec in HOUSE_TOPS.items()),
        *(page_top('market', name, spec) for name, spec in MARKET_TOPS.items()),
        *(page_top('room', name, spec) for name, spec in ROOM_TOPS.items()),
    ):
        print(f'{target.stem}: {target.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
