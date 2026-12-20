# Fase 10: plano de um mês de PixelLab

Escrito em 18/12/2026, depois da [prova](FASE-10-PROVA-PIXELLAB.md). Cobre herói, monstros, cenários e o mapa da campanha.
As regiões, os monstros e os cenários foram **aprovados em 18/12/2026**; nada disso está no código nem no roteiro ainda.

## 1. Quantas gerações

| Frente                   | O que entra                                                |  Gerações |
| ------------------------ | ---------------------------------------------------------- | --------: |
| Herói                    | Base (15), 4 roupas (60), 9 ações em 5 roupas (135)        |       210 |
| Capa e espada curta      | 2 camadas nas 5 roupas                                     |       520 |
| Monstros atuais          | Goblin, slime, golem, Cavaleiro Vazio e a derrota do Grolm |        82 |
| Monstros novos           | 5 comuns e 3 chefes (seção 3)                              |       156 |
| Cenários                 | 4 regiões, a arena do Grolm e o acampamento (seção 4)      |       116 |
| Mapa da campanha         | Mapa pintado (25) e 10 marcos                              |        35 |
| **Total**                |                                                            | **1.119** |
| **Com 50% para refazer** |                                                            | **1.680** |

- **Já feito com o saldo grátis:** herói parado, goblin parado, derrota e arena do Grolm. Se você aprovar, faltam cerca de
  1.093 gerações, ou 1.640 com a folga.
- **Plano:** Tier 1, US$ 12 por mês, 2.000 gerações e 8 pedidos ao mesmo tempo. Sobram cerca de 320. Valores informados
  pela ajuda do PixelLab em 18/12/2026; conferir no site antes de pagar.
- **Número mais incerto:** capa e espada. O PixelLab só dá o preço exato depois da assinatura, e esse orçamento é grátis.
- **De onde vêm os preços:** personagem 2 a 4, animação por esqueleto 3, criatura que não anda em duas pernas cerca de 25
  com as animações, objeto de cenário 1, tileset `pro` 15, imagem grande 25.
- **A folga de 50%:** na prova, o Grolm saiu de primeira e a floresta gastou 10 gerações onde 6 bastariam.

## 2. Regiões

A ordem segue o roteiro: no Final B da floresta, Nara reaparece na região 3, o Pântano. O fio comum é que Aldren, o
Cavaleiro Vazio, passou por cada lugar antes de você e ofereceu a cada chefe um jeito de não terminar o que começou.

| #   | Região                  | Nível | Quem volta                       | O que ela representa        |
| --- | ----------------------- | ----: | -------------------------------- | --------------------------- |
| 1   | Floresta do Sino Calado |     1 | Nara e Bram                      | Começar                     |
| 2   | Minas da Veia Partida   |     5 | Gloin                            | Perfeccionismo              |
| 3   | Pântano das Promessas   |    10 | Korga e Pip (e Nara, no Final B) | Prometer mais do que cabe   |
| 4   | Ruínas do Coro Mudo     |    20 | O arquivista e Ivo               | Esquecer o que já foi feito |
| 5   | O Salão Vazio           |    35 | Aldren, se a história permitir   | O que ficou pela metade     |

Os níveis são os das roupas do herói: cada roupa nova abre uma região.

## 3. Monstros

Cada um tem `idle`, caminhada, `attack`, `hit` e `defeat`. O recuo usa a caminhada ao contrário, sem gasto. A campanha só
troca o monstro desenhado; HP e dano continuam vindo da tarefa.

