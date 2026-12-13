# Fase 10: nova direção de arte do combate

Escrito em 12/12/2026, na branch `fix/phase-10-wiring` (commit `b05263f5`). Revê o
[FASE-10-PIPELINE-ARTE.md](FASE-10-PIPELINE-ARTE.md) depois de ver o herói e os monstros no palco. O que segue
pendente na Fase 10 continua em [FASE-10-PENDENCIAS.md](FASE-10-PENDENCIAS.md).

- Parte 1: por que está feio.
- Parte 2: os caminhos possíveis.
- Parte 3: recomendação e prova.
- Parte 4: decisões suas.

## Parte 1: por que está feio

O herói 3D se parece com o retrato (ver `assets-raw/models/previa/comparacao.png`). O problema está no conjunto:

| Causa                                                                 | O que se vê                                                                                                           |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Herói 3D com acabamento pintado, monstros de formas lisas sem textura | Parecem de jogos diferentes, lado a lado.                                                                             |
| Personagem com 80 a 180 px num palco de 420 px de largura             | Detalhe demais para o tamanho: o rosto e o contorno viram borrão.                                                     |
| Animações de captura de movimento do Mixamo tocadas como estão        | Movimento "boiando", sem as poses fortes e as pausas que dão peso a um golpe.                                         |
| Cenário feito em CSS e efeitos simples                                | Nada liga os personagens ao lugar. Na referência de jogo que você mandou, cenário e efeitos fazem metade do trabalho. |
| Câmera de lado, na altura do chão                                     | Mostra pouco chão e pouco espaço para efeitos.                                                                        |
| Redução de movimento do Windows ligada                                | O palco fica parado no primeiro quadro (decisão A1, ainda aberta).                                                    |

O que **funcionou** e vale guardar em qualquer caminho: o esqueleto e as animações do Mixamo, o render em lote, o
empacotador, o player com camadas de equipamento, o `anchor` de escala e o palco com efeitos de golpe.

## Parte 2: caminhos possíveis

A referência é o **sentido** do jogo que você mostrou: pixel art detalhada, cenário rico, câmera de cima em três quartos,
muitos efeitos e números de dano grandes. Não copiar personagens, cenários ou o visual específico de nenhum jogo.

### A. Pixel art feita a partir do 3D

Modelar e animar em 3D, renderizar em resolução baixa (personagem de 40 a 64 px), sem suavização, com paleta curta e
contorno de 1 px. É a técnica que _Dead Cells_ usou.

- **Reaproveita:** modelo do herói, esqueleto, as 9 animações, as camadas de equipamento e tier, o player, o
  empacotador e o palco.
- **Muda:** câmera mais alta (uns 30°), render em baixa resolução, paleta e contorno no empacotador, escolha de quadros
  com pausas (poses fortes seguradas, menos quadros intermediários).
- **Prova rápida feita:** reduzindo os PNGs atuais já ficou com cara de jogo (`pixel-cena.png`, `pixel-ataque.png`,
  mandados no chat de 12/12/2026). Renderizado direto em baixa resolução fica mais limpo.
- **Contra:** o rosto vira poucos pixels; óculos e cavanhaque só aparecem como uma ideia. O acabamento fica abaixo de
  pixel art desenhada quadro a quadro.
- **Custo:** nenhum em dinheiro.

### B. Pacotes de pixel art licenciados

Comprar personagens, monstros, cenários e efeitos prontos (itch.io e lojas de assets).

- **A favor:** qualidade imediata e estilo coerente dentro de um mesmo pacote.
- **Contra:** o herói precisa ser você, e pacotes são genéricos; ajustar cabelo, óculos e roupa quadro a quadro dá muito
  trabalho manual. Poucos pacotes têm `gather` e `hide`. Misturar pacotes de autores diferentes quebra a coerência.
  Cada licença precisa ser lida (uso comercial, modificação).
- **Custo:** pacotes costumam sair na faixa de dezenas de dólares cada (conferir preço e licença de cada um antes).

### C. Misto: personagens pelo caminho A, cenário e efeitos de pacotes

Personagens saem do 3D (o herói continua sendo você, com todas as ações). Cenário, tiles e efeitos (golpe, faísca,
fumaça, poeira) vêm de um pacote licenciado ou são feitos aqui em pixel art, na mesma grade dos personagens.

