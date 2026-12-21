# Aventura, região 2: as Minas da Veia Partida (rascunho v1)

Escrito em 19/12/2026, depois da Floresta v2. Segue o [arco da campanha](../FASE-10-AVENTURA-CAMPANHA.md) e usa as marcas
plantadas no [roteiro da Floresta](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md). É um rascunho para você aprovar: nada daqui está
no código, e os números (minério, dados, custos) precisam ser calibrados por simulação, como foi feito com as ervas.

## Em uma frase

Uma mina onde nada é aceito de primeira, e um capataz de ferro que repete a mesma ordem há três anos porque ninguém a
desfez. A região fala de **perfeccionismo**: o jogo nunca recompensa refazer mais do que terminar.

## Estrutura

| Item              | Valor                                                                                                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nível de abertura | 5, ou ao terminar a Floresta                                                                                                                                                       |
| Focos             | 24, mais 5 dos Achados (opcionais)                                                                                                                                                 |
| Gargalos escritos | Foco 1 (abertura), foco 12 (a encomenda de Aldren) e foco 23 (Dorn)                                                                                                                |
| Trilha            | Nove dos 24 focos são espaços sorteados por pré-requisito (_storylets_), com 21 cenas alternativas; os outros 15 são fixos. Há 7 decisões (a 3 é condicionada), mais 2 nos Achados |
| Quem volta        | **Gloin**, o ferreiro que forjou a armadura do Cavaleiro                                                                                                                           |
| Quem acompanha    | Brasa, Bram e, se a marca `nara` existe, Nara                                                                                                                                      |
| Chefe             | Dorn, o Capataz de Ferro                                                                                                                                                           |
| Regra de ouro     | Metade das pausas sem decisão. Só 3 dos 24 focos têm texto fixo; o resto muda conforme as marcas                                                                                   |

## O que é novo em relação à Floresta

| Novidade                        | Para que serve                                                                                                        |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Minério**                     | O saque de coleta da região. Paga a forja de Gloin e algumas decisões. Substitui as ervas como moeda principal        |
| **Bastante** (qualidade oculta) | Sobe cada vez que você aceita "está bom" em vez de refazer. Dorn lê esse valor. Vai de 0 a 4 e nunca desce            |
| **Laço com Gloin**              | Cinco degraus, como os de Bram. Ele só corre risco depois de duas cenas de convívio (focos 9 e 11)                    |
| **Trilha de _storylets_**       | Primeira região que não é uma sequência fixa: o foco seguinte é sorteado entre cenas cujos pré-requisitos você cumpre |
| **Decisão condicionada**        | A decisão 3 só existe se a marca `badalo-levado` existir. Quem não a tem vê só uma cena curta                         |

**Economia.** A bolsa leva até 8 minérios e continua levando 6 ervas.

| Ganho por foco | Minério | Ervas |
| -------------- | ------: | ----: |
| Coleta         |  2 ou 3 |     0 |
| Caça           |  0 ou 1 |     1 |

Custos: refazer uma peça com alguém, 2 ou 3 minérios; reacender a forja de Gloin, 5. A lamparina continua custando 3
ervas. Como na Floresta, nenhuma escolha fica travada por falta de recurso: a versão sem custo existe, só é menos
generosa.

## Ato 1: Chamado

**Foco 1 — A bigorna no mapa** (gargalo de abertura)

> Na mesa do Saguão, o mapa tem um desenho novo, riscado em carvão: uma bigorna. Ao lado, duas palavras: VEIA PARTIDA.
> Bram passa o polegar por cima e não borra. "Armadura assim não se compra", ele diz. "Se faz."
> Brasa já está na porta.

- Com `nara`: Nara está de mochila pronta. _"Eu vou na frente."_ Bram: _"Não vai."_ Ela ri, e vai ao lado dele.
- Sem `nara`: Bram dobra a metade do mapa que tem e guarda no bolso. Não diz o nome dela.
- Com `badalo-levado`: um recado de Agda, na mesa: _"O sino toca pela metade. Dizem que o badalo foi para as minas."_

**Foco 2 — A porta da inspeção**

> A entrada da mina é uma porta de ferro com um carimbo no meio e um tubo de bronze que sobe pela rocha. Do tubo sai uma
> voz de bigorna: _"NADA SAI DAQUI SEM INSPEÇÃO. NADA ENTRA SEM INSPEÇÃO. REFAÇA."_

| Se você tem      | O que acontece                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `fiapo`          | Uma portinha lateral abre. É Fiapo, o goblin que você soltou, com o fiapo de pano vermelho no pescoço    |
| `grolm-livre`    | Dois goblins da tribo de Grolm baixam as lanças e abrem passagem sem dizer nada                          |
| nenhuma das duas | Bram bate no carimbo com a palma, três vezes. A porta cede. _"Anão sabe fechar. Anão não sabe trancar."_ |

Primeira cena de convívio de Bram (e de Nara, se `nara`) na região. Sem decisão.

**Foco 3 — A mineira e o suporte** (decisão 1: refazer ou deixar pronto)

