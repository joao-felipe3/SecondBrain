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

Peça rígida de cabeça, em teste: `edit_image_pixen` sobre o primeiro quadro parado do Aprendiz (136 × 136), pedindo a peça e
`do not change the face, glasses, body, clothes, sword or pose`. `head_gear.py` recorta a peça da aba para cima e a prende à cabeça
em todos os quadros das duas roupas. À espera da escolha: marrom `6bc25ad8-5305-43cc-bb66-f02922dc209d` e com pena
`0c63cf45-8e23-4b86-a3b7-a247b8a6bd91`. Recusados por tamanho: `1210968f-59c6-4e2b-90ad-77ea1b269d28` e
`67bf2cf0-b41a-4567-9482-1deb394bdff8`. O gorro verde `27e22276-5f79-4f7c-a4e5-036f47804ad9` veio como capuz. Pedir que o chapéu
cubra o cabelo faz ele crescer: pedir `small`, `as wide as his hair` e `hair shows at the sides`.

Familiares, escolhidos (`create_image_pixen`, 48 × 48, sem fundo, `low top-down`, `south-east`): gato
`9b5ef5c1-48f5-4046-bf7e-baefc17c03fa` e foguinho `61f2275c-14b3-429f-8ed0-505ab4952d7f`. O sapinho
`86a2e1c1-739c-41de-affe-bc778d30e245` e o livrinho `b2d9992d-9ff0-4694-9938-618dad90fbc3` chegavam à cintura do herói e foram
redesenhados em 36 × 36 com `edit_image_pixen` (`fecc244c-b8e4-4c47-a5cf-cd7c69ebc424` e `e21147aa-d4ff-449d-a216-8382d0f51393`); o
olho direito do livrinho foi retocado à mão. Recusados: `395e1c77-3f94-48a5-a4da-4af751cd6adf`,
`5767a4d2-d52a-477e-91a5-ba4999f1fa15`, `8e2f63e6-d2b5-47fd-bf4f-539d9ca8ac94` e `8aade8dc-ab3d-4d0e-8ad7-6f596fde4c1a`.

As animações são `animate_image`, 1 geração cada, com o desenho parado também como último quadro para fechar a repetição (menos no
andar do gato e do foguinho). `familiars.py` tira as bolhas que vieram sobrando e junta as folhas.

| Familiar | Parado                                 | Andando                                | Comemorando                            |
| -------- | -------------------------------------- | -------------------------------------- | -------------------------------------- |
| Gato     | `55fe5d25-b9a8-42f1-b986-cf991c93621c` | `403bd111-076b-412f-8960-815545319b59` | `b1ca0c36-5d45-4f11-88a3-8d4d82649c17` |
| Foguinho | `544ad735-9b0e-471e-9a50-3c401d21fb07` | `2ce38244-d1cc-4776-9ce5-0e9211f9889c` | `f0cb4e5f-fa2f-4f67-adaa-4625412cf1e6` |
| Sapinho  | `6fc77ecb-71ba-43a9-b3d1-1d5991ed971b` | `d177b33a-4440-4b44-b364-31eee5b1a55d` | `a2d1189f-b2ec-421a-9bf3-1e89e44344ab` |
| Livrinho | `43a5f672-e585-4203-8a9a-5b9277264201` | `07b81c00-c556-485f-902c-2d836655cbb6` | `a6baaa57-ad22-42fa-8641-e10947178b89` |

Personagens da história, aprovados parados (`create_image_pixen`, sem fundo, `low top-down`, `south-west`, contorno
preto). O modelo foi a pintura do Saguão, descrita em texto. A primeira versão da Nara, do Ivo e do Pip saiu com rosto infantil;
a segunda pede adulto, "small realistic eyes" e "no ground shadow". A Brasa foi refeita para a lamparina aparecer.