| Região   | Monstro                   | Papel | Como é                                                                   | Gerações |
| -------- | ------------------------- | ----- | ------------------------------------------------------------------------ | -------: |
| Floresta | Slime da Procrastinação   | Comum | O atual, redesenhado: gota verde com folhas e um galho presos dentro     |       25 |
| Floresta | Goblin da Distração       | Comum | Magro, orelhas grandes, faca curta; da mesma tribo do Grolm              |       17 |
| Floresta | Grolm                     | Chefe | Pronto, com a derrota                                                    |        3 |
| Minas    | Golem de Prazo            | Comum | O atual, redesenhado: blocos de pedra com veios de minério aceso         |       18 |
| Minas    | Kobold do Retoque         | Comum | Pequeno, capacete com vela, polindo a mesma pedra sem parar              |       17 |
| Minas    | Dorn, o Capataz de Ferro  | Chefe | Anão baixo e largo, armadura enferrujada, marreta; manda refazer tudo    |       18 |
| Pântano  | Sapo Lanceiro             | Comum | Sapo gordo de pé, lança de junco, colar de bilhetes molhados             |       17 |
| Pântano  | Fogo-fátuo                | Comum | Chama azul flutuante com rosto; chama para outro caminho                 |       25 |
| Pântano  | Morga, a Bruxa do Lodo    | Chefe | Curvada, chapéu de raízes, cajado cheio de fitas, uma para cada promessa |       18 |
| Ruínas   | Armadura Oca              | Comum | Armadura que anda sem ninguém dentro; antecipa o Cavaleiro Vazio         |       18 |
| Ruínas   | Livro Faminto             | Comum | Livro com dentes que come as próprias páginas                            |       25 |
| Ruínas   | O Escriba Sem Rosto       | Chefe | Túnica longa, capuz vazio, pena do tamanho de uma lança; apaga nomes     |       18 |
| Final    | Ecos da Névoa             | Comum | Monstros já vencidos, recoloridos em cinza-azulado por script            |        0 |
| Final    | Aldren, o Cavaleiro Vazio | Chefe | O atual, redesenhado: armadura nobre gasta, névoa saindo das frestas     |       19 |

A maioria anda em duas pernas de propósito: esses aceitam animação por esqueleto, que na prova saiu de primeira. Só o
slime, o fogo-fátuo e o livro são mais arriscados.

## 4. Cenários

Cada região nova usa um tileset e cerca de 10 objetos, e rende **duas cenas** de 480×270: a trilha e a arena do chefe. A luz
e as sombras são feitas por script, como na floresta.

| Região      | Trilha (coleta e caça)                                               | Arena do chefe                                                    | Gerações |
| ----------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- | -------: |
| Floresta    | Pronta                                                               | Acampamento goblin: paliçada, tendas, tambores e o sino           |        6 |
| Minas       | Túnel com trilhos, escoras, vagonete, cristais e cogumelos           | Forja parada: bigorna, correntes, fornalha apagada                |       25 |
| Pântano     | Passarela de tábuas, água escura, juncos, árvores tortas e lanternas | Ilha da bruxa: caldeirão, cabana e fitas penduradas               |       25 |
| Ruínas      | Pátio com colunas caídas, estátuas sem rosto e hera                  | Biblioteca aberta ao céu: estantes, órgão quebrado                |       25 |
| Final       | Estrada de pedra na névoa, com estandartes rasgados da guilda        | Espelho do Saguão: mesmas mesas, lareira apagada, cadeiras vazias |       25 |
| Acampamento | Fogueira, barraca, tronco e mochila, sobre o chão de cada região     | Não tem                                                           |       10 |

- As ervas de mana continuam sendo o que se colhe em todas as regiões. O desenho atual serve.
- O foco pausado (`hide`) usa a trilha da região, com o herói atrás da pedra ou do tronco. Não gasta.

### Mapa da campanha

Um pergaminho com as cinco regiões ligadas por uma trilha: floresta embaixo à esquerda, minas na montanha, pântano no
centro, ruínas no alto e o Salão Vazio no fim, coberto de névoa. Cada região tem um marco fechado e um aberto. A névoa, a
trilha percorrida e a posição do herói são código.

## 5. Etapas

Cada etapa termina com a sua aprovação no `/hero-lab`. Nada vai para o Pomodoro antes da etapa 7.

