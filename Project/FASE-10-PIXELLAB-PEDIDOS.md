# Fase 10: os pedidos para o PixelLab

Escrito em 18/12/2026. São os textos da etapa 1 do [plano](FASE-10-PIXELLAB-PLANO.md), prontos para usar quando a
assinatura começar. Ficam em inglês, como na prova.

## Regras que valem para todos

- **Personagem:** modo `v3`, `low top-down`, contorno preto (o script troca depois). Monstros em `south-west`; o herói em
  `south-east`, porque ele olha para o inimigo.
- **Animação:** `skeleton-v3`, uma direção só, de 8 a 12 quadros.
- **Paleta:** fora do pedido. Quem aplica é o `pixellab_actor.py`.
- **Ordem:** gerar parado, aprovar, animar `idle` e `attack`, aprovar, animar o resto.
- **O que a prova ensinou:**
  - dizer a proporção logo no começo do texto (`chibi, very big head`);
  - dizer onde a arma fica e em qual mão;
  - na floresta, pedir cores apagadas, porque o verde sai azulado;
  - pedir a terra embaixo (`lower`) e o piso elevado em cima (`upper`).

## Herói

A base saiu só do texto, no modo `v3` com 88 px, sem enviar o desenho do herói ao PixelLab (personagem
`53ee4f4c-87fc-43b8-9ce3-d7170502f113`). A primeira tentativa, com `brown skin, short curly black hair`, veio com pele clara
e cabelo liso; este é o texto da segunda. O cinza das laterais raspadas do cabelo é corrigido por script (`fade`, em
`actors/aprendiz-pl.json`).

> Base: chibi fantasy adventurer, Black Brazilian young man, dark brown skin on face, arms and hands, very short tightly
> coiled afro hair with faded sides, hair close to the head, round black glasses, thin moustache and small goatee, confident
> friendly smile, slim build with longer legs, cream linen tunic with rolled sleeves, brown leather belt with a small pouch,
> beige trousers, brown leather boots, holding a short wooden training sword in one hand, sword held forward and low, ready
> stance

As outras roupas saem da base aprovada, com `create_character_state`. Todas terminam com
`keep the same face, glasses, hair, goatee and body`. O Escudeiro saiu de primeira (`1fa03818-148e-45fd-9b45-0af937be4635`), com
`same wooden sword in the same hand` acrescentado ao pedido.

| Roupa       | Nível | Pedido                                                                                                                                                               |
| ----------- | ----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escudeiro   |     5 | wearing a quilted blue-grey gambeson with wooden toggles over the cream tunic, leather bracers, beige trousers, brown boots                                          |
| Aventureiro |    10 | wearing a studded brown leather coat with a diagonal strap, one steel pauldron on his left shoulder, blue cloth sash at the waist, dark trousers, steel shin guards  |
| Veterano    |    20 | wearing full polished steel plate armour with a few gold trims, blue tabard with a golden lion hanging from the belt, no helmet                                      |
| Lendário    |    35 | wearing ornate steel plate armour covered in golden engravings, thin golden circlet on the forehead, blue tabard with a golden lion hanging from the belt, no helmet |

| Camada       | Pedido                                                                            |
| ------------ | --------------------------------------------------------------------------------- |
| Manto        | long blue wool cloak with a lighter blue lining, fastened by a round bronze clasp |
| Espada curta | short steel sword with a straight crossguard, brown leather grip and round pommel |

A espada não pode ser pedida sozinha: o PixelLab só separa uma arma de um personagem já desenhado com ela na mão.

O que foi usado em cada ação do Aprendiz, todas com `skeleton-v3`. A direção é `south-east`, menos a fuga, em `south-west`.

| Ação      | Quadros | Movimento                                                                       |
| --------- | ------: | ------------------------------------------------------------------------------- |
| `idle`    |      12 | movimento pronto `idle`, energia 1,2                                            |
| `run`     |       8 | `run`, com a mão da espada presa junto ao quadril em todos os quadros           |
| `attack`  |      10 | `slash`, energia 1,2                                                            |
| `defend`  |      10 | poses escritas: mão à frente do peito, `sword upright in front`                 |
| `hit`     |       8 | `hit`, energia 1,1                                                              |
| `victory` |      10 | poses escritas: braço erguido **para o lado**, para a cabeça não tapar a espada |
| `gather`  |      10 | `pick_up` com a mão esquerda, espada baixa na direita                           |
| `flee`    |       8 | `run`, energia 1,2, com a mesma mão presa e a cabeça virada 20°                 |
| `hide`    |      10 | poses escritas: agachado, olhando de um lado para o outro                       |