> Uma mineira de barba trançada lixa um suporte de lamparina, o mesmo gesto, de novo e de novo. "Nove dias", ela diz sem
> levantar a cabeça. "Dorn devolve toda tarde. Diz que falta um pouco."
> Ao lado dela, uma pilha de suportes idênticos. Brasa cheira um deles. Está perfeito.

| Escolha                               | Agora                                                                 | Marca / qualidade            | Depois                                                          |
| ------------------------------------- | --------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------- |
| Ajudar a refazer                      | Gasta 2 minérios; o suporte sai mais bonito                           | nenhuma                      | Dorn devolve do mesmo jeito. A mineira agradece e volta ao lixa |
| Dizer que está bom e levar você mesmo | Você leva o suporte até o tubo. Dorn resmunga e aceita, de má vontade | `mineira-livre`; Bastante +1 | No foco 18 ela está do seu lado; no chefe, sua voz pesa         |
| Pular: **Bram decide**                | Bram pesa o suporte na mão, diz "serve" e leva ele mesmo              | `mineira-livre`              | Como a segunda, sem o Bastante                                  |

Aviso "a mineira vai se lembrar disso" na segunda escolha (retorno garantido no foco 18 e no chefe).

**Foco 4 — Acampamento** (storylet de descanso, uma entre três)

| Pré-requisito  | Cena                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Qualquer       | Brasa dorme numa pedra morna. Bram: _"Pegar o martelo é fácil. Largar é a parte difícil."_                     |
| `nara`         | Nara conta os trilhos com os dedos. _"Eu queria que alguém me dissesse quando parar."_ Bram finge que não ouve |
| `bram-poupado` | Bram não olha para você. Come em silêncio, sozinho, e sai primeiro de manhã                                    |

Sem decisão. É uma pausa.

**Foco 5 — Dois caminhos** (decisão 2: o certo ou o rápido)

> A galeria se divide. À esquerda, trilhos limpos, lamparinas acesas, setas pintadas: o caminho do Capataz. À direita,
> um buraco baixo com cheiro de goblin.

Com a lamparina acesa, a dificuldade do dado aparece. Sem vislumbre nesta decisão.

| Escolha                                           | Agora                                                                                             | Depois                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| O caminho do Capataz                              | Seguro, passa pelo posto de inspeção. Saque normal                                                | Foco 6 na versão "posto de inspeção"                                                           |
| O caminho do goblin                               | Com `fiapo`: Fiapo guia, e você acha uma veia escondida (+2 minérios). Sem: dado, 9 ou mais passa | Foco 6 na versão "galeria velha". Se falhar: sai pelo outro lado, saque menor, sem perder nada |
| Pular: **Nara decide** (ou **Brasa**, sem `nara`) | Nara escolhe o atalho. Brasa escolhe o buraco de gato                                             | Como "o caminho do goblin"                                                                     |

**Foco 6 — O que o caminho mostrou**

- Posto de inspeção: Bram vê pilhas de peças refugadas, todas marcadas com o mesmo carimbo. _"Ninguém aqui é preguiçoso."_
- Galeria velha: nas paredes, nomes de mineiros gravados e riscados. Brasa para num deles, o mais fundo. _"G."_
- Sem decisão. O foco seguinte já pede Gloin.

## Ato 2: Crise

**Foco 7 — A veia partida** (storylet de lugar)

> A galeria termina num paredão de pedra com uma fenda no meio. Dos dois lados da fenda, a mesma veia de minério,
> reluzindo para o outro lado. "Quando a montanha tremeu, a veia se partiu", diz uma voz antiga que ninguém vê. "A mina
> inteira cava para juntar as metades. Direito. Direito de novo."

Com `nara`: Nara encosta a mão no minério e sente o frio. _"Parece uma coisa que ninguém quer terminar."_
Sem decisão.

**Foco 8 — Os goblins na galeria** (storylet com decisão condicionada)

Quem você encontra depende das marcas:

| Se você tem      | Cena                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `grolm-livre`    | A tribo de Grolm acampou numa galeria seca. Grolm dá a você um mapa das galerias e diz: _"O homem de armadura saiu sem olhar para trás."_ |
| `badalo-levado`  | Grolm está encurralado numa gruta, abraçado ao badalo. **Decisão 3**, abaixo                                                              |
| nenhuma das duas | Um goblin mineiro mostra o caminho em troca de um pedaço de pão. Ele fala de Grolm, de longe: _"Sumiu. Ou foi preso."_                    |

**Decisão 3: o badalo** (só existe com `badalo-levado`)

> "O homem mandou: leve o sino para a mina e deixe calado." Grolm aperta o badalo contra o peito. "Eu não queria. O sino
> fazia ele sentir, e ele não queria sentir."

| Escolha                | Agora                                                                                | Marca              | Depois                                                 |
| ---------------------- | ------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------ |
| Pedir com a verdade    | "O sino toca por uma vila." Grolm entrega o badalo                                   | `badalo-devolvido` | Orvalho toca inteiro de novo; no epílogo, a vila canta |
| Tomar à força          | Dado, 10 ou mais. Falhar: Grolm foge com o badalo e dá uma segunda chance no foco 20 | `badalo-devolvido` | Como a primeira, mas Grolm não volta a aparecer        |
| Pular: **Bram decide** | Bram senta no chão ao lado dele e espera. Grolm entrega depois de um tempo           | `badalo-devolvido` | Como a primeira, e o laço de Bram sobe                 |