### Etapa 1. Antes de assinar

Para o mês pago não correr enquanto se decide.

- [x] Commit da prova.
- [ ] Medir a fluidez no notebook (Intel HD 520).
- [x] Derrota do Grolm, com o saldo grátis (3 gerações, de primeira).
- [x] Aprovar as listas das seções 2, 3 e 4.
- [x] Escrever o pedido em inglês de cada peça: [FASE-10-PIXELLAB-PEDIDOS.md](FASE-10-PIXELLAB-PEDIDOS.md).

### Etapa 2. Assinar e testar o herói (até 45 gerações)

- [x] Assinar o Tier 1 e conferir o saldo: 2.000 gerações, renova em **18/01/2027**.
- [ ] Orçamento da capa e da espada. A capa parada custa 7 gerações; o preço de vesti-la em cada animação só aparece
      depois que ela existe. A espada precisa de uma versão sem roupa do herói.
- [x] Herói só pelo texto, sem enviar o desenho: feito com o saldo grátis, na segunda tentativa.
- [x] Aprovar o herói novo no `/hero-lab`: aprovado em 18/12/2026.
- [x] Animar `idle` e `attack`: saíram de primeira.

**Se não parecer você**, o herói continua no caminho 3D e o resto do plano segue.

### Etapa 3. Herói completo

- [x] Nove ações no Aprendiz (`hero/aprendiz-pl`): `idle`, `run`, `attack`, `defend`, `hit`, `victory`, `gather`, `flee`, `hide`.
- [x] Escudeiro (`hero/escudeiro-pl`), com as nove ações.
- [ ] Aventureiro, Veterano e Lendário (item 51 e AV12).
- [ ] Capa e espada curta, primeiro em uma roupa só.

### Etapa 4. Monstros atuais

- [x] Goblin (`monsters/goblin-pl`) e golem (`monsters/golem-pl`, versão 2), na prova do `/hero-lab`.
- [x] Cavaleiro Vazio (`monsters/knight-pl`, tom 1), na prova do `/hero-lab`.
- [x] Slime (`monsters/slime-pl`, versão 2, reduzido), na prova do `/hero-lab`.
- [x] Arena do Grolm (`floresta-chefe-px`), com o saldo grátis.
- [x] Acampamento da pausa: a cena, na prova do `/hero-lab`.

### Etapa 5. Regiões novas, uma por vez

- [x] Minas: cenas, kobold e Dorn, na prova do `/hero-lab`.
- [x] Pântano: cenas, sapo, fogo-fátuo e Morga, na prova do `/hero-lab`.
- [x] Ruínas: cenas, armadura, livro e Escriba, na prova do `/hero-lab`.
- [x] Salão Vazio: cenas e Ecos da Névoa, na prova do `/hero-lab`.

### Etapa 6. Mapa da campanha

- [x] Arte do mapa (versão 2) e os cinco marcos, na prova do `/hero-lab`, com a trilha, a névoa e o herói andando.
- [ ] Tela com névoa, trilha e regiões (AV11).
- [ ] Regiões liberadas pelo nível, calculadas no Backend (AV10).

### Etapa 7. Levar ao Pomodoro

**19/12/2026, antecipada em parte a seu pedido, antes da medição no notebook:** a tela de foco usa o herói, os cinco
monstros da Floresta e as cenas da trilha e do chefe. O botão "Arte antiga" do palco volta ao que era. Falta o resto.

- [ ] Trocar as folhas no `PixelArena.vue` e na tela cheia do foco.
- [ ] Suíte de testes inteira e nova medição no notebook.

### Etapa 8. Fechar o mês

- [ ] Baixar todos os originais para `assets-raw/pixellab/`. A ajuda do PixelLab não confirma o acesso depois do fim do plano.
- [ ] Registrar tudo em [LICENSES.md](../scripts/action-sprites/LICENSES.md).
- [ ] Cancelar antes da renovação.