- **A favor:** junta o que cada caminho tem de melhor; o cenário rico vem pronto, onde o 3D ajudaria menos.
- **Contra:** exige casar a paleta e o tamanho de pixel do pacote com os personagens renderizados.

### D. Encomendar a um artista de pixel art

- **A favor:** o melhor acabamento, com o herói desenhado como você.
- **Contra:** pixel art animada é cobrada por quadro e o total sobe rápido (9 ações do herói, 4 monstros, equipamentos e
  tiers). Prazo depende do artista. Exige orçamento antes.

### E. Seguir no 3D com acabamento de pintura

Melhorar modelos, texturas e luz dos monstros e manter o estilo atual.

- **Contra:** é o caminho mais caro em trabalho para o resultado; com o personagem pequeno na tela, o detalhe se perde de
  novo. É o que motivou esta revisão.

### F. Gerar os quadros com IA

- **Contra:** quadros de uma mesma animação saem diferentes entre si (o personagem "treme"). Gasta créditos do Gemini, que
  são finitos. Serve para conceito e talvez para o cenário, não para as animações.

### Comparação

| Caminho       | Fidelidade ao herói     | Acabamento           | Reaproveita o feito | Dinheiro | Trabalho       |
| ------------- | ----------------------- | -------------------- | ------------------- | -------- | -------------- |
| A. 3D → pixel | Alta (silhueta e cores) | Bom                  | Quase tudo          | Nenhum   | Médio          |
| B. Pacotes    | Baixa sem edição manual | Muito bom            | Player e palco      | Baixo    | Médio a alto   |
| C. Misto      | Alta                    | Muito bom no cenário | Quase tudo          | Baixo    | Médio          |
| D. Artista    | Alta                    | O melhor             | Player e palco      | Alto     | Baixo para nós |
| E. 3D pintado | Alta                    | Médio                | Tudo                | Nenhum   | Alto           |
| F. IA         | Instável                | Instável             | Player e palco      | Créditos | Alto (limpeza) |

## Parte 3: recomendação e prova

**Recomendação: caminho C.** Personagens em pixel art a partir do 3D; cenário e efeitos em pixel art de pacote
licenciado ou feitos aqui. Se a prova não agradar, o caminho D fica como plano B, com orçamento.

### Prova (antes de refazer qualquer arte)

Tudo no `/hero-lab`, comparando com a imagem de referência. Nada vai para o palco do Pomodoro até você aprovar.

1. **Render em pixel:** modo novo no `blender_render.py`, com câmera de cima a uns 30°, quadro pequeno (personagem de 48
   ou 64 px), sem suavização, luz em dois ou três degraus.
2. **Empacotador:** paleta fixa por ator, contorno de 1 px e escolha de quadros com pausas (8 a 12 por segundo).
3. **Player:** ampliação inteira (×2, ×3, ×4) e `image-rendering: pixelated`, para os pixels não borrarem.
4. **Atores da prova:** herói e goblin, com `idle`, `attack` e `hit`.
5. **Cenário:** uma sala de masmorra em pixel art, de pacote ou feita aqui, na mesma grade.
6. **Efeitos:** arco do golpe, faísca de impacto e números de dano numa fonte pixel com contorno.

**Pronto quando:** você olhar herói e goblin lutando no cenário e disser que é esse o caminho, e a cena rodar lisa no
notebook (Intel HD 520).

### Estado da prova (12/12/2026)

Feita e aberta em `/hero-lab`, seção "Palco do combate", botão "Pixel art (prova)". Falta a sua avaliação e a medida no
notebook.

| Peça        | Como saiu                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personagens | Render a 30° em 256 px, reduzido por [pixelate.py](../scripts/action-sprites/pixelate.py): média, paleta única por ator (32 cores no herói, 16 no goblin), contorno de 1 px. Herói com 64 px de corpo, goblin com 44. Ligado ao `build.py` pela chave `pixel` (`actors/aprendiz-px.json`, `actors/goblin-px.json`). Folhas sem perda: o herói inteiro tem ~50 KB. |
| Sala        | [scene_dungeon.py](../scripts/action-sprites/scene_dungeon.py) monta no Blender (lajes, tijolos, pilares, tochas, porta, barris, tapete) com a mesma câmera e escala; [scene_pixel.py](../scripts/action-sprites/scene_pixel.py) reduz para 360×200 px e grava onde cada um pisa.                                                                                 |
| Efeitos     | [vfx_pixel.py](../scripts/action-sprites/vfx_pixel.py) desenha o arco, a faísca e uma fonte própria de algarismos 5×7.                                                                                                                                                                                                                                            |
| Palco       | `PixelArena.vue`: ampliação inteira pela largura disponível (×2, ×3), pés no chão, sombra, clarão, tremor e número subindo.                                                                                                                                                                                                                                       |