**A espada some** quando a mão que a segura fica livre no movimento pronto. Fixar `right_hand` em todos os quadros e dizer no
texto onde a espada está resolve. Na defesa, pedir `blade tilted forward away from the face` e levar a mão mais à frente: com a
lâmina em pé, ela tapou o rosto do Escudeiro. Não citar plantas na colheita: o PixelLab desenha a planta junto.

## Monstros

`idle`, caminhada, `attack`, `hit` e `defeat`. A caminhada, a reação e a derrota repetem as do Grolm, que funcionaram.

| Monstro         | Tamanho | Pedido                                                                                                                                                                                                                          | Ataque                                                    |
| --------------- | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Goblin          |      64 | chibi goblin scout, very big head, skinny body, olive green skin, huge pointed ears, sly yellow eyes, ragged brown hood, small rusty dagger in one hand held low                                                                | quick lunge and stab                                      |
| Slime           |      48 | round blob of translucent dark green slime, two sleepy eyes, dead leaves and a small twig trapped inside, wet highlights, no arms, no legs                                                                                      | squashes down, then springs forward                       |
| Golem           |     104 | chibi stone golem, wide heavy body made of rough grey boulders, tiny head sunk between huge shoulders, glowing orange ore veins in the cracks, long arms with fists near the ground                                             | raises both fists and slams the ground                    |
| Kobold          |      64 | chibi kobold miner, big reptile head with short horns, small hunched body, dull red scales, iron helmet with a lit candle on top, leather apron, holding a small pickaxe in one hand                                            | overhead pickaxe strike                                   |
| Dorn            |      72 | chibi dwarf foreman, very short and very wide, long dark iron-grey braided beard, rusted heavy plate armour, stern glowing orange eyes, huge iron sledgehammer held in both hands                                               | slow wind-up, crushing sledgehammer blow                  |
| Sapo Lanceiro   |      72 | chibi fat toad warrior standing on two legs, wide mouth, murky green and ochre skin, necklace of wet paper notes, reed loincloth, long reed spear in one hand                                                                   | hops forward and thrusts the spear                        |
| Fogo-fátuo      |      48 | floating ball of pale blue ghost fire, mischievous face, flame tongue on top, small trailing sparks, no arms, no legs                                                                                                           | swells up and bursts into a flare                         |
| Morga           |     104 | chibi old swamp witch, hunched back, big nose, wide hat made of twisted roots and moss, tattered dark green and purple robe, gnarled staff covered with many coloured ribbons in one hand                                       | strikes the ground with the staff, casts forward          |
| Armadura Oca    |      96 | chibi empty suit of knight armour walking by itself, no body inside, black void in the open visor, tarnished dark steel, torn grey cloth, longsword in one hand held low                                                        | stiff horizontal sword slash                              |
| Livro Faminto   |      56 | large old leather-bound book standing upright, open like a mouth, torn pages as sharp teeth, ribbon bookmark as a tongue, two eyes on the cover, brass corners, no arms, no legs                                                | leaps and snaps shut                                      |
| O Escriba       |     112 | chibi tall faceless scribe, long dark indigo robe with ink stains, deep hood with only darkness inside, scrolls hanging from the belt, holding a giant white quill as a spear                                                   | sweeps the giant quill in a wide arc                      |
| Cavaleiro Vazio |     144 | chibi fallen noble knight, broad ornate dark steel plate armour with worn gold trim, closed helmet with a faint cold blue glow in the visor, torn dark blue cape with a faded golden lion, large greatsword resting on one side | raises the greatsword and brings it down in a heavy swing |

- Os três sem braços nem pernas (slime, fogo-fátuo e livro) não aceitam o modo `v3` a partir de texto. Primeiro sai o
  desenho parado; depois ele vira personagem pelo modo `pro` e anima por texto.
- O leão dourado da capa do Cavaleiro é o mesmo do Veterano e do Lendário: ele foi da sua guilda.
- Os Ecos da Névoa não têm pedido. São os outros monstros recoloridos por script.