As etapas 1 a 5 e a arte da 6 precisam do PixelLab. O código da 6 e a etapa 7 podem passar do mês. A história das regiões 2
a 5 também, porque é texto.

## 6. Regras de gasto

- Conferir o saldo antes de cada lote.
- Aprovar a peça parada antes de animar.
- Parar e avisar se uma frente passar de 1,5 vez o previsto.
- Se faltar saldo, cortar nesta ordem: espada em camada, capa em camada, fogo-fátuo, livro.
- Gerar um tamanho só e ampliar ×2, ×3 ou ×4, em vez de uma folha para o painel e outra para a tela cheia.
- Aplicar a paleta por script, não no pedido. Assim, trocar de paleta depois não gasta gerações.

## 7. Gasto real

| Data       | Etapa | Peça                                                                                         | Previsto | Gasto | Saldo         |
| ---------- | ----- | -------------------------------------------------------------------------------------------- | -------: | ----: | ------------- |
| 18/12/2026 | Prova | Floresta, Grolm e caminhada                                                                  |        — |    24 | 16 (de teste) |
| 18/12/2026 | 1     | Derrota do Grolm                                                                             |        3 |     3 | 13 (de teste) |
| 18/12/2026 | 2     | Herói pelo texto, 2 tentativas                                                               |       15 |     4 | 9             |
| 18/12/2026 | 4     | Goblin parado                                                                                |        2 |     2 | 7             |
| 18/12/2026 | 4     | Arena do Grolm, 6 objetos                                                                    |        6 |     6 | 1             |
| 18/12/2026 | 4     | Slime parado, teste                                                                          |        — |     1 | 0             |
| 18/12/2026 | 3     | Nove ações do Aprendiz                                                                       |       27 |    42 | 1.958         |
| 18/12/2026 | 3     | Escudeiro parado                                                                             |       15 |    15 | 1.943         |
| 18/12/2026 | 3     | Nove ações do Escudeiro                                                                      |       27 |    30 | 1.913         |
| 18/12/2026 | 4     | Cinco animações do goblin                                                                    |       15 |    15 | 1.898         |
| 18/12/2026 | 4     | Golem parado, 2 versões                                                                      |        3 |     6 | 1.892         |
| 18/12/2026 | 4     | Cinco animações do golem                                                                     |       15 |    15 | 1.877         |
| 18/12/2026 | 4     | Cavaleiro Vazio parado                                                                       |        4 |     3 | 1.874         |
| 18/12/2026 | 4     | Cinco animações do Cavaleiro                                                                 |       15 |    15 | 1.859         |
| 18/12/2026 | 4     | Slime, 3 versões e o ataque                                                                  |       10 |     7 | 1.852         |
| 18/12/2026 | 4     | Bote e derrota do slime                                                                      |        5 |     4 | 1.848         |
| 18/12/2026 | 5     | Kobold e Dorn parados                                                                        |        5 |     5 | 1.843         |
| 18/12/2026 | 4 e 5 | Acampamento (3) e Minas (2)                                                                  |        5 |     5 | 1.838         |
| 18/12/2026 | 4     | Acampamento maior, 3 versões                                                                 |        3 |     3 | 1.835         |
| 18/12/2026 | 5     | Dorn baixo, 3 versões                                                                        |        3 |     6 | 1.829         |
| 18/12/2026 | 5     | Cinco animações do kobold                                                                    |       15 |    18 | 1.811         |
| 18/12/2026 | 5     | Cinco animações do Dorn                                                                      |       15 |    15 | 1.796         |
| 18/12/2026 | 4     | Trilha da floresta, 3 versões                                                                |        3 |     3 | 1.793         |
| 18/12/2026 | 5     | Pântano: 4 cenas e 3 monstros                                                                |       15 |    12 | 1.781         |
| 18/12/2026 | 5     | Animações dos 3 do Pântano                                                                   |       40 |    35 | 1.746         |
| 19/12/2026 | 5     | Ruínas: 4 cenas e 3 monstros                                                                 |       15 |    14 | 1.732         |
| 19/12/2026 | 5     | Armadura, Escriba e 4 livros                                                                 |       40 |    40 | 1.692         |
| 19/12/2026 | 5     | Animações do Livro Faminto                                                                   |        8 |     6 | 1.686         |
| 19/12/2026 | 5     | Final e acampamento: 6 cenas                                                                 |        6 |     6 | 1.680         |
| 19/12/2026 | 6     | Mapa: 4 versões e 7 marcos                                                                   |       35 |    11 | 1.669         |
| 19/12/2026 | 3     | Teste do chapéu: 5 versões                                                                   |        3 |     5 | 1.664         |
| 19/12/2026 | 3     | Familiares parados: 8 versões                                                                |        — |     8 | 1.656         |
| 19/12/2026 | 3     | Familiares: 2 menores e 12 animações                                                         |       25 |    14 | 1.642         |
| 19/12/2026 | 3     | Personagens da história parados: 10, com 4 refeitos                                          |       20 |    14 | 1.628         |
| 19/12/2026 | 3     | Personagens: 21 animações e 17 pedidos de retrato                                            |       45 |    38 | 1.590         |
| 19/12/2026 | 9     | Tomé (em pé e preso), Lio e Nara com o lenço, parados                                        |       10 |     7 | 1.583         |
| 19/12/2026 | 9     | Tomé, Lio e Nara: 7 animações e 3 retratos; irmã de Tomé e Barqueiro parados, com 3 refeitos |       20 |    15 | 1.568         |
| 19/12/2026 | 9     | Irmã de Tomé e Barqueiro: 5 animações e 2 retratos; Tomé com dor                             |       10 |     8 | 1.560         |
| 19/12/2026 | 9     | Cenas de Orvalho e da ponte; Fiapo, armadilha, Grolm rendido e Bram com a viga, parados      |       15 |    12 | 1.548         |
| 19/12/2026 | 9     | Fiapo, armadilha, Grolm e Bram: 5 animações e 4 pedidos de retrato                           |       12 |     9 | 1.539         |
| 19/12/2026 | 9     | Árvore dos Nomes, sino sem badalo, 14 selos e 5 laços, parados                               |       25 |    11 | 1.528         |
| 19/12/2026 | 10    | Minas, lote 1: mineira parada, Livro de Inspeção, portão, cadinho e pilha (2 de cada)        |        8 |     8 | 1.520         |
| 19/12/2026 | 10    | Minas, lote 1: portão refeito (2) e o peitoral para a pilha montada por script               |        3 |     3 | 1.517         |
| 19/12/2026 | 10    | Minas, lote 2: gesto e retrato da mineira e 7 objetos                                        |       12 |     9 | 1.508         |
| 19/12/2026 | 10    | Pântano: 4 personagens, 12 objetos e 2 cabanas; carrinho das Minas refeito                   |       27 |    19 | 1.489         |
| 19/12/2026 | 10    | Pântano: cinco peças refeitas                                                                |        5 |     5 | 1.484         |
| 19/12/2026 | 10    | Ruínas: variações, gesto do arquivista e objetos                                             |       19 |    11 | 1.473         |
| 19/12/2026 | 10    | 24 selos do Mapa de Destinos em três folhas; consertos por script                            |        8 |     3 | 1.470         |