Renderizar direto em baixa resolução ficou de fora: reduzir de 256 px pela média deu traço mais limpo, sem o pixel que
"ferve" entre quadros.

Visto na prova, para a fase seguinte: o goblin some na sala (verde claro sem sombreado; refazer com silhueta e cores
fortes); o herói lê bem, mas o rosto só aparece como cor de pele e cabelo; a sala ainda é marrom demais e as tochas são
pequenas; ninguém se move pelo chão (o herói poderia avançar no golpe).

### Segunda rodada (12/12/2026, mais perto das referências)

Pedido: chegar mais perto das referências de combate em pixel art (personagens de cabeça grande, cena com identidade de
cor). O que entrou:

| Peça   | Como ficou                                                                                                                                                                                                                                                                                                                        |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chibi  | `boneScale` no ator: restrições de transformação escalam ossos do Mixamo em qualquer quadro (cabeça 1,9×, mãos e pés 1,25×, tronco, braços e pernas menores) e o corpo desce para os pés não flutuarem. Herói com 52 px de corpo.                                                                                                 |
| Paleta | [palette.json](../scripts/action-sprites/palette.json) (ENDESGA 32). Cada ator agrupa as cores primeiro e cada grupo vira a cor da paleta mais próxima em Lab, sem manchas. Atores e efeitos nela; a sala fica com as cores do pacote (ver abaixo).                                                                               |
| Traço  | Contorno colorido (tom escuro e frio da cor vizinha, não preto) e luz de borda vinda de cima, em `pixelate.py` (`selout`, `rim`).                                                                                                                                                                                                 |
| Rosto  | O render grava, por quadro, onde ficam as lentes dos óculos na malha já animada (`eyes`); a redução desenha olhos de 2 px e um brilho, só no olho virado para a câmera.                                                                                                                                                           |
| Idle   | Trocado por um trecho do `Warrior Idle` (`span`, ida e volta) girado 72° (`turn`) para ficar de três quartos como o ataque: o antigo olhava 18° para baixo e o cabelo cobria o rosto. Roupa de linho original (o render aceita `outfit` para trocar a cor, testado em azul e descartado).                                         |
| Sala   | [scene_tiles.py](../scripts/action-sprites/scene_tiles.py) monta a sala com as peças do "16x16 DungeonTileset II" (0x72, CC0; o zip fica em `assets-raw/packs/`). Luz das tochas em faixas, sem filtro de cor; tocha e chama animada desenhadas aqui (o pacote não tem tocha). Levar o pacote para a ENDESGA deixava tudo marrom. |
| Palco  | Chama animada e brasas a partir das tochas do `masmorra.json`, poeira no ar.                                                                                                                                                                                                                                                      |

Ficou de fora ou fraco: a espada de treino no idle novo fica apontada para a câmera e quase some; o goblin ainda é o
antigo (só com a paleta e o contorno novos); a paleta ENDESGA 32 não declara licença na página (anotado em
`LICENSES.md`). A sala do Blender (`scene_dungeon.py`, `scene_pixel.py`) ficou como registro.

### Terceira rodada (13/12/2026, rosto e escala)

- **Cena em 480×270.** A sala de peças de 16 px é montada em 240×135 e ampliada 2×. A arena usa zoom inteiro de largura/480.
- **Goblin com 52 px de corpo**, contra 40 antes.
- **Cabeça do herói desenhada à mão** ([head_pixel.py](../scripts/action-sprites/head_pixel.py)):
  - o corpo continua vindo do render 3D, com a cabeça 3D encolhida a quase nada;
  - em cada quadro, o render grava onde fica o pescoço e para onde a cabeça aponta;
  - a redução cola sobre o pescoço uma das 8 direções desenhadas em pixel art.
    O rosto reduzido do 3D não passava de manchas. Desenhado, cada pixel fica no lugar.