| Personagem   | Tamanho | Semente | Aprovado                               | Versão anterior                        |
| ------------ | ------- | ------- | -------------------------------------- | -------------------------------------- |
| Mestra Agda  | 88      | 41      | `30911c1d-2e26-4056-bd1c-a226849660c4` | —                                      |
| Brasa        | 48      | 57      | `244203b4-ecf6-43c4-ae82-46c4952b32c1` | `806984bc-adc7-4777-8e75-3c4a33dbdeac` |
| Nara         | 88      | 57      | `7866b022-d25a-4c0c-9230-ab6c933f58cc` | `b60427ba-1cae-4cdc-b270-6f6fd0fe82cf` |
| Bram         | 96      | 41      | `965ec9ad-1810-40a9-8480-54b6180c027d` | —                                      |
| Gloin        | 72      | 41      | `70b7c111-2f62-4972-ab48-bbcb50e681f4` | —                                      |
| Korga        | 112     | 41      | `2a1ddc64-c46e-4925-af2b-a967fdaf0a68` | —                                      |
| Pip          | 60      | 57      | `0d89abc6-f652-43e0-aee5-ce4fa12b5d47` | `60e5cb58-ab08-4c93-992e-f6dcff0a0e78` |
| O arquivista | 96      | 41      | `0cc4b559-5039-4a7b-8d00-7615369db13a` | —                                      |
| Ivo          | 88      | 57      | `338aaba1-4a0a-4877-85de-6abb9458d8f4` | `b7ccc2ce-9c19-4841-ab9d-0ead84d88f4d` |
| Aldren       | 96      | 41      | `7d6029d3-9685-4d20-9c65-cbcaa48c522a` | —                                      |

As animações são `animate_image`, com o desenho parado também como último quadro e o recorte justo ao corpo para caber em 1 geração
(o aceno da Korga custou 2). Os retratos são `create_image_pixen`, 96 × 96, sem fundo, `highly detailed`, sementes 7 e 11, começando por
"pixel art RPG dialogue portrait, head and shoulders of…". Ampliar o recorte do rosto com `edit_image_pixen` não acrescenta detalhe
(`a4fe06a8-bd5b-47e2-93e4-6ebfd2e4d493` e `0d69900a-2c2c-4d69-9c0a-73dedf7f84f5`, este com um balão de fala inventado).
`story_people.py` junta as folhas.

| Personagem | Parado                                 | Gesto                                  | Retrato                                |
| ---------- | -------------------------------------- | -------------------------------------- | -------------------------------------- |
| agda       | `e8861591-731a-4e99-9da1-a65cce984c7e` | `d2b88be5-c809-44a0-a872-c9ba3511348d` | `f545de3b-afb8-4a97-960b-4137afa67a9d` |
| brasa      | `a1d85330-957d-42e4-b883-0461c46bcaa3` | `dab10260-bd70-43aa-b087-67e8197a9b14` | `f2499e2f-ec42-4ef1-9526-8ff6d442eee2` |
| nara       | `6b13398c-4e78-4ba7-9626-103e545a32d4` | `f93e292f-c3ad-455e-bcb8-16351741f7a1` | `826a4f92-f6cf-4866-bd34-f62e3a5dba67` |
| bram       | `bbe2f80d-dc74-46bd-930b-73dceb28b39c` | `a57aed62-6036-4929-8836-514697049a39` | `17a52bdb-799c-4203-9478-0d4824819709` |
| gloin      | `c1e29ecc-f2a3-45c7-8041-38f66dfb4a4b` | `1449ec23-b2c0-4218-a5ea-6cb19333f446` | `5e82f2a8-e87d-41b5-af0b-b93cee1260c0` |
| korga      | `3f710798-5ee9-476a-90db-6ba0517f7155` | `9fd87177-53e6-4b74-90b4-b6aa1e7f7d39` | `c8cbd325-da8c-4361-9241-8bc390e7e56f` |
| pip        | `a7857fed-e74c-491f-97c3-6077783cb417` | `2f10a4a1-f6cd-46d5-89cd-ea3e136b1f41` | `e7308f85-aac1-47f6-b665-c7122f8c5ca4` |
| arquivista | `eb74f0ec-6dab-40f2-82bc-91b79bd88dc1` | `10ff968f-dd67-4a69-b2e0-98352c4b0472` | `dfe4b89c-922e-4594-94ca-54159ae20fdd` |
| ivo        | `47275fc1-bd52-4a6f-9d20-45837b39c1be` | `f117cf33-73ff-4ea7-bdf7-932b3bccb9f9` | `5c51461f-3a4e-48d3-9e03-09ec52cb291f` |
| aldren     | `84c5eee8-7cfd-4b29-883b-2fe5d75a9694` | `93a2289d-2682-468b-8929-25d6fcae4563` | `63b35486-babe-4f10-84e7-7043ee711a71` |

Recusados: gesto do Gloin com clarão amarelo `e0fbcadd-25c6-4607-acdf-b487971be1bb`; retratos da Agda
`f0294949-d298-4d9f-9e4b-d24c0e7787be`, da Brasa `fc59fd92-f475-4b8f-b3fc-c3eb2b15978c`, da Nara
`5b6b52ac-76c0-4d3a-9a84-f15fab3a88d8` e do Pip `9aae74e4-6cdc-4cb0-bf4e-fc2f3dfcf6e8`.