O Aprendiz passou do previsto em 15 gerações: corrida, fuga, defesa, vitória e colheita foram refeitas porque a espada sumia.
A causa e a solução estão nos [pedidos](FASE-10-PIXELLAB-PEDIDOS.md), para as outras roupas não repetirem o erro.

## 8. Decisões suas

| #   | Pergunta                         | Proposta                                                                                      |
| --- | -------------------------------- | --------------------------------------------------------------------------------------------- |
| P1  | As regiões, os nomes e os temas? | **Aprovado em 18/12:** os da seção 2                                                          |
| P2  | Os monstros e chefes?            | **Aprovado em 18/12:** os da seção 3                                                          |
| P3  | Uma região abre só pelo nível?   | Não: pelo nível **ou** ao terminar a anterior, para ninguém ficar parado esperando o nível 35 |
| P4  | Aldren pode voltar ao Saguão?    | Sim, em um dos finais, conforme as marcas da campanha                                         |
| P5  | A ENDESGA 32 continua?           | Sim, pedindo a licença ao autor antes de publicar o app                                       |

A ferida e o dilema de cada companheiro foram resolvidos em 19/12/2026 no [arco da campanha](FASE-10-AVENTURA-CAMPANHA.md).

## 9. Arte da campanha revisada (19/12/2026)