Sem `badalo-devolvido`, o sino de Orvalho continua tocando pela metade. A marca `badalo-levado` some quando o badalo
volta.

**Foco 9 — O martelo no escuro** (convívio 1 com Gloin)

> No fundo de uma galeria lateral, uma forja pequena, acesa. Um anão grisalho martela uma couraça que nunca fica pronta.
> Não levanta a cabeça. "A inspeção é às nove. Preciso terminar."
> Brasa se esfrega na bota dele. Ele quase sorri, e volta ao martelo.

Gloin não responde às suas perguntas. Responde às perguntas de Brasa. Sem decisão.

**Foco 10 — A inspeção** (decisão 4: ajudar ou parar)

> O sino de Dorn bate nove vezes. O tubo de bronze fala: _"MOSTRE A PEÇA."_ Gloin ergue a couraça. Passa um instante. _"AINDA
> NÃO. REFAÇA."_ Gloin joga a peça na forja, sem uma palavra, e pega o martelo de novo.

| Escolha                 | Agora                                                                           | Laço Gloin       | Depois                                                       |
| ----------------------- | ------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------ |
| Ajudar a refazer        | Gasta 3 minérios. Você e Gloin batem a couraça juntos. Ela sai boa, e ele sorri | sobe             | No foco 12 ele demora a se abrir: ainda está dentro do ciclo |
| Dizer "chega, Gloin"    | Ele vira para você, furioso. Depois larga o martelo e se senta. Bastante +1     | cai, depois sobe | No foco 12 ele já está mais perto de falar                   |
| Pular: **Brasa decide** | Brasa salta no ombro dele e arranca o martelo com a pata. Gloin ri, e para      | sobe pouco       | Como "chega, Gloin", sem o Bastante                          |

Sem aviso "vai se lembrar": a consequência é o tom do foco 12, não uma marca.

**Foco 11 — O jantar nas galerias** (storylet de convívio 2 com Gloin)

> Gloin divide pão com a guilda. Fala pouco. Ao terminar, tira da bolsa um rebite de ferro e o gira entre os dedos. "Fiz
> mil destes. Todos refeitos."

Com `nara`: Nara fala da mochila que nunca largou. Gloin responde sem olhar: _"Tem coisa que a gente carrega para não ter que
decidir."_
Sem decisão. Marca a segunda cena de convívio: a partir daqui, Gloin pode correr risco.

**Foco 12 — A encomenda** (gargalo central; decisão 5)

> "Fui eu que forjei", diz Gloin. "A armadura do Cavaleiro. Ele chegou aqui numa tarde de chuva e me deu o desenho. 'Uma
> que não deixe sentir nada', ele pediu. Eu achei que era um jeito de falar." Ele aperta o rebite. "Fiz a armadura mais
> perfeita da minha vida. Depois disso, não consegui mais terminar nada."

Aqui está o fragmento do arco de Aldren para as Minas. Gloin entra na guilda se você quiser. A decisão não é se ele vem,
mas como você responde:

| Escolha                              | Agora                                                                 | Laço Gloin | Depois                                                     |
| ------------------------------------ | --------------------------------------------------------------------- | ---------- | ---------------------------------------------------------- |
| "A culpa não foi sua"                | Gloin respira fundo. Uma parte dele acredita                          | sobe       | Ele fica mais leve, e menos honesto consigo                |
| "Você sabia"                         | Ele fica em silêncio. Depois assente. _"Sabia."_                      | sobe, mais | Sobe o Eco de Aldren; ele fica mais pesado, e mais inteiro |
| Pular: **Nara decide** (ou **Bram**) | Nara põe a mão no ombro dele sem dizer nada. Bram leva o pão de volta | sobe pouco | Gloin vem, calado                                          |

Aviso "Gloin vai se lembrar disso" na segunda escolha (retorno garantido na decisão 7).

## Ato 3: Transformação

**Foco 13 — Gloin vem junto** (storylet)

> Gloin deixa o martelo grande na forja e leva um menor, pendurado no cinto. "Para ter o que fazer com as mãos."
> Brasa o aprova pulando na mochila dele.

Ele passa a ser **decisor** quando você pula uma decisão (personalidade prática: tende ao que rende equipamento).
Sem decisão.

**Foco 14 — A pilha dos refeitos** (storylet)

> Uma câmara inteira de armaduras iguais, empilhadas até o teto. Todas perfeitas. Todas rejeitadas.

Com a lamparina acesa, o vislumbre: _"Um livro aberto sobre uma mesa. A pena se move sozinha. A última linha diz 'Refaça'. Embaixo,
numa letra diferente: 'Basta.'"_ Sem a lamparina, o foco é só a câmara.
Sem decisão. Se nenhum contrato de mineiros foi aceito até aqui, Gloin deixa escapar o rumor da Pedra Sem Fim.

**Foco 15 — O Livro de Inspeção** (decisão 6, a maior da região)

> Na mesa há um livro enorme, com uma pena presa à capa. A cada nove horas ela escreve uma linha: o nome da peça, e a
> palavra REFAÇA. A primeira página está numa letra que você já viu na carta de Agda. É a letra de Aldren.

