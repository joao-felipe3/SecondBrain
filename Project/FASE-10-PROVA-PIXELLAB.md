# Fase 10: prova do PixelLab

Escrito em 17/12/2026. Testa o PixelLab (ligado ao Claude Code por MCP) como fonte de **cenário e monstros**, sem mexer no
herói, que continua no caminho 3D → pixel do [FASE-10-ARTE-DIRECAO.md](FASE-10-ARTE-DIRECAO.md). Nada vai para o palco do
Pomodoro antes da sua aprovação no `/hero-lab`.

## Antes de começar

- Branch própria a partir da `main`: `exp/pixellab-proof`.
- Conferir o saldo antes de cada pedido (`get_balance`). O plano grátis tem limite diário; um tileset gasta mais de uma
  geração.
- Tudo o que vier do PixelLab fica em `assets-raw/pixellab/` (original) e entra em
  [LICENSES.md](../scripts/action-sprites/LICENSES.md): uso comercial liberado, proibido usar para treinar outra IA.
- O token fica só no `~/.claude.json`. Nunca em arquivo do repositório.

## Pedidos para colar no Claude Code

Um por vez, na ordem. Cada um termina com algo para você olhar.

### 1. Tileset da floresta

> Leia `Project/FASE-10-PROVA-PIXELLAB.md`, `Project/FASE-10-ARTE-DIRECAO.md` e `scripts/action-sprites/scene_tiles.py`.
> Com o MCP do PixelLab, crie um tileset top-down de 16 px: chão de grama de floresta escura (lower) e trilha de terra
> batida (upper), câmera de cima a uns 30°, contorno escuro e frio, poucas cores. Guarde o original em
> `assets-raw/pixellab/floresta/`. Monte uma cena de 240×135 com ele, no mesmo esquema do `scene_tiles.py`, ampliada 2×
> para 480×270, e me mostre lado a lado com o `floresta-foco.webp` atual.

### 2. Objetos da floresta

> Com o PixelLab, crie objetos de mapa na mesma escala do tileset: duas árvores (uma maior, uma menor), um arbusto, um
> tronco caído e uma pedra com musgo. Posicione na cena do passo 1, com sombra no chão, e me mostre o resultado.

### 3. Líder goblin

> Leia os atores do goblin em `scripts/action-sprites/actors/` e `scripts/adventure/chief.py`. Com o PixelLab, crie um
> líder goblin chibi (cabeça grande), baixo e largo, coroa tosca, clava maior que a do goblin comum, de três quartos
> como o herói, com corpo de uns 46 px mais a cabeça. Anime `idle`, `attack` e `hit` (por esqueleto, se der). Passe os
> quadros pela `palette.json` (ENDESGA 32) e pelo contorno do `pixelate.py`, monte as folhas no formato do `build.py` e
> me mostre ao lado do goblin atual e do chefe recolorido.

### 4. Palco

> No `/hero-lab`, seção "Palco do combate", adicione um botão "PixelLab (prova)" que põe o herói `aprendiz-px` contra o
> líder goblin novo, na cena da floresta. Não altere o `PixelArena.vue` usado no Pomodoro nem o botão "Pixel art (prova)".

## Andamento

- **Passo 1 (18/12/2026): aprovado.** Cena em `Frontend/public/sprites/scenes/floresta-px.webp`, montada
  por `scripts/action-sprites/scene_forest.py`. Gastou 3 gerações (restam 37 das 40 do plano de teste). As duas primeiras
  versões foram descartadas: grama azulada demais e contorno grosso demais. O modo `pro`, que aceita a paleta do jogo, não
  está liberado no plano de teste.
- **Passo 2 (18/12/2026): aprovado.** Dois pinheiros, arbusto, tronco e pedra na mesma cena. Gastou 7 gerações, 1 por objeto, com o arbusto e a pedra refeitos uma vez (restam 30 de 40). Retoques por script: verde mais frio, pinheiro pequeno e arbusto mais escuros, sombra embutida do arbusto removida.
- **Passo 3 (18/12/2026): aprovado.** Líder Grolm em `Frontend/public/sprites/monsters/grolm-px`, com `idle`, `attack` e `hit` por esqueleto, montado por `scripts/action-sprites/pixellab_actor.py`. Gastou 11 gerações (2 do personagem e 3 por animação, todas de primeira; restam 19 de 40). Retoques por script: cinco tons de oliva fora da ENDESGA 32, contorno colorido, um quadro borrado trocado pela pose parada.
- **Passo 4 (18/12/2026): feito, falta a sua avaliação.** Botão "PixelLab (prova)" no `/hero-lab`, com ×2 e ×3. O palco é o `PixelLabArena.vue`, separado do `PixelArena.vue`, que não mudou. O botão "Pixel art (prova)" hoje se chama "Sala inteira" e também não mudou. Falta medir no notebook (Intel HD 520).
- **Caminhada do Grolm (18/12/2026), a pedido:** `run` (avança) e `flee` (recua de costas, os mesmos quadros ao contrário), no lugar dos pulinhos. A travessia dele dura 1,5 s só na prova; o Pomodoro continua com os tempos de antes. Mais 3 gerações.
- **Derrota do Grolm (18/12/2026):** `defeat`, mais 3 gerações. Num quadro a clava sumia; foi colada do quadro vizinho.
- **Resto do saldo (18/12/2026):** herói e goblin parados, arena do Grolm e um slime de teste, 13 gerações.
- **Total gasto:** as 40 gerações do plano de teste.
- **Continuação:** [FASE-10-PIXELLAB-PLANO.md](FASE-10-PIXELLAB-PLANO.md).
- **Ordem dos terrenos:** o tileset foi pedido com terra embaixo (`lower`) e grama em cima (`upper`), ao contrário do pedido
  acima, porque o modo padrão costuma trocar os dois quando a grama é `lower`.

## Como avaliar

| Pergunta                                        | Sim / Não |
| ----------------------------------------------- | --------- |
| A floresta parece do mesmo jogo que o herói?    |           |
| O líder goblin lê bem no tamanho real (×2, ×3)? |           |
| A animação treme entre quadros?                 |           |
| Quanto da arte precisou de retoque à mão?       |           |
| Quantas gerações (créditos) a prova gastou?     |           |
| Roda liso no notebook (Intel HD 520)?           |           |

**Pronto quando:** você decidir se o PixelLab entra para cenário, para monstros, para os dois ou para nenhum.