A história foi revisada em 19/12/2026: [arco da campanha](FASE-10-AVENTURA-CAMPANHA.md), [Floresta v2](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md)
e os requisitos AV24 a AV60 da [Aventura](FASE-10-AVENTURA-REQUISITOS.md). As regiões, os níveis e os chefes continuam os
das seções 2 e 3. Esta seção lista só a arte **nova** que a revisão pede. Os pedidos em inglês estão nos
[pedidos](FASE-10-PIXELLAB-PEDIDOS.md#campanha-revisada-19122026).

### Quantas gerações

| Frente                       | O que entra                                                                                                                                                            | Gerações |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------: |
| Personagens novos            | Tomé, a irmã de Tomé, Lio e o Barqueiro: parado, gesto e retrato; mais Tomé caído sob o galho                                                                          |       15 |
| Quem pede no mural           | 10 retratos de clientes dos contratos (o moleiro de Orvalho entre eles)                                                                                                |       15 |
| Variações de quem já existe  | Fiapo, goblin na armadilha, Grolm rendido, Bram segurando a ponte, Cavaleiro rachado, Aldren sem elmo ajoelhado, kobold lixando a pedra, Nara com o lenço vermelho (4) |       21 |
| Floresta v2                  | Cena da ponte (inteira e caída), armadilha de corda, sino, badalo e sino sem badalo                                                                                    |        6 |
| Vila de Orvalho              | Praça para o epílogo: uma cena inteira, em até 3 versões                                                                                                               |        3 |
| Achados da névoa             | Um objeto por Achado, mais o acampamento antigo da Árvore dos Nomes                                                                                                    |        9 |
| Mural de contratos           | Cartaz comum e especial, 5 ícones de tipo, 3 de recompensa                                                                                                             |       10 |
| Mapa de Destinos da Floresta | 14 selos, um por marca                                                                                                                                                 |       14 |
| Laços                        | 5 ícones, um por degrau                                                                                                                                                |        5 |
| **Total agora**              |                                                                                                                                                                        |   **98** |
| Selos das outras regiões     | Cerca de 30, quando os roteiros das regiões 2 a 5 estiverem escritos. Desses, 24 já estão na seção 10                                                                  |       30 |
| **Total com os selos**       |                                                                                                                                                                        |  **128** |
| **Com 50% para refazer**     |                                                                                                                                                                        | **~190** |

- **Cabe no mês:** o saldo era 1.590 depois da última linha do gasto real. Herói, capa e espada, que ainda faltam, ficam
  com bem mais da metade.
- **O que é script, não PixelLab:** os nós em silhueta do Mapa de Destinos, o vislumbre da lamparina (montado com a arte
  do Saguão e da vila), Lio e Nara envoltos em névoa (recolor), a tribo de Grolm no final (os goblins atuais) e a ponte
  caindo (as duas versões da cena trocadas por código).
- **Lenço da Nara:** a história usa o lenço vermelho como pista, e o desenho aprovado não tem um. Entra no parado, no gesto e
  no retrato. A pintura do Saguão também não tem: retocá-la fica para você decidir.
- **Ordem de corte, se faltar saldo:** selos das outras regiões, retratos do mural (usar silhuetas), vila de Orvalho (usar
  a trilha da floresta com o sino), kobold lixando, Barqueiro.

### Etapa 9. Campanha revisada

Depois da aprovação do roteiro v2. Nada aqui entra no Pomodoro antes da etapa 7.

- [x] Personagens novos: Tomé e Lio primeiro, porque aparecem na Floresta e no arco inteiro.
- [x] Variações da Floresta: Nara com o lenço, Fiapo, goblin na armadilha, Bram na ponte, Grolm rendido.
- [x] Cena da ponte.
- [x] Objetos da Floresta v2 e o acampamento antigo da Árvore dos Nomes.
- [x] Vila de Orvalho, com a irmã de Tomé.
- [ ] Mural: cartazes, ícones e os 10 retratos de quem pede.
- [x] Selos do Mapa de Destinos da Floresta e ícones de laço.
- [ ] Final: Cavaleiro rachado e Aldren sem elmo ajoelhado. A Cadeira de Lio vai junto.
- [ ] Achados das regiões 2 a 5 e o Barqueiro.
- [ ] Selos das outras regiões, só depois dos roteiros delas.

## 10. Arte das Minas, do Pântano e das Ruínas (19/12/2026)

Os roteiros das regiões 2 a 4 foram escritos em 19/12/2026: [Minas](FASE-10-AVENTURA-ROTEIRO-MINAS.md),
[Pântano](FASE-10-AVENTURA-ROTEIRO-PANTANO.md) e [Ruínas](FASE-10-AVENTURA-ROTEIRO-RUINAS.md). A seção 9 já cobre os
Achados (Molde Partido, Pedra Sem Fim, Fita de Lio, Barqueiro, Partitura, Estátua com Rosto) e o kobold lixando. Esta seção
lista só o que os roteiros pedem **a mais**. Os pedidos em inglês estão nos
[pedidos](FASE-10-PIXELLAB-PEDIDOS.md#minas-pântano-e-ruínas-19122026).

### Quantas gerações

| Frente                    | O que entra                                                                                                                                                                                  | Gerações |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------: |
| Minas: personagem         | A mineira do suporte: parado, gesto e retrato                                                                                                                                                |        6 |
| Minas: objetos            | Livro de Inspeção, portão com carimbo e tubo (2), pilha dos refeitos (2), suporte de lamparina, armadura pequena, carrinho de minério, cadinho (2), chaleira, rebite, Lâmina Pronta, minério |       14 |
| Pântano: personagens      | Bartô, o sapo do portão (parado e retrato), Nara sentada na lama com o lenço cinza, Pip sem capuz (retrato)                                                                                  |        8 |
| Pântano: objetos          | Caixinha do Barqueiro, árvore das fitas (2), galho com fitas, balsa, ponte de cordas (2), tábua pintada, junco, 3 ícones de fita (ativa, cumprida, solta)                                    |       12 |
| Pântano: cenas            | Interior da cabana de Korga e interior da cabana de Morga, uma cena cada, em até 3 versões                                                                                                   |        6 |
| Ruínas: variações         | Armadura Oca ajoelhada, Escriba com rosto, Ivo cantando, gesto do arquivista restaurando                                                                                                     |       12 |
| Ruínas: objetos           | Mesa de restauro (2), página rasgada, pórtico dos nomes (2), corredor dos nomes (2)                                                                                                          |        7 |
| Selos do Mapa de Destinos | 24 selos (8 por região) em duas folhas, com retoques                                                                                                                                         |        8 |
| **Total agora**           |                                                                                                                                                                                              |   **73** |
| **Com 50% para refazer**  |                                                                                                                                                                                              | **~110** |

- **Os 24 selos saem dos "cerca de 30" da seção 9.** Os do Salão Vazio, já escritos, estão na subseção abaixo. O
  total da seção 9 sobe de 128 para cerca de 171 sem a folga.
- **Cabe no mês:** o saldo na última linha do gasto real é 1.528. Herói, capa e espada, que ainda faltam, continuam sendo a
  maior parte.
- **O que é script, não PixelLab:** a bigorna e as demais marcas riscadas a carvão no mapa do Saguão (feitas com os ícones de
  32 px), o brilho do cadinho, a crônica apagada e restaurada (só exibição), as rachaduras de Dorn se desfazendo, as fitas
  voando quando Morga as solta e a luz da Estátua com Rosto acendendo.
- **O que reaproveita desenhos que já existem:** o gesto de Ivo cantando e o do arquivista partem dos desenhos aprovados; o
  Escriba com rosto e a Armadura Oca ajoelhada partem dos monstros aprovados. Nenhum personagem é redesenhado.
- **Ordem de corte, se faltar saldo:** selos das Ruínas e do Pântano (usar os da Floresta como modelo, sem arte nova),
  interiores das cabanas (usar a trilha da região), ícones de fita (texto), pilha dos refeitos e carrinho de minério.

### Etapa 10. Minas, Pântano e Ruínas

Depois da aprovação dos três roteiros. Nada aqui entra no Pomodoro antes da etapa 7.

- [ ] Personagens: a mineira, Bartô, Nara sentada com o lenço cinza e Pip sem capuz.
- [ ] Variações das Ruínas: Armadura Oca ajoelhada, Escriba com rosto, Ivo cantando e o arquivista restaurando.
- [ ] Objetos das Minas: portão, Livro de Inspeção, cadinho e pilha dos refeitos primeiro, porque aparecem nos gargalos.
- [ ] Objetos do Pântano: árvore das fitas, balsa, ponte de cordas e os 3 ícones de fita.
- [ ] Objetos das Ruínas: mesa de restauro, pórtico e corredor dos nomes.
- [ ] Interiores das cabanas de Korga e de Morga.
- [ ] 24 selos do Mapa de Destinos, só depois de aprovados os três roteiros.

### Salão Vazio e relíquias

O [roteiro do Salão Vazio](FASE-10-AVENTURA-ROTEIRO-SALAO.md) reaproveita quase tudo: Aldren, Lio, a Cadeira de Lio, o
Espelho do Saguão e os Ecos da Névoa (monstros recoloridos por script) já existem. Entra só o que falta:

| Frente                         | O que entra                                                                                                                | Gerações |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | -------: |
| Objetos do Salão               | Estandarte rasgado e estandarte remendado (1 cada), parede de espelho escuro (2)                                           |        4 |
| Selos do Salão                 | 9 selos (6 marcas e os 3 finais), em mais uma folha                                                                        |        3 |
| Relíquias                      | 8 ícones de 32 px: Mapa Inteiro, Meia Carta, Rebite, Fita de Pip, Pena do Coro, Armadura Vazia, Giz de Lio e Mesa Completa |        8 |
| **Total do Salão e relíquias** |                                                                                                                            |   **15** |

- **Os selos do Salão passam dos "uns 6" para 9**, porque os três finais também ganham selo. O total da seção 10 sobe de 73
  para 88, e com a folga, de ~110 para ~132.
- **Script, não PixelLab:** a Armadura Vazia posta no Saguão (a armadura do Cavaleiro sem ninguém dentro, recolorida), a Mesa
  Completa (a pintura do Saguão com a cadeira de Aldren ocupada), as rachaduras e o rosto sem elmo, e as vinhetas do espelho
  (as silhuetas do Mapa de Destinos trocadas por código).
- **Ordem de corte:** relíquias (usar texto), selos dos finais, espelho escuro (usar a parede do Espelho do Saguão).
- [ ] Estandartes, parede de espelho e os 3 ícones de relíquia do Salão.
- [ ] Os 5 ícones de relíquia das regiões anteriores.
- [ ] 9 selos do Salão, depois de aprovado o roteiro.