- **Rosto do herói, a partir da foto do dono:**
  - cabelo em american fade, com volume curto em cima e laterais raspadas em degradê;
  - só bigode e cavanhaque;
  - óculos de aro fino escuro, de 6×5 px;
  - rosto oval de frente e mais retangular de perfil.
- **Proporção:** 62 px de corpo, do pescoço aos pés, mais cerca de 26 px de cabeça.
- **Ainda falta:**
  - a cabeça não inclina (pitch e roll), só muda de direção;
  - a espada passa por cima da cabeça.

### Quarta rodada (13/12/2026, corpos, monstros e chefe)

- **Corpo do herói:** cores chapadas por material ([materials-aprendiz.json](../scripts/action-sprites/materials-aprendiz.json)):
  linho, pele e couro em degraus, com linhas internas. Os quatro tons do linho ficam **fora** da ENDESGA 32 e valem só
  para o herói.
- **Goblin:** corpo novo, baixo e largo, com correia, ombreira e clava (46 px mais a cabeça desenhada em
  [head_goblin.py](../scripts/action-sprites/head_goblin.py)).
- **Golem:** corpo de pedregulhos soltos com núcleo aceso e cabeça desenhada
  ([head_golem.py](../scripts/action-sprites/head_golem.py)).
- **Slime:** desenhado direto em pixel art ([slime_pixel.py](../scripts/action-sprites/slime_pixel.py)), com expressões,
  um relógio de bolso engolido e cinco ações.
- **Chefe: o Cavaleiro Vazio.** Armadura sem ninguém dentro, correntes com cadeado no peito e espadão. O elmo
  ([head_knight.py](../scripts/action-sprites/head_knight.py)) tem chama que tremula. Na derrota (`collapse` no ator) as
  peças se soltam, o espadão finca no chão e a chama apaga. O dragão fica para uma fase futura.
- **Ainda falta:** as correntes do chefe não abrem quando os pré-requisitos são cumpridos; a sala é a mesma para todos.

### Depois da prova

- **Atualização (13/12/2026):** `hero/aprendiz-px` expandido para todas as **9 ações** (`idle`, `run`, `attack`, `defend`, `hit`, `victory`, `gather`, `flee`, `hide`) com a camada `arma-treino` (1,9–11,4 KB por folha), `vfx_pixel.py` ganhou `shield.webp`, `dust.webp` e `aura.webp`, e `PixelArena.vue` exibe os novos efeitos e o selo `🔒 Portão selado` no chefe.

| Etapa    | O que é                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Herói    | As 9 ações, o equipamento e os 5 tiers no novo render.                                                                                                |
| Monstros | Remodelar com silhuetas fortes (goblin baixo e largo, golem pesado, chefe maior que o herói); corrigir a queda do goblin e as asas cortadas do chefe. |
| Cenários | Um por tipo de missão ou por chefe.                                                                                                                   |
| Efeitos  | Por ação: defesa, crítico, fuga, vitória.                                                                                                             |
| Palco    | Decidir onde o combate aparece (ver decisão D5) e ligar tudo.                                                                                         |

## Parte 4: decisões suas

| #   | Pergunta                                                                                                      | Sugestão                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| D1  | Qual caminho?                                                                                                 | C (misto).                                                                |
| D2  | Altura do herói na tela, em pixels de arte: 48 ou 64?                                                         | Na prova: 62 px de corpo e cabeça desenhada de ~26 px (chibi).            |
| D3  | Câmera: de lado (como hoje) ou de cima em três quartos (como a referência)?                                   | De cima, uns 30°.                                                         |
| D4  | Pode comprar pacotes de cenário e efeitos? Até quanto?                                                        | Por ora, gratuitos (CC0): 0x72 na sala da prova.                          |
| D5  | Onde o combate aparece? Hoje é uma faixa de 420 px dentro do Pomodoro. A referência é uma cena inteira.       | Manter a faixa no Pomodoro e ter uma vista maior ao abrir o combate.      |
| D6  | Combate em pixel art dentro do Saguão pintado: a mistura de estilos está ok?                                  | Sim, se a moldura (bordas, textos, botões) continuar no estilo da Guilda. |
| A1  | Animar mesmo com os efeitos do Windows desligados? (aberta em [FASE-10-PENDENCIAS.md](FASE-10-PENDENCIAS.md)) | Sim, como no Saguão.                                                      |