| Escolha                          | Agora                                                                                          | Marca / qualidade | Depois                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------- |
| Ler a primeira página            | _"Faça até ficar perfeita. Não aceite de volta até eu mandar."_ Essa é a ordem que Dorn repete | `ordem-de-aldren` | No chefe, você pode desfazer a ordem em nome de quem a deu                       |
| Queimar o livro                  | A pena se quebra. Em algum lugar, Dorn grita. Gloin: _"Era a única prova do que eu fiz."_      | `livro-queimado`  | No chefe, Dorn esquece a ordem. Nas Ruínas, o arquivista lamenta o que se perdeu |
| Escrever "Basta" na última linha | A pena para por um instante. Depois recomeça, mais devagar                                     | Bastante +2       | No chefe, Dorn hesita antes de repetir a ordem                                   |
| Pular: **Gloin decide**          | Gloin lê a primeira página, arranca a folha com a encomenda e guarda no bolso, sem uma palavra | `ordem-de-aldren` | Como a primeira                                                                  |

Aviso "isso será lembrado" nas três primeiras (retorno garantido: chefe, e as Ruínas para `livro-queimado`).

**Foco 16 e 17 — A Pedra Sem Fim** (Achado, 2 focos, opcional)

Só existe se você aceitou o rumor (de um contrato de mineiros ou de Gloin no foco 14).

> Num canto de uma galeria sem lamparinas, um kobold minúsculo lixa uma pedra do tamanho de um punho. A pedra está lisa
> como um ovo. Ele passa os dedos nela, hesita, e começa de novo. "Três anos", diz, sem levantar os olhos. "Quase."

| Escolha                 | Agora                                                                                    | Marca / qualidade           | Depois                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------- |
| Declarar a pedra pronta | Você pega a pedra e diz: "Está pronta." O kobold chora um pouco, depois ri               | `pedra-pronta`; Bastante +2 | No chefe, o kobold aparece e mostra a pedra a Dorn      |
| Ajudar a lixar          | Passam um foco juntos. A pedra fica mais lisa. Ele agradece e volta ao lixar             | nenhuma                     | Nada depois, mas a cena de convívio vale como lembrança |
| Pular: **Brasa decide** | Brasa derruba a pedra da mesa. Ela rola pela galeria. O kobold sai correndo atrás, rindo | nenhuma                     | Ele não volta. Um dia talvez apareça num contrato       |

**Foco 18 — A greve** (storylet)

> Os mineiros largaram as ferramentas na galeria. "Se Dorn não aceitar a peça de hoje, ninguém trabalha amanhã." Com
> `mineira-livre`, a mineira do suporte está na frente, de braços cruzados, e diz a todos: _"Ela salvou o meu dia, e o
> suporte era bom."_

Com `mineira-livre`: a greve ganha força, e no chefe os mineiros ficam atrás de você. Sem a marca, é só uma cena sobre
cansaço. Sem decisão.

## Ato 4: Resultados

**Foco 19 — Os portões da forja funda**

> Dois portões de ferro, enormes, com um único carimbo: um martelo apontado para baixo. Gloin encosta a mão no metal.
> "É aqui que eu fiz." Brasa não entra. Fica sentado do lado de fora, observando.

Com `fiapo`: Fiapo aparece com mais três goblins, de pás nas mãos. Eles abrem um segundo portão que ninguém conhecia.
Sem decisão.

**Foco 20 — O que sobrou para trás** (storylet)

- Com `badalo-levado` e a segunda chance (decisão 3 falhada): Grolm reaparece, cansado. Agora só dá para pedir com a verdade.
- Com `nara`: Nara conta os passos até o chefe em voz baixa. _"Dezessete. Não vou na frente."_
- Com `bram-poupado`: Bram está calado há três galerias.
- Sem nada especial: uma pausa curta. Gloin dobra o rebite e o guarda.

**Focos 20 a 22 — O Molde Partido** (Achado, 3 focos, opcional)

Só existe se a lamparina está acesa na entrada da forja.

> Atrás de uma bancada, meio enterrado em cinza, um molde de ferro da armadura do Cavaleiro. Dentro dele, gravadas à
> faca: _"Que não deixe sentir nada. — A."_ E mais abaixo, em letra pequena, outra linha: _"E que alguém volte para tirá-la."_

| Escolha                 | Agora                                                                                   | Marca            | Depois                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------- |
| Mostrar a Gloin         | Ele lê as duas linhas. Fica em silêncio por um longo tempo                              | `molde-gloin`    | No Salão Vazio, Gloin sabe abrir o fecho do elmo. Laço e Eco sobem                |
| Guardar o molde         | Você carrega o molde na mochila e não diz nada a ninguém                                | `molde-guardado` | No Salão Vazio, você pode mostrá-lo a Aldren: _"Você pediu que alguém voltasse."_ |
| Pular: **Gloin decide** | Gloin lê as duas linhas e rasga a segunda. Depois, sem olhar para você, a cola de volta | `molde-gloin`    | Como "mostrar a Gloin", mas ele fica mais quieto                                  |

**Foco 22 — O que Dorn guarda** (storylet de aproximação)