Da campanha revisada, aprovados em 19/12/2026. A Nara com o lenço substitui a de cima no `/hero-lab`; Tomé caído usa os primeiros
quadros do gesto como parado.

| Personagem   | Desenho parado                         | Parado                                 | Gesto                                  | Retrato                                |
| ------------ | -------------------------------------- | -------------------------------------- | -------------------------------------- | -------------------------------------- |
| tome         | `85364504-ce8a-424a-8823-cad4ef982c79` | `827a9b86-f72c-421b-8b28-d8542b1dd488` | `6bc85144-d8e6-4603-b19a-ce98dd61aea0` | `f73537bc-7d80-48f0-a392-aa7f61691256` |
| tome-caido   | `2709bccf-2d37-4556-938a-f02e0f92e596` | —                                      | `9b20009c-c418-4006-a6f2-aea9780ef422` | `fe6dbf54-3292-46dc-aeaf-42941e1fce28` |
| nara (lenço) | `e65c1976-a4cf-4bb6-b08c-03dd3b209843` | `ca352fc4-b7e2-4505-b67a-0d777d4686fb` | `99ae48ed-4387-40da-826e-ba0937f7ebdf` | `ec3dc9df-7d84-4d02-84b9-586d8a0a8d01` |
| lio          | `0e76e106-e8cc-422f-9d27-8a5b6850b853` | `02284143-25e0-406f-9c43-95db6a002b6f` | `85ef51c1-6844-4f7e-a4b8-f11379c926ae` | `069e4739-7158-4511-b305-9051197c0978` |
| irma         | `4aaf8c8e-d008-498e-acdd-491c0d516a79` | `3e81a746-e1c8-4d55-b05d-069c96256b24` | `56ac90d2-7952-4c3f-bf4c-6c0577b409e2` | `1db551b6-4f13-467e-b0da-6750c018275b` |
| barqueiro    | `b73bd9a5-8dd2-4178-97c0-3d525b992aed` | `f127a728-dd3c-4215-a465-7bd52b0db513` | `2f55debc-7ff9-4308-8023-a7b71efbd7dd` | `df4192b5-7940-4961-b3e2-87bfc254f6d4` |

Consertos feitos à mão nos originais: o joelho do Tomé virou faixa, as pernas dele no quadro 7 do aceno, a fumaça na respiração da
Nara, o tom do lenço e a corda da irmã, que encolhia no alto ao puxar. O Barqueiro toca a aba do chapéu: empurrando o remo, o remo
sumia (`0b513b1e-eff3-4245-9614-8f61c841192c`). Recusados: Lio `bb9b6b11-4595-4283-a753-ef828b5b6d4c` e
`eb4cef40-b749-4c33-b34a-15652786cb30`, irmã `3063677a-2f85-4081-be4f-9bdd79eadd76` e `2cac7594-5ecd-48a0-9852-383136e24435`,
Barqueiro `61b087b7-b559-4eb3-a60e-d37dce11e810`, Tomé caído `b198ce1e-9208-462d-acbe-f4d94dc24794`.

Variações e cenas da Floresta, aprovadas em 19/12/2026. Armadilha, Grolm e Bram na ponte têm só o gesto; o parado são os primeiros
quadros dele.

| Peça                 | Desenho parado                         | Parado                                 | Gesto                                  | Retrato                                |
| -------------------- | -------------------------------------- | -------------------------------------- | -------------------------------------- | -------------------------------------- |
| fiapo                | `36a9c8bc-44a5-4dd5-9e7e-88b2bd02e1b2` | `95eb0c78-a706-4a8f-8db5-6e7f16ebbc1b` | `d1229c24-5f1b-4fba-9327-43bdff47b57a` | `c3c6fdca-0b51-4d2b-9a53-e0ba36358a71` |
| armadilha            | `b7b2faa2-a5a8-4a88-b4fc-7853b2f33453` | —                                      | `c4f4ae62-ed9d-4a93-a5f0-08133e2f6a01` | o do Fiapo                             |
| grolm-rendido        | `31640033-d5bf-403f-94c5-91e10320126c` | —                                      | `af8eabfe-d4c2-45c6-856f-d126aed0865a` | `62eba40a-0a88-4a56-abc8-72877d95fd9f` |
| bram-ponte           | `18664dda-210c-4ebb-ac84-ea49a95431e7` | —                                      | `bbd5ab43-fa24-4296-972c-16d8d4b52c99` | o do Bram                              |
| Vila de Orvalho      | `889aafd4-90b2-49c7-9f35-1b62f850f6a0` | —                                      | —                                      | —                                      |
| Ponte inteira        | `695eaac6-e090-4877-99e6-973f2b5e0f03` | —                                      | —                                      | —                                      |
| Ponte caída (trecho) | `881de3a9-8234-4b4a-a76c-2d56872dd88b` | —                                      | —                                      | —                                      |