**Animações do goblin:** `idle`, `run` (0,9), `stab` (1,2), `hit` (1,2) e `fall_back`, todas de primeira. A adaga está na mão
**esquerda**: usar `side: left` no golpe e prender `left_hand` na corrida. Conferir a mão da arma na consulta grátis antes de
animar cada monstro.

**Golem:** o pedido da tabela veio como um homem de pedra musculoso (`a130ef0d-6e38-48d1-a699-661e7d012968`). A segunda versão
(`32ac2426-d6dc-4034-941b-a1c341c4c90e`) acertou com este texto:

> chibi rock monster, squat and very wide, a walking pile of rough irregular brown-grey boulders stacked together, not human,
> no muscles, no neck, the head is just a small round rock sunk low between two giant shoulder boulders, no mouth, no nose,
> only two small glowing orange eyes in a dark crack, glowing orange ore veins in the gaps between the rocks, very long arms
> ending in huge round boulder fists touching the ground, very short stubby legs, patches of dark moss on the shoulders

A versão 2 foi a escolhida. Animações: `breathe_heavy` (0,7), `walk` (1,1), `cast_down` (1,1), `hit` e `fall_forward`, todas de
primeira.

**Cavaleiro Vazio:** pedido com 128 px, não 144 (`2dc3209f-239e-4e3b-8b8a-7f25cff42292`), de primeira. A paleta
dele tem aço e ouro gastos (tom 1). Animações: `breathe_heavy` (0,7), `walk` (1,0) e `hit` com `right_hand` presa, `chop` (1,1) e
`slump_knees` com a mão da espada à frente, para ele cair apoiado nela. No `chop`, os quadros 0 e 9 vieram com a espada
duplicada ou borrada e ficam fora da folha. Texto usado:

> chibi fallen noble knight, big head and broad stocky body, ornate dark steel plate armour with worn gold trim, closed helmet
> with a faint cold blue glow in the visor slit, torn dark blue cape with a faded golden lion, holding one large greatsword in
> the right hand, blade pointing down at his side, left hand empty, standing ready

**Slime:** não precisa virar personagem. `create_image_pixen` (80 px, 1 geração) desenha, e `animate_image` anima a imagem solta.
Pedir o ataque só por texto fez nascer braços. O que funcionou: montar por script a pose achatada e a do bote, e pedir só o
caminho entre elas (`last_frame_url`, 6 quadros, 1 geração por trecho). O texto fala da gelatina, nunca em atacar. Parado, andar e
dano são o desenho parado deformado por script (`slime_poses.py`), sem gasto. A versão escolhida foi a 2
(`f6a7eba3-6e5f-467b-9de5-054de0ccc24b`), feita com 63 px de altura e reduzida para 41, porque ficou grande demais ao lado do
herói. Reduzir no fim ficou limpo. Texto usado:

> slime monster seen in 3/4 view turned to the left, wide lazy blob of translucent moss green jelly melting into a flat puddle
> base, drooping sleepy yellow eyes with heavy eyelids, brown autumn leaves and a small twig trapped inside the see-through
> body, wet highlights, no arms, no legs, fantasy RPG enemy sprite

**Testes com o saldo grátis (18/12/2026):** o goblin saiu de primeira (`84306eac-ea47-4d70-8bf1-5dbd6a135829`). O slime
veio com perninhas, sem as folhas por dentro e com um risco laranja; refazer pedindo `smooth flat bottom, puddle base`.

## Cenários

**Novo caminho (18/12/2026):** pedir a cena inteira com `create_image_pixen`, 480×272, `high top-down`, `highly detailed`, por
1 geração. Sai na mesma resolução dos personagens, com luz e composição prontas, e dispensa tileset e objetos. Dizer
`large empty flat … filling the whole center and the whole foreground, nothing in the foreground, no fence` e
`no characters`; pôr cada objeto `at the back`, `on the far left` ou `on the far right`. Pedir o trono `empty`: sem isso nasceu
um goblin sentado nele. As três cenas escolhidas usam a semente 41. Para o lugar parecer grande, pôr a multidão longe:
`far behind it, in the distance, a hillside covered with hundreds of tiny tents`, com `low top-down` e o chão em
`the whole lower two thirds`; pedir muitas tendas sem dizer a distância cerca a luta e tapa os lutadores. A tabela abaixo é o caminho antigo e ainda serve de
lista do que cada cena precisa ter.