> Do alto de uma passarela você vê a forja de Dorn. A fornalha está apagada há anos, com bigorna e correntes paradas. Mesmo
> assim, dentro do cadinho, uma forma lenta e luminosa: a armadura do Cavaleiro, derretendo e se refazendo sem fogo. A mina
> inteira, você entende, é uma única peça que ninguém terminou.

Com a lamparina acesa, o vislumbre para a decisão 7: _"Uma bigorna fria. Uma mão pequena ainda aperta um martelo sobre ela."_
Sem decisão.

**Foco 23 — Dorn, o Capataz de Ferro** (chefe)

O chefe é o mesmo para todos. O combate continua vindo da sua tarefa; as marcas decidem como termina.

> Um anão baixo e largo, de armadura enferrujada, com a marreta apoiada no ombro. Não ataca primeiro. Olha para você,
> olha para a couraça nas mãos de Gloin, e diz, tão baixo que parece pedido: _"Quase."_

| Desfecho         | Quando                                   | O que acontece                                                                                                           |
| ---------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Dorn esquece     | `livro-queimado`                         | Ele olha para as próprias mãos. _"O que eu estava fazendo?"_ A luta é curta. Gloin o leva para sentar ao lado da bigorna |
| Dorn aceita      | `ordem-de-aldren`, ou Bastante 3 ou mais | Gloin ergue a couraça e diz: _"Está bom."_ Dorn repete: _"…quase."_ Depois: _"Está bom."_ A marreta desce até o chão     |
| Dorn é derrotado | Nenhum dos acima                         | A luta vem inteira da sua tarefa. Dorn cai sem ressentimento, ainda repetindo a ordem. O cadinho continua brilhando      |

Variantes de cena, em qualquer desfecho:

- Com `mineira-livre`: os mineiros ficam na porta da forja, de braços cruzados, e não saem enquanto Dorn não parar.
- Com `pedra-pronta`: o kobold atravessa a forja correndo e mostra a pedra a Dorn. Dorn a examina em silêncio, devolve e diz só: _"Pronta."_
- Com `grolm-livre`: a tribo de Grolm aparece com picaretas e derruba uma coluna que prendia Gloin.
- Com `fiapo`: Fiapo mostra o caminho de volta quando a forja começa a tremer.

**Foco 24 — A bigorna** (epílogo; decisão 7)

> Depois da luta, Gloin fica diante da forja funda. A fornalha continua fria, mas o cadinho ainda brilha, com a armadura do
> Cavaleiro se refazendo lá dentro, aos poucos. "Eu posso quebrar o cadinho", ele diz. "Ou posso acender a fornalha de novo,
> e fazer outra coisa."

| Escolha                                  | Agora                                                                                                          | Marca           | Depois                                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------- |
| Quebrar o cadinho de vez                 | Gloin quebra o cadinho com o martelo pequeno. A armadura do Cavaleiro para de se refazer, em algum lugar longe | `forja-apagada` | No Salão Vazio, o Cavaleiro chega sem a armadura que se refaz. Você perde a arma da forja |
| Reacender a fornalha e forjar a sua arma | Gasta 5 minérios. Gloin forja a **Lâmina Pronta** num dia só, e a termina                                      | nenhuma         | No Salão Vazio, o Cavaleiro mantém a armadura que se refaz. Você ganha a arma             |
| Pular: **Gloin decide**                  | Gloin reacende a forja sem uma palavra e começa a bater. _"Prático"_, diz Bram                                 | nenhuma         | Como "forjar a sua arma"                                                                  |

Aviso "isso será lembrado" nas duas primeiras (retorno garantido: Salão Vazio).

Como a resposta do foco 12 volta aqui, que é o retorno prometido pelo aviso de Gloin:

- Se você disse _"Você sabia"_: Gloin escolhe com os olhos abertos. _"Você me disse a verdade. Eu também vou dizer a ela."_
  Fala curta antes de qualquer das duas escolhas.
- Se você disse _"A culpa não foi sua"_: Gloin hesita mais. _"Se não foi culpa minha, por que eu ainda estou aqui?"_
- Se pulou: Gloin escolhe calado.

### Fim da região

- Gloin volta ao Saguão. Sempre. A forja do canto é dele; o primeiro objeto que ele termina de uma vez é uma chaleira.
- Com `ordem-de-aldren` ou `molde-gloin`: Gloin guarda o molde ou a folha ao lado da forja, sem emoldurar.
- Com `badalo-devolvido`: no epílogo, o sino de Orvalho toca inteiro pela primeira vez em três anos.
- Com `livro-queimado`: Dorn sentado ao lado de Gloin, em silêncio, aprendendo a rir de piadas.
- Relíquia: **o Rebite** (de Gloin). Com `forja-apagada`, o rebite fica frio; com a forja acesa, está morno.
- Gancho: no Pântano, alguém prometeu entregar uma carta e nunca entregou.

## Pool de cenas da trilha

Nove focos da região são **espaços de trilha**: 4, 7, 8, 11, 13, 14, 18, 20 e 22. Em cada um, o servidor sorteia uma cena
entre as que você pode ver. A cena do roteiro acima é a padrão; as de baixo são alternativas, de 2 a 3 por espaço, para
duas campanhas nunca terem a mesma trilha. São 21 cenas novas.