A armadilha parte do Fiapo já virado de cabeça para baixo. Retoques: sino de Orvalho de verde para bronze, luz do lampião em
degraus, dois riscos no chão da ponte e a cor do trecho da ponte caída. Recusados: Orvalho
`e61af781-c0fb-4ba6-8648-79cc70e144d8`, `32638947-c6d7-44f0-b3ba-bca76e16def7` e `5bb0a51b-c83a-4b67-965f-36aa23f6f847`;
armadilha `a6a52b27-9908-4d25-b4f2-fdddd002cc53` e `7cf55548-ecb3-484a-bf9d-b960d9bd8db6`; retratos do Fiapo
`34c4130a-fd89-4e1a-92db-aa6a336a1c35` e de Grolm `6c4a50dd-909a-4ca2-be6a-e90544c394b8`.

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

## Campanha revisada (19/12/2026)

Pedidos da [seção 9 do plano](FASE-10-PIXELLAB-PLANO.md#9-arte-da-campanha-revisada-19122026). Valem as regras do começo
deste arquivo: proporção no começo do texto, onde fica cada coisa nas mãos, cores apagadas na floresta, paleta por
script.

### Personagens novos

Como os personagens da história: `create_image_pixen`, sem fundo, `low top-down`, `south-west`, contorno preto, adulto
com "small realistic eyes" e "no ground shadow". Todos começam com `full body western fantasy RPG character sprite, stylized proportions three heads tall with a big head`. Sem a palavra `chibi`: nos personagens da história ela puxaria de volta o rosto infantil da
primeira Nara, do Ivo e do Pip. Gesto com `animate_image`; retrato 96 × 96 começando por "pixel art RPG
dialogue portrait, head and shoulders of…".

| Personagem   | Tamanho | Pedido                                                                                                                                                                                                                                | Gesto                                |
| ------------ | ------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Tomé         |      80 | young adult village scout man, lean, messy brown hair, patched green tunic, leather satchel across the chest, bandaged left leg, holding a short walking stick in the right hand, small realistic eyes, no ground shadow              | Mancando no lugar, apoiado no bastão |
| Irmã de Tomé |      72 | young adult village woman, long dark braid, plain brown dress with a cream apron, both hands holding a thick bell rope, small realistic eyes, no ground shadow                                                                        | Puxando a corda do sino              |
| Lio          |      76 | young adult apprentice adventurer man, thin, short dark brown hair, oversized faded blue guild cloak, chalk pouch on the belt, holding a piece of chalk in the right hand, patient tired face, small realistic eyes, no ground shadow | Riscando uma marca no ar, devagar    |
| O Barqueiro  |      88 | old swamp ferryman, hunched, long grey beard, wide straw hat, dark green oilskin coat, long wooden pole held upright in both hands, small realistic eyes, no ground shadow                                                            | Empurrando a vara para baixo         |

### Quem pede no mural

Só retrato, 96 × 96, sementes 7 e 11, começando por "pixel art RPG dialogue portrait, head and shoulders of…":

1. a tired middle-aged miller with flour on his cheeks and a cloth cap (o moleiro de Orvalho)
2. a stout dwarf miner with a soot-covered face and a lamp helmet
3. a skinny goblin with a red cloth scrap tied around the neck (da tribo de Fiapo)
4. a village woman herbalist with dried herbs in her hair
5. a nervous young courier with a sealed letter held to the chest
6. a grumpy old innkeeper with a bald head and a thick moustache
7. a swamp fisherman with a reed hat and a net over the shoulder
8. a scholar with round spectacles and ink-stained fingers
9. a retired knight with an eye patch and a grey beard
10. a travelling merchant woman with a wide hat and gold earrings

### Variações de quem já existe

`edit_image_pixen` sobre o desenho aprovado, ou `animate_image` quando é pose. O desenho original vai como referência.

| Peça                       | Base                                            | Pedido                                                                                                                                                                                                                                      |
| -------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fiapo                      | Goblin                                          | same goblin, add a small torn red cloth scrap tied around the neck, nothing else changes                                                                                                                                                    |
| Tomé caído                 | Tomé                                            | lying on his side on the ground, left leg pinned under a heavy fallen pine branch, one arm reaching out, no bandage, no walking stick, pained face. O galho vem junto no desenho                                                            |
| Nara com o lenço           | Nara                                            | same woman, add a red scarf tied around the neck over the cloak, nothing else changes. Vale para o parado e para o retrato; o gesto é animado de novo                                                                                       |
| Goblin na armadilha        | Fiapo                                           | hanging upside down by one ankle from a rope, arms dangling, ears hanging down, red cloth scrap still around the neck, sad silent stare                                                                                                     |
| Grolm rendido              | Grolm                                           | kneeling on one knee, club dropped on the ground beside him, head lowered, both hands open                                                                                                                                                  |
| Bram segurando a ponte     | Bram                                            | standing with both arms raised overhead holding a heavy wooden plank on his shoulders, legs braced, straining                                                                                                                               |
| Cavaleiro rachado          | Cavaleiro Vazio                                 | same knight, deep glowing cracks across the breastplate and helmet, cold blue mist leaking from the cracks, same pauldrons. As animações são as atuais, com as rachaduras e a névoa por cima por script, por isso a silhueta não pode mudar |
| Aldren sem elmo, ajoelhado | Cavaleiro Vazio, com o rosto do Aldren aprovado | kneeling, helmet held under the left arm, head bowed, tired grieving face, worn plate armour                                                                                                                                                |
| Kobold lixando a pedra     | Kobold                                          | sitting cross-legged, polishing a round smooth stone with a rag in both hands, candle helmet lit                                                                                                                                            |

### Objetos

`create_map_object`, terminando com `dark, muted colours, crisp pixel art`.

| Peça               | Tamanho | Pedido                                                                                           |
| ------------------ | ------: | ------------------------------------------------------------------------------------------------ |
| Armadilha de corda |      48 | goblin rope snare tied to a bent sapling, crude knots, bone charm                                |
| Sino de Orvalho    |      48 | large bronze village bell hanging in a wooden frame with a small roof                            |
| Badalo             |      32 | heavy iron bell clapper with a broken chain link                                                 |
| Sino sem badalo    |      48 | the same bronze bell and frame, clapper missing, a blacksmith hammer leaning on the frame        |
| Acampamento antigo |      64 | abandoned old camp overgrown with moss, collapsed canvas tent, rusted cooking pot                |
| Árvore dos Nomes   |      64 | thick old oak trunk with several names carved by knife, one name scratched out deeply, moss      |
| Molde Partido      |      48 | broken clay mould for a breastplate, split in two, engraved letters inside                       |
| Pedra Sem Fim      |      32 | perfectly round polished grey stone, mirror shine, on a worn rag                                 |
| Fita de Lio        |      32 | faded blue ribbon tied around a small rolled note, hanging from a root                           |
| Barco do Barqueiro |      64 | narrow flat swamp boat with a lantern on a hook at the bow                                       |
| Partitura do Coro  |      48 | yellowed sheet music on a broken organ stand, the last staff empty                               |
| Estátua com Rosto  |      64 | stone statue of a young apprentice with a calm hopeful face, among faceless statues, ivy on base |
| Cadeira de Lio     |      48 | empty wooden hall chair with a folded faded blue apprentice cloak on the seat                    |

### Cenas: vila de Orvalho e ponte

Cena inteira com `create_image_pixen`, 480 × 272, `high top-down`, `highly detailed`, por 1 geração, como em
[Cenários](#cenários). As duas terminam com `no characters, nothing in the foreground, dark, muted colours, crisp pixel art`.

- **Vila:** small forest village square at dawn, large empty flat packed dirt ground filling the whole center and the whole
  foreground, at the back a row of small timber houses with thatched roofs and a large bronze bell hanging in a wooden frame
  with a small roof, on the far left a stone well with a wooden bucket, on the far right a market stall with baskets and an
  iron street lantern, thin grey mist retreating between the pine trees behind the houses
- **Ponte inteira:** forest ravine filled with grey mist crossing the middle of the scene from back to front, a short rickety
  wooden rope bridge over it, large empty flat dirt ground on both sides, muted pine forest at the back
- **Ponte caída:** o trecho da ponte, recortado em até 256 px, com `edit_image_pixen`: the rope bridge snapped in the middle, planks
  hanging down into the mist on both sides. O recorte volta para o mesmo lugar da cena.

### Mural, Mapa de Destinos e laços

Ícones de 32 px com `create_map_object`, fundo transparente, todos terminando com `dark, muted colours, crisp pixel art`.

| Grupo             | Peças                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cartazes do mural | `paper notice pinned with a nail, torn corners` e a versão especial com `red wax seal`                                                                                                                                                                                                                                                                                                                                           |
| Tipo de contrato  | `crossed hunting spear and arrow` (caçar), `bundle of herbs` (colher), `small round shield` (escoltar), `magnifying lens` (investigar), `sealed letter` (entregar)                                                                                                                                                                                                                                                               |
| Recompensa        | `small iron helmet` (equipamento), `two hands holding a ribbon` (laço), `rolled rumour scroll` (rumor). As ervas já existem                                                                                                                                                                                                                                                                                                      |
| Selos da Floresta | Um por marca: `tome` bandage, `luz-guardada` unlit lantern, `fiapo` red cloth scrap, `segredo-grolm` goblin ear, `frieza` icicle, `verdade-bram` open hand, `nara` red scarf, `sino` bronze bell, `grolm-livre` broken shackle, `grolm-preso` rope knot, `nome-lio` carved letter L, `goblin-fugiu` herb tied with red thread, `bram-poupado` wooden plank, `badalo-levado` bell clapper. Pedir como `wax seal stamped with a …` |
| Laços             | Cinco degraus, do mais fraco ao mais forte: `single thin thread`, `two twisted threads`, `thin cord`, `braided rope`, `thick braided rope with a golden knot`                                                                                                                                                                                                                                                                    |

Selos e laços, feitos em 19/12/2026: em vez de um pedido por selo, os ícones vieram em duas folhas (`create_image_pixen`, 192 × 192
e 96 × 48, sem fundo, semente 41), `2210f2d4-0d87-4f1c-a7e7-613e1c22e948` e `f0796c17-cbb0-40bc-8b3d-65ca44e7f43e`, sobre a cera em
branco `ffcb1bb3-1ac6-4fec-9071-c550a8a446f0`. Os cinco laços são `65da9623-8c90-49dc-b69d-502721faff4b`. `destiny_seals.py` monta
tudo e faz as silhuetas. `segredo-grolm` virou um goblin cochichando, porque a orelha sozinha parecia uma folha.

Árvore dos Nomes: cena inteira `899f2b12-e427-4c40-a17b-124d2d409560`, com o fogo apagado (`b44ea7b9-0f5b-49c6-bcfc-83d162c18a60`)
e a faca trocada pelo nome riscado (`b3394017-8ae4-492c-9933-74d8160d7930`). Recusadas: `5b1eb2d6-41b4-4db6-830a-1ff93c259f6a`
(árvores na frente) e `98d5666a-0548-4234-86ef-1ce3be875293` (chão apertado). O sino sem badalo é a praça de Orvalho retocada por
script. Recusados como objetos soltos: sino `20846110-ba03-4f41-81c2-7e98e7192bb3` e badalo `6e05d4f7-8dcf-4242-bb9a-5554b7b8846f`.

## Minas, Pântano e Ruínas (19/12/2026)

Pedidos da [seção 10 do plano](FASE-10-PIXELLAB-PLANO.md#10-arte-das-minas-do-pântano-e-das-ruínas-19122026). Valem as regras
do começo deste arquivo e as da [campanha revisada](#campanha-revisada-19122026): proporção no começo do texto, onde fica
cada coisa nas mãos, cores apagadas, paleta por script. Os Achados já estão na campanha revisada e não se repetem aqui.

### Personagens e variações

A mineira é personagem da história: `create_image_pixen`, sem fundo, `low top-down`, `south-west`, contorno preto, adulto com
"small realistic eyes" e "no ground shadow", começando por `full body western fantasy RPG character sprite, stylized
proportions three heads tall with a big head`. Sem a palavra `chibi`. Gesto com `animate_image`; retrato 96 × 96 começando
por "pixel art RPG dialogue portrait, head and shoulders of…".

| Personagem | Tamanho | Pedido                                                                                                                                                                                                                       | Gesto                        |
| ---------- | ------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| A mineira  |      72 | stocky dwarf woman miner, thick braided beard, soot-smudged cheeks, leather apron over a patched tunic, a polished iron lamp bracket in the left hand and a sanding rag in the right, small realistic eyes, no ground shadow | Lixando o suporte, sem parar |

Variações de quem já existe, com `edit_image_pixen` sobre o desenho aprovado (o original vai como referência) ou
`animate_image` quando é pose:

| Peça                         | Base                      | Pedido                                                                                                                                                                              |
| ---------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bartô, o sapo do portão      | Sapo Lanceiro             | same toad, relaxed and friendly, leaning on the reed spear planted upright in the ground, paper note necklace hanging open, no aggressive pose. Vale para o parado e para o retrato |
| Nara sentada com lenço cinza | Nara com o lenço          | sitting on the muddy ground with knees pulled up, arms around the knees, the scarf now faded grey instead of red, tired patient face looking at the water                           |
| Pip sem capuz                | Pip (só o retrato)        | same small figure, hood pushed back, short messy hair, wide eyes, small relieved smile, nothing else changes                                                                        |
| Armadura Oca ajoelhada       | Armadura Oca              | kneeling on one knee, longsword planted tip-down in front, both hands on the pommel, the black visor now glowing a warm amber, head lowered                                         |
| O Escriba com rosto          | O Escriba                 | same tall scribe, hood pushed back, an old tired kind face with a short white beard and ink-stained cheeks, giant quill lowered to the ground, same robe and belt scrolls           |
| Ivo cantando                 | Ivo                       | standing upright, mouth open mid-song, one hand lifted open, the cracked lute held at the hip, eyes closed. Gesto: o braço sobe devagar                                             |
| O arquivista restaurando     | O arquivista (só o gesto) | `animate_image`: gluing a torn page onto the table with a small brush, other hand pressing the page flat, slow careful movements                                                    |

### Objetos

`create_map_object`, terminando com `dark, muted colours, crisp pixel art`. Onde a tabela diz (2), pedir duas vezes e ficar com
a melhor.

**Minas**

| Peça                   | Tamanho | Pedido                                                                                                                  |
| ---------------------- | ------: | ----------------------------------------------------------------------------------------------------------------------- |
| Livro de Inspeção      |      48 | huge ledger book lying open on a stone lectern, iron clasp, a long quill chained to the cover, every line crossed out   |
| Portão de inspeção (2) |      64 | heavy iron door set into mine rock with one big stamp in the middle, a bronze speaking tube rising along the wall       |
| Pilha dos refeitos (2) |      64 | tall stack of identical polished breastplates piled to the ceiling, each one perfect, cold lamp light                   |
| Suporte de lamparina   |      32 | simple iron lamp bracket, polished to a mirror shine, a few sanding scratches                                           |
| Armadura pequena       |      32 | child-sized polished breastplate on a hook, too small for anyone now                                                    |
| Carrinho de minério    |      48 | mine cart on rails full of chipped ore pieces, every piece snapped the same way                                         |
| Cadinho (2)            |      48 | deep stone crucible with slow glowing molten metal shaping itself into a breastplate, cold furnace and chains behind it |
| Chaleira               |      32 | old dented iron kettle with a loose handle, sitting on a stone                                                          |
| Rebite                 |      32 | single iron rivet, round head, resting on a worn rag                                                                    |
| Lâmina Pronta          |      32 | plain short sword, blade fully polished and finished, simple leather grip, resting flat. Ícone de item                  |
| Minério                |      32 | chunk of raw iron ore with reddish veins, rough edges. Ícone de recurso                                                 |

**Pântano**

| Peça                  | Tamanho | Pedido                                                                                                                |
| --------------------- | ------: | --------------------------------------------------------------------------------------------------------------------- |
| Caixinha do Barqueiro |      32 | small wooden box tied with twine, a cracked wax stamp on the lid                                                      |
| Árvore das fitas (2)  |      64 | twisted dead swamp tree with hundreds of faded ribbons hanging from every branch, loosely knotted, moving in the wind |
| Galho com fitas       |      48 | single bare branch with a few faded ribbons tied in loose knots                                                       |
| Balsa de Morga        |      64 | small flat ferry raft on dark water, a dim lantern on a pole at one end                                               |
| Ponte de cordas (2)   |      64 | short rope-and-plank bridge over dark swamp water, planks uneven, ropes fraying                                       |
| Tábua pintada         |      32 | one wooden walkway plank with a name painted on it in bright colour, surrounded by plain planks                       |
| Junco                 |      32 | bundle of green swamp reeds tied with cord. Ícone de recurso                                                          |
| Fita ativa            |      32 | ribbon tied around a wrist with a firm knot, faint warm glow. Ícone do pulso                                          |
| Fita cumprida         |      32 | neat ribbon tied in a bow with one thin golden thread. Ícone do pulso                                                 |
| Fita solta            |      32 | loose untied ribbon trailing in the air, no knot. Ícone do pulso                                                      |

**Ruínas**

| Peça                   | Tamanho | Pedido                                                                                                    |
| ---------------------- | ------: | --------------------------------------------------------------------------------------------------------- |
| Mesa de restauro (2)   |      64 | wide wooden worktable covered with torn manuscript pages, glue jars, a magnifying lens, needle and thread |
| Página rasgada         |      32 | single torn page with a ragged edge and one line of handwriting. Ícone de recurso                         |
| Pórtico dos nomes (2)  |      64 | weathered stone archway covered in carved names, most of them faded or scratched out                      |
| Corredor dos nomes (2) |      64 | stone wall segment covered in overlapping carved names, a large blank rectangle scraped smooth at the end |

### Cenas: interiores das cabanas

Cena inteira com `create_image_pixen`, 480 × 272, `high top-down`, `highly detailed`, por 1 geração, como em
[Cenários](#cenários). As duas terminam com `no characters, nothing in the foreground, dark, muted colours, crisp pixel art`.

- **Cabana de Korga:** one-room stilt hut interior seen from above, large empty flat plank floor filling the whole center and
  the whole foreground, scraps of paper notes pinned to every wall with nails, a stone hearth with a low fire at the back, a
  sleeping mat on the left, a pile of unused reed spears on the right, a small round window showing dark water
- **Cabana de Morga:** crooked one-room cottage interior seen from above, large empty flat wooden floor filling the whole
  center and the whole foreground, ribbons hanging from the rafters, an empty cold cauldron at the back, a lopsided old
  armchair on the left, a honey jar and a chipped cup on a windowsill on the right

### Selos do Mapa de Destinos

Como os da Floresta: duas folhas de ícones (`create_image_pixen`, sem fundo, `wax seal stamped with a …`) sobre a cera em
branco, e `destiny_seals.py` monta tudo e faz as silhuetas. Pedir a folha em partes de 12, 3 gerações por folha para os
retoques.

| Região  | Selos                                                                                                                                                                                                                                                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Minas   | `mineira-livre` lamp bracket, `badalo-devolvido` bell with a clapper beside it, `ordem-de-aldren` rolled order paper, `livro-queimado` burnt book, `pedra-pronta` round smooth stone, `molde-gloin` mould with two engraved lines, `molde-guardado` mould wrapped in cloth, `forja-apagada` cold anvil                                                 |
| Pântano | `fita-sapo` toad with a ribbon, `chama-seguida` blue flame, `emboscada-negociada` two reed spears lowered, `nara-resgatada` grey scarf, `promessa` thick dark ribbon knot, `fitas-soltas` untied ribbons flying, `carta-entregue` opened letter, `fita-de-lio` faded blue ribbon                                                                       |
| Ruínas  | `armadura-lembrada` kneeling helmet with a warm glow, `pagina` torn page glued back, `sino-guardado` bell wrapped in cloth, `cancao-verdade` lute with a full staff, `cancao-esperanca` lute with an open staff, `esquecer-aceito` page with a blank line, `rosto-de-lio` stone face with ivy, `partitura-achada` music sheet with an empty last staff |

### Salão Vazio e relíquias

`create_map_object`, terminando com `dark, muted colours, crisp pixel art`. Aldren, Lio, a Cadeira de Lio e o Espelho do
Saguão já existem.

| Peça                  | Tamanho | Pedido                                                                                                                    |
| --------------------- | ------: | ------------------------------------------------------------------------------------------------------------------------- |
| Estandarte rasgado    |      48 | tall wooden pole with a torn guild banner hanging in two ragged halves, faded grey cloth, half of an emblem still visible |
| Estandarte remendado  |      48 | the same banner pole, the cloth stitched back together with thick visible forge-thread seams, emblem whole                |
| Parede de espelho (2) |      64 | tall dark scrying mirror in a plain stone frame, the glass showing a faint lit road, cold blue light                      |

Ícones de relíquia, 32 px, um pedido por ícone, sem fundo:

| Relíquia       | Pedido                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------- |
| Mapa Inteiro   | two halves of an old parchment map joined together along a torn edge                     |
| Meia Carta     | half of a torn letter, folded once, ink fading at the tear                               |
| Rebite         | single iron rivet with a round head on a worn rag (o mesmo da seção das Minas)           |
| Fita de Pip    | a plain ribbon with no knot, lying flat                                                  |
| Pena do Coro   | a white quill with no ink on the tip                                                     |
| Armadura Vazia | empty suit of noble worn plate armour standing on a wooden stand, dark void in the visor |
| Giz de Lio     | a short worn piece of white chalk, a faint blue mark on one end                          |
| Mesa Completa  | a wooden round table seen from above with seven small empty chairs, one of them lit      |

**Selos do Salão:** mais uma folha, como a das outras regiões: `estandarte-levado` banner pole, `nara-fica` empty chair with a
scarf, `resposta-lio` a piece of chalk, `resposta-aldren` a helmet, `manto-de-lio` a folded blue cloak, `mao-estendida` an
open hand, `final-inteiro` an empty suit of armour, `final-rachado` a cracked helmet, `final-desarmado` an open helmet on a
table.