Personagens das Minas: kobold `bc639267-cd3e-4db4-a9fa-3e958b1b44fd` (68 px, picareta na mão direita), com os cinco
movimentos; a queda de costas (`fall_back`) parava no ar por causa do rabo, e a usada é a `fall_forward`, até o quadro 7.
Dorn foi recusado com 112 px (`f5cacff5-fa8b-4f44-96e5-e4227b30150f`), porque um anão gigante não faz sentido. Com 88 px
(`e9507524-3036-4750-acef-e3976928226a`) ainda empatava com o herói. Com 72 px, a versão de marreta grande
(`1f037578-6265-4e10-a58d-58359794eff5`) ficou de reserva, e a escolhida foi a da fornalha nas costas (`f3a9f7d2-0670-43bb-9a42-b8a85213b807`), animada de primeira.

Pântano, escolhidos e animados de primeira: Sapo Lanceiro `1a115dde-f335-4feb-93f4-75f0c4193ef2` (72 px, lança na mão
**esquerda**: `stab` com `side: left`), Morga `cf134751-1626-4ec9-a546-aa952cb2dc44` (84 px, curvada, com fitas no cajado;
`chop` no ataque e `slump_knees` na derrota) e Fogo-fátuo `b2e2bb6f-81bd-4af6-9cb7-e27a3d4735e8`, imagem solta de 64 px
numa tela de 88 px, animada com `animate_image` por 1 geração cada movimento, com o primeiro quadro repetido no fim para
fechar o ciclo. No dano ele veio com riscos de golpe desenhados: não citar `struck` nesse tipo de pedido. Cenas: trilha
`47a37808-bfc2-4eb5-8b19-a2bb1ec72ee4` e casa da bruxa `c0d40838-d24a-4710-a88b-03c741d8e167`. Recusados: Morga
`fca62694-278b-48b0-a25d-4ab9afbadfdc`, Fogo-fátuo `10824649-f948-460f-9484-a50a53433f82` e as cenas
`6c2bbb75-4fd1-45d9-88fd-20899bfca55f` e `2cf2d2ce-bea4-4361-b833-17bcfb917c79`.

Ruínas, escolhidos e animados: Armadura Oca `fd95f83e-42f7-4f3c-b51b-bee2c49353ee` (80 px, espada na mão direita; a paleta
troca os cinzas azulados por neutros) e O Escriba `2bc8678d-e735-4f98-9cc4-d99856e5e505` (96 px, pena gigante na mão direita:
pedir a pena logo no começo do texto). O `sweep` entortou a espada da Armadura, e o ataque dela é o `chop`. Na pena, o `stab`
pôs as plumas na frente; a estocada usada são os quadros 0 a 4, 7 e 8 do `sweep`. Cenas: pátio
`d62d49c6-234b-4e1d-bb63-d1ca3c1988f4` e biblioteca `514897d2-8441-4e03-834a-973556d06041`, com os lutadores mais abaixo.
Recusados: Escriba `a2b7a611-aa95-448c-aa1c-f410d44bcec5` (pena pequena) e as cenas `1bb941a6-8b7c-4d82-a392-430171d20550` e
`79968189-d03f-4aae-93ac-1648129305c3`.

Livro Faminto: o escolhido foi o da boca de crocodilo (`37686b22-b97a-45c6-acc2-b9307f0729bc`), usado no tamanho em que saiu,
numa tela de 88 px, com `animate_image` por 1 geração cada movimento. A mordida boa veio de `the upper cover rises high to open
the mouth wide, then slams down fast on the lower cover`; citar `leaps` e `snaps` espalhou línguas pela tela. O parado e o dano
vieram com riscos, e `book_frames.py` os refaz com os quadros limpos. Recusados: `de3cd6b3-dade-4cc9-8172-58a9a42bb3f3`,
`17066916-abe9-4419-9df8-efad26cfca2d`, `7947a5ed-2d75-459e-9305-414ada8ed287`, `1191222d-492b-4ce7-b0ec-29e13acd235b` e
`8798d53c-f122-46d4-8d2b-aef0162c238b`.