Regras do pool:

- **Nenhuma cena cria marca.** Elas só mexem em laço, e nunca em Bastante. Por isso a planilha de estado não muda.
- **Sem decisão**, exceto onde está escrito. Cada fala tem no máximo 2 frases.
- **Cena obrigatória vence o sorteio:** a cena de Grolm no foco 20, o rumor e o vislumbre no foco 14, e a segunda cena de
  convívio de Gloin no foco 11 aparecem em qualquer variante.
- A mesma cena não se repete na região, e o servidor evita sortear duas seguidas com o mesmo personagem de fala.
- "Laço +" é um degrau pequeno, não um degrau inteiro.

### Foco 4: acampamento

**T1 — A lamparina do anão** · Quando: sempre

> Bram acende a lamparina com a barba chamuscada e resmunga: "Anão mineiro conta em lamparinas. Uma, duas, três. Quando
> a gente perdia a conta, saía." Brasa conta junto, miando.
> Bram: "Pare em três. Três é um bom número para parar."

Efeito: nenhum. É uma cena de tom, que planta a ideia de parar.

**T2 — O mapa dos riscos** · Quando: `nara`

> Nara desenha na terra o caminho que fizeram até agora, e para na metade. "Eu sempre desenhei de ida. Nunca de volta."
> Bram apaga o desenho com o pé e começa outro, ao contrário. "Então desenhe daqui para lá."

Efeito: laço de Nara +, laço de Bram +.

**T3 — A conta do pão** · Quando: `verdade-bram` ou `bram-poupado`

> Bram parte o pão em quatro, por hábito, e depois olha para as três partes que sobram na mão. Com `verdade-bram`: "Obrigado
> por ter dito. Eu não saberia contar sozinho." Com `bram-poupado`: "Quanto tempo, de verdade?" Você pode responder, ou
> não. Ele aceita o silêncio.

Efeito: com `verdade-bram`, laço de Bram +. Com `bram-poupado`, nenhum efeito, e a pergunta fica sem resposta até o epílogo.

### Foco 7: a veia partida

**T4 — O eco** · Quando: sempre

> Ao pé da fenda, qualquer palavra volta mais devagar. "Está bom", você diz, só para testar. A fenda devolve: "…está bom…
> está… bom". Na terceira vez, parece uma pergunta.

Efeito: nenhum. A fenda repete a palavra que você mais vai precisar dizer a Dorn.

**T5 — O carrinho de minério** · Quando: sem `nara`

> Um carrinho parado nos trilhos, carregado até a borda de pedaços de minério, cada um deles lascado do mesmo jeito.
> Bram levanta um e mostra: "Quebraram para ver se estava inteiro por dentro. Estava. Quebraram o próximo também."

Efeito: nenhum. Com `nara`, a cena T2 de Bram ocupa o lugar dela.

### Foco 8: os goblins na galeria

Só quando **não** há `badalo-levado`. Com `badalo-levado`, vale a decisão 3, que já está escrita.

**T6 — O goblin do pão** · Quando: sem `fiapo` e sem `grolm-livre`

> O goblin mineiro dobra o pão ao meio e dá a você metade. "Tem um amigo meu que ficou do lado de lá do paredão. Ele
> trabalha lá porque diz que o paredão ainda não fechou."
> Brasa lambe a farinha do dedo dele.

Efeito: nenhum. Ele aparece de novo no foco 19, de longe, se a cena sair.

**T7 — Os cantos da tribo** · Quando: `fiapo` ou `grolm-livre`

> Os goblins que você libertou dividem a galeria com os mineiros, com um risco de giz no chão no meio. Um dos mineiros
> passa por cima do risco para pegar um martelo. Ninguém reclama.
> Fiapo, ou outro goblin, diz: "Ele sempre passa. Hoje a gente deixou."

Efeito: laço de Bram +. É a prova visível de que soltar o goblin valeu a pena.

### Foco 11: o jantar nas galerias (convívio 2 com Gloin)

**T8 — O rebite** · Quando: sempre

> Gloin gira o rebite entre os dedos e o coloca na sua mão. "Fiz mil destes. Todos refeitos. Este eu guardei porque achei
> bom, e não consegui refazer."
> "Por que este?" "Porque eu estava com fome, e a fome decidiu por mim."

Efeito: laço de Gloin +. É o segundo convívio, e libera Gloin para correr risco.

**T9 — A chaleira** · Quando: com a decisão 4 respondida com "Ajudar a refazer" ou "Dizer chega"

> Gloin acha uma chaleira velha na bagagem da guilda e a olha por um tempo. "Eu consertaria. Mas é a chaleira de vocês, e
> ela funciona." Ele a coloca no fogo do jeito que está, amassada.
> Brasa se deita ao lado.

Efeito: laço de Gloin +. Com "Dizer chega", ele acrescenta: "Ontem você me interrompeu. Hoje eu quase agradeço."

### Foco 13: Gloin vem junto

**T10 — Pendurar o martelo** · Quando: sempre

> Gloin pendura o martelo pequeno no cinto e dá um tapa nele, como quem confere uma costura. "Se eu começar a martelar sem
> motivo, me chamem."
> Bram: "Você vai ouvir de mim antes de ouvir de você."

Efeito: laço de Bram +, laço de Gloin +.

**T11 — Gloin e o gato** · Quando: sempre, se T10 não saiu

> Brasa pula no ombro de Gloin e arranca o capuz dele. Ele não reclama. "Meu neto tinha um que fazia isso", diz, quase para
> si. "Não vejo ele desde que comecei a refazer."

Efeito: laço de Gloin +. Planta o neto, que pode voltar numa temporada futura. Não é uma marca, só uma frase.

### Foco 14: a pilha dos refeitos

Em qualquer variante: o **vislumbre** (com a lamparina acesa) e o **rumor da Pedra Sem Fim** (se nenhum contrato de
mineiros foi aceito) continuam valendo.

**T12 — A armadura pequena** · Quando: sempre

> No topo da pilha, uma armadura do tamanho de uma criança, tão polida que reflete o seu rosto. Gloin a pega com cuidado.
> "Foi a primeira que fiz para o aprendiz da guilda. Eu a refiz tantas vezes que ele cresceu, e ela não serviu mais."

Efeito: laço de Gloin +. É uma pista sem spoiler para Lio.

**T13 — A fila de peças** · Quando: `mineira-livre`

> A mineira do suporte está na câmara, olhando a pilha. "Eu cheguei a pensar que era a última dessa fileira." Ela pega um
> suporte da pilha e o põe no cinto. "Este eu fiz primeiro. Estava bom desde o começo."

Efeito: nenhum. Reforça a decisão 1 sem prometer nada.

### Foco 18: a greve

Sem `mineira-livre`, a greve é só cansaço. Estas cenas são as versões sem marca, para ela não ficar vazia.

**T14 — O turno sem chamada** · Quando: sem `mineira-livre`

> Os mineiros largaram as ferramentas e se sentam em fila na galeria. Ninguém grita. Um deles diz, baixo: "Quando Dorn
> chamar nove horas, ninguém vai levantar. Vamos ver o que acontece."
> Brasa senta no meio da fila.

Efeito: nenhum.

**T15 — O mineiro que pergunta** · Quando: sempre

> Um mineiro velho se aproxima de Gloin. "Você faz a armadura mais perfeita da mina. Pode me ensinar a parar?" Gloin pensa e
> responde: "Peça a eles", e aponta para você e Bram. "Eu ainda estou aprendendo."

Efeito: laço de Gloin +.

### Foco 20: o que sobrou para trás

Se a segunda chance de Grolm (decisão 3 falhada) está pendente, essa cena vence o sorteio.

**T16 — O rebite no bolso** · Quando: sempre

> Gloin tira o rebite e o põe no seu bolso, sem dizer. "Eu levo, ou você leva. Quem estiver mais perto da forja, quando
> acabar."
> Bram, sem olhar: "Eu levo."

Efeito: laço de Gloin +, laço de Bram +.

**T17 — A chama sem fogo** · Quando: Bastante 2 ou mais

> A galeria cheira a metal quente, mas não há fogo. Gloin aponta: no cadinho, a forma lenta que se refaz sem fogo
> nenhum. "Ela não precisa de lenha. Precisa de alguém que diga que acabou."
> Brasa, de repente, fica de pé nas patas de trás.

Efeito: nenhum. Prepara o foco 22.

**T18 — O silêncio de Nara** · Quando: `nara`

> Nara conta os passos em voz baixa, e ao fim, para. "Eu não vou na frente." Ela olha para Bram. "Mas eu fico atrás de
> você, que é onde eu devia ter ficado."
> Bram ri, o primeiro riso da região.

Efeito: laço de Nara +, laço de Bram +.

### Foco 22: o que Dorn guarda

O vislumbre da decisão 7 (com a lamparina acesa) aparece em qualquer uma das três.

**T19 — A voz pelo tubo** · Quando: sempre

> Pelo tubo de bronze, baixo, quase para si: "Quase. Quase. Quase." Gloin ouve e fecha os olhos. "É a voz que eu uso quando
> estou sozinho."
> Brasa mia para o tubo, uma vez, como se respondesse.

Efeito: laço de Gloin +.

**T20 — Os trilhos refeitos** · Quando: sem `fiapo`

> Os trilhos da passarela foram trocados cem vezes, e cada troca deixou uma emenda. Bram passa a mão por uma delas.
> "Dá para contar os anos pelas emendas. Seis. Sete." Ele para. "Não, não são anos. São ordens."

Efeito: nenhum.

**T21 — O mapa de Fiapo** · Quando: `fiapo` ou `grolm-livre`

> Fiapo desenha um mapa de giz no chão com as galerias que a tribo conhece. Uma delas termina numa porta lateral da forja,
> escondida. "Dorn nunca fecha essa porta. Ninguém lhe disse que existia."

Efeito: no foco 23, os goblins chegam pela porta lateral e Dorn os recebe sem surpresa. É só cena: o combate continua vindo da tarefa e o desfecho não muda. Com `fiapo` ou `grolm-livre`, ela vence a T20 no sorteio.

## Mapa de Destinos das Minas

O caminho que você fez fica aceso; os outros aparecem como silhuetas com uma pista:

- _"Um caminho em que a mineira não precisava refazer o suporte."_
- _"Um caminho em que o goblin conhecia a galeria."_
- _"Um caminho em que o badalo voltava para casa."_
- _"Um caminho em que Gloin ouvia a verdade."_
- _"Um caminho em que o livro queimava."_
- _"Um caminho em que Dorn parava sozinho."_
- _"Uma forja que nunca se acende de novo."_
- _"Algo que só a luz encontrava, atrás de uma bancada."_ (se o Molde Partido não foi achado)
- _"Um canto sem lamparinas, onde alguém ainda lixava."_ (se a Pedra Sem Fim não foi achada)

## Monstros da região

Os combates comuns usam os monstros já aprovados no plano do PixelLab: **Golem de Prazo** e **Kobold do Retoque**. O kobold
da Pedra Sem Fim é um deles, mas pacífico. O chefe é Dorn, com a marreta e a armadura enferrujada do plano. O cenário do
chefe é a forja parada do plano: bigorna, correntes, fornalha apagada.

## Falas

A cena é contada como conversa, uma fala por vez, com retrato. Personagens novos de fala: **Gloin** (já tem retrato no plano
do PixelLab), **Dorn** (só a voz pelo tubo até o foco 23; no PixelLab ele é um anão baixo e largo, de armadura enferrujada), **a mineira** (sem nome) e **o kobold** (só no Achado). Cada
fala tem no máximo 2 frases, e cada decisão cabe em cerca de 60 palavras.

## Regras do roteiro

- Pular nunca tira nada e não conta como escolha sua. Quem decide é Brasa, Bram, Nara (se presente) ou Gloin (depois do foco 13).
- O Bastante nunca desce, e nenhuma escolha de "refazer" rende mais que a de "terminar". A região é sobre o oposto de
  trabalhar mais.
- Metade das pausas não tem decisão.
- Gloin não é perdido em nenhuma rota. A única variação é o quanto ele fala e o que fica na forja.
- Nenhum aviso "vai se lembrar" sem cena futura que o cumpra (ver planilha de estado).
- O dado é um d20 rolado no servidor; a tela mostra o número. Com a lamparina, mostra também a dificuldade.

## O que muda no código

| Hoje (Floresta v1/v2)                | Para as Minas                                                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uma região, sequência fixa de focos  | `mines.content.ts` com gargalos fixos e uma trilha de _storylets_ sorteados por pré-requisito (motor novo)                                        |
| Ervas como único recurso             | **Minério** com limite de 8, ao lado das ervas                                                                                                    |
| Marcas da Floresta                   | Novas: `mineira-livre`, `badalo-devolvido`, `ordem-de-aldren`, `livro-queimado`, `pedra-pronta`, `molde-gloin`, `molde-guardado`, `forja-apagada` |
| Sem qualidade de comportamento       | `Bastante` (0 a 4, nunca desce) e `Vigília` já listada                                                                                            |
| `bonds: { bram, nara }`              | Acrescenta `gloin`                                                                                                                                |
| `skip.decider` com `brasa` ou `bram` | Acrescenta `nara` e `gloin`                                                                                                                       |
| Uma decisão condicionada ao chefe    | Também uma decisão condicionada a uma marca (`badalo-levado`)                                                                                     |
| `bossOutcome` da Floresta            | `bossOutcome` de Dorn: esquece, aceita ou derrotado                                                                                               |
| Região abre só pelo nível            | Abre pelo nível 5 **ou** ao terminar a Floresta                                                                                                   |
| Equipamento sem item de região       | **Lâmina Pronta** (efeito a calibrar com o resto do equipamento)                                                                                  |

## Em aberto

- Calibrar minério, dados e custos por simulação, como foi feito com as ervas.
- Definir o efeito da Lâmina Pronta.
- Conferir no plano do PixelLab o que as Minas pedem de arte nova: a mineira, o Livro de Inspeção, o ícone de minério, a bigorna do mapa, o molde de ferro e a pedra lisa. Gloin, Dorn, o kobold e a forja parada já existem.
- Revisar o tom do foco 12 com você: é a cena em que a região fala sobre culpa, e vale ouvir se pesa demais.

## Implementação (19/12/2026)

Está em `Backend/src/adventure/content/mines.content.ts`. O que ficou diferente deste rascunho:

- **Focos:** são 22 seguidos, mais os Achados (2 e 3). A numeração acima pula 16, 17 e 21, que são dos Achados; o foco 22
  do jogo é a chaleira do fim da região, e Dorn é o 20.
- **Falas:** encurtadas para caber em 2 frases cada.
- **Rumor da Pedra Sem Fim:** virou uma decisão no foco 14 (seguir ou não), porque os contratos de mineiros não existem.
- **Caminho do goblin que falha:** não há "saque menor"; nada se perde.
- **Abertura:** só ao terminar a Floresta (o "ou nível 5" não entrou).
- **Ainda não feito:** o efeito da Lâmina Pronta, o Mapa de Destinos das Minas, o Eco de Aldren e a regra de não repetir
  o mesmo personagem em duas cenas sorteadas seguidas.
- **Números:** minério, dados e custos são os deste rascunho, sem simulação.