Final e acampamento, escolhidos: estrada `2edf3597-6935-448d-9db6-de0dd1555ce0`, salão
`8b78e372-438b-43df-b5af-5ad0b2679c65` e pausa `9f39acb5-316a-4595-8d92-02fc24f733d6`. Mesmo com `no fire, dead candles`, as
tochas do salão vieram acesas e são apagadas por `scene_pixen.py`. Recusados: `578bc472-88fb-44f1-bf6a-0910366bf2b3`,
`549e7f34-2e13-44b4-bc3e-7a781c134824` e `3a7c87f2-2074-440b-b64a-f98065ca0201`.

Ecos da Névoa: feitos por `mist_echo.py` com as folhas prontas dos 12 monstros, sem gasto. Quem mudar a folha de um monstro
precisa rodar o script de novo.

Mapa da campanha, escolhido (`create_image_pixen`, 480 × 272, `high top-down`): 2 `8d472bd3-a4aa-4f8a-a5ab-57a65a282474`.
Recusados: 1 `7c2a73de-65bc-4e6c-b9e3-b9b775c0c8d6`, 3 `09f4100f-5afc-4e8d-a1e4-68cc0d9c13a4` e 4
`9c09cc3a-7350-4741-93ad-a201b933c533`. Todos vieram com estradas, mesmo com `no path, no roads`, e a trilha do herói segue as do
mapa 2. A ponte para as ruínas, a névoa e o medalhão são feitos por `campaign_map.py`.

Marcos, escolhidos (48 × 48, sem fundo, `low top-down`): floresta `a82744f1-683f-4909-a971-9f387f62eb81`, minas
`fe933bca-463c-4fa5-b7d8-17091c815497`, pântano `00edee69-509a-4d90-ba77-3c1c0daac0eb`, ruínas
`0a448557-62ac-4454-875d-aa0ab58d5695` e salão `e10f4de9-9e41-48af-8d61-e0baea7aa65a`. Refeitos por causa do tamanho: ruínas
`bf1d2f88-6650-41f0-8806-aad4d1f47240` e salão `c399a574-fb6c-4dc9-a985-a37d25551082`. Os fechados saem dos abertos, por script.

Tileset de 16 px, `high top-down`. Cada objeto é um `create_map_object`. Todos terminam com
`dark, muted colours, crisp pixel art`.

| Região      | Tileset (embaixo → em cima)                          | Objetos da trilha                                                                                                                                               | Objetos da arena                                                                                          |
| ----------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Floresta    | pronto                                               | prontos                                                                                                                                                         | wooden palisade, hide tent, war drums, campfire, great bronze bell on a wooden frame, goblin totem        |
| Minas       | packed grey-brown mine floor → rough dark rock ledge | wooden support beam, mine cart full of ore, broken rail track, blue crystals, glowing mushrooms, hanging lantern                                                | cold stone forge, big anvil, hanging iron chains, rack of unfinished weapons                              |
| Pântano     | dark still swamp water → muddy moss bank             | crooked dead tree, reeds, plank walkway, lily pads, lantern on a pole                                                                                           | witch hut on stilts, bubbling cauldron, branch with hanging ribbons, pile of old letters, mossy stump     |
| Ruínas      | cracked pale stone paving → overgrown grass and ivy  | broken marble column, faceless statue, ivy-covered arch, fallen stone blocks, stone bench                                                                       | tall ruined bookshelf, broken pipe organ, lectern with an open book, pile of torn books, candle stand     |
| Final       | cold grey flagstones → pale grey mist-covered ground | torn blue banner with a faded lion, broken guild signpost, abandoned cart, leaning iron lamp post, snapped sword                                                | unlit stone fireplace, long empty wooden table, empty chairs, dusty reception counter, blank notice board |
| Acampamento | o chão da região                                     | small campfire with embers, canvas tent, log seat, backpack with bedroll, cooking pot, hanging lantern, stacked firewood, herb bundle, folded map, wooden crate | não tem                                                                                                   |

## Mapa da campanha

`create_image_pro`, 480×270:

> old parchment fantasy map seen from above, pixel art, dark pine forest in the lower left, rocky mountain with a mine
> entrance on the left, murky swamp with crooked trees in the centre, ruined stone city on a hill in the upper right, lone
> dark hall on a far cliff at the right edge, rivers and hills between them, muted ink and sepia colours, no text, no
> letters, no path, no icons

Os marcos são dez objetos de 32 px, um aberto e um fechado por região: `bronze bell`, `mine cart`, `lantern with ribbons`,
`open book` e `lion banner`. O fechado é o mesmo objeto, de pedra e coberto de hera.
