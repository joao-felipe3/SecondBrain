# Aventura, região 5: o Salão Vazio (rascunho v1)

Escrito em 19/12/2026, depois das Ruínas. É a última região do [arco da campanha](FASE-10-AVENTURA-CAMPANHA.md) e fecha as marcas
da [Floresta](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md), das [Minas](FASE-10-AVENTURA-ROTEIRO-MINAS.md), do
[Pântano](FASE-10-AVENTURA-ROTEIRO-PANTANO.md) e das [Ruínas](FASE-10-AVENTURA-ROTEIRO-RUINAS.md). É um rascunho para você
aprovar: nada daqui está no código, e os limites do Eco precisam ser calibrados por simulação.

## Em uma frase

Um salão que é o Saguão visto num espelho: as mesmas mesas, a lareira apagada, cadeiras vazias. A região fala do **que ficou
pela metade**, e quase toda decisão aqui é uma marca antiga cobrando o que prometeu.

## Estrutura

| Item              | Valor                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Nível de abertura | 35, ou ao terminar as Ruínas                                                                                                    |
| Focos             | 20, mais 2 do Achado (opcional)                                                                                                 |
| Gargalos escritos | Foco 1 (abertura), foco 10 (Aldren conta) e foco 18 (o Cavaleiro Vazio)                                                         |
| Trilha            | 7 dos 20 focos são espaços sorteados por pré-requisito (_storylets_), com 12 cenas alternativas; os outros 13 são fixos         |
| Decisões          | 6 (a 2 só existe sem `nara` e sem `nara-resgatada`; a 6 só existe no final Rachado), mais 1 no Achado                           |
| Quem volta        | **Aldren**, se a história permitir, e **Lio**, que não morreu                                                                   |
| Quem acompanha    | Todos: Brasa, Bram, Gloin, Korga, Pip, o arquivista, Ivo e, se `nara` ou `nara-resgatada`, Nara                                 |
| Chefe             | Aldren, o Cavaleiro Vazio                                                                                                       |
| Regra de ouro     | Os três finais são bons. Nenhum depende de mais horas de trabalho, e nenhum acaba com você sozinho. Muda quem volta para a mesa |

## O que é novo em relação às Ruínas

| Novidade               | Para que serve                                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sem recurso novo**   | O Salão não tem moeda própria. O saque é erva, como na Floresta. A região é sobre o que você trouxe, não sobre o que coleta aqui                    |
| **A mesa das provas**  | No foco 14, as provas que você carrega aparecem sobre a mesa do espelho, uma por marca. É a primeira vez que a campanha mostra tudo junto           |
| **Quem fala primeiro** | Decisão 5. O companheiro que fala primeiro a Aldren muda a primeira fala dele e a cena do final, e é quem pode ter o laço Leal que o Desarmado pede |
| **O espelho**          | Decisão 4. O Mapa de Destinos inteiro vira cena: você pode olhar um caminho que não tomou                                                           |
| **Sem Eco na tela**    | O Eco de Aldren continua oculto. Quem lê a tabela abaixo sabe a conta; o jogo mostra só o que as pessoas dizem                                      |

### Como o Eco de Aldren é contado

O Eco sobe com tudo o que mostra que dá para voltar ao que ficou por fazer. A conta é uma soma de pontos, sem decimais,
e nenhum ponto é tirado. Os pontos abaixo já estão escritos nos roteiros das regiões.

| Onde          | O que dá 1 ponto                                                                                                                                  | Máximo |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -----: |
| Floresta      | `verdade-bram`                                                                                                                                    |      1 |
| Minas         | Dizer a Gloin "Você sabia"; `molde-gloin`                                                                                                         |      2 |
| Pântano       | Dizer a Korga "Você ouviu e não parou"; Nara de lenço cinza reconhecendo o Cavaleiro (com `nara`)                                                 |      2 |
| Ruínas        | Dizer "Aldren" no pórtico; `pagina`; escrever "Lio" na parede; `cancao-verdade`; `partitura-achada`                                               |      5 |
| Trazer Nara   | `nara-resgatada`, ou `nara` desde a Floresta                                                                                                      |      1 |
| Salão Vazio   | Mostrar `molde-guardado`, `fita-de-lio` ou `rosto-de-lio` (1 cada); a resposta da decisão 3 (`resposta-lio` ou `resposta-aldren`); `manto-de-lio` |      5 |
| Comportamento | A cena "O Retorno", até 2 vezes na campanha                                                                                                       |      2 |
| **Total**     |                                                                                                                                                   | **18** |

| Eco        | Final                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| 0 a 5      | O Cavaleiro Inteiro                                                                                          |
| 6 a 11     | O Cavaleiro Rachado                                                                                          |
| 12 ou mais | Aldren Desarmado, **se** houver laço Leal (degrau 3) com Nara ou Gloin. Sem laço Leal, é o Cavaleiro Rachado |

Quem foi pelo caminho mais curto sem procurar nada fica no Inteiro. Quem fez metade do que as regiões ofereciam fica no
Rachado. O Desarmado pede a campanha quase toda, mas nunca mais horas: pede escolhas e retorno.

## Ato 1: Chamado

**Foco 1 — A estrada de pedra** (gargalo de abertura)

> Uma estrada de pedra cinza atravessa a névoa, reta como uma régua. De cada lado, os estandartes rasgados da guilda
> balançam sem vento. Brasa anda na frente, de rabo baixo, o primeiro passo que ele dá devagar.
> "Foi aqui que ele passou", diz Bram. "Eu também teria passado por aqui."

- Com todos: a guilda inteira anda em fila. Ninguém fala, mas todos andam no mesmo passo.
- Sem `nara` e sem `nara-resgatada`: Bram deixa um espaço na fila, do lado dele, sem comentar.
- Com `nara-resgatada`: Nara anda do lado de Bram e não diz nada. Ele tampouco.
- Com `fitas-soltas`: Pip abre o caderno, e a página de hoje começa em branco, de propósito.

**Foco 2 — Os que voltaram** (fixo)

Quem você ajudou no caminho aparece na estrada, de longe, cada um à sua maneira. Só aparecem as marcas que você tem:

| Se você tem        | Quem aparece                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `grolm-livre`      | Grolm e a tribo, de clavas, em fila ao lado da estrada. Eles vêm lutar com você no foco 18       |
| `fiapo`            | Fiapo, de pano vermelho no pescoço, na ponta da fila de goblins                                  |
| `tome`             | Tomé, de bastão, com a irmã. Ele traz o sino de Orvalho numa carroça, e o toca uma vez, de longe |
| `badalo-devolvido` | O sino de Orvalho toca inteiro, de muito longe. A estrada, por um instante, fica menos cinza     |
| `mineira-livre`    | A mineira do suporte, com um suporte de lamparina nos ombros, para quem precisar de luz          |
| `fita-sapo`        | Bartô, o sapo, de lança, na beira da água, com o bilhete na mão. Ele acena, sem sorrir           |

É uma cena sem decisão e sem combate. É o ponto em que a campanha mostra que as suas escolhas tiveram gente do outro lado.

**Foco 3 — Acampamento** (espaço S1: padrão e alternativas V1 e V2)

> A fogueira é pequena, para a névoa não ter o que olhar. Brasa dorme encostado em Bram. Ninguém pergunta o que vai
> acontecer amanhã.

Sem decisão.

**Foco 4 — O estandarte** (decisão 1)

> Um dos estandartes caiu na estrada. O pano está rasgado ao meio, e a haste, partida. O símbolo da guilda ainda se lê,
> pela metade.

| Escolha                       | Agora                                                                                       | Marca               | Depois                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------- |
| Levá-lo, rasgado              | Você enrola o pano e o carrega nas costas, sem remendar                                     | `estandarte-levado` | No final, você o ergue diante de Aldren, rasgado do jeito que ele o deixou  |
| Remendá-lo com Gloin (1 foco) | Gloin costura em silêncio, com linha de forja. O símbolo fica inteiro. O laço de Gloin sobe | `estandarte-levado` | No final, o estandarte aparece inteiro, e Aldren olha demais para a costura |
| Deixá-lo onde caiu            | Você o apoia numa pedra e segue                                                             | nenhuma             | Nada depois                                                                 |
| Pular: **Gloin decide**       | Gloin pega a haste, a mede com os dedos e a encaixa. _"Prático"_, diz Bram                  | `estandarte-levado` | Como "remendar", sem gastar o foco                                          |

Aviso "o estandarte vai ser lembrado" nas duas primeiras (retorno garantido: foco 18 e o final).

**Foco 5 — Pausa** (espaço S2: padrão e alternativas V3 e V4)

> Pip conta os estandartes que sobram. "Vinte e três", ele diz. "Faltam sete." Ninguém pergunta o que são os sete.

Sem decisão.

**Foco 6 — Os Ecos da Névoa** (fixo)

> No meio da estrada, figuras cinza-azuladas, parecidas com monstros que você já enfrentou. Um slime, um goblin, uma
> armadura, um livro. Eles não atacam. Repetem, devagar, o último gesto que fizeram.

Os Ecos são os monstros que você já venceu, recoloridos em cinza e sem saque. Pip os anota. O combate deste foco vem da
sua tarefa e é curto.

- Com `armadura-lembrada`: o Eco da Armadura Oca se ajoelha ao ver a guilda, e fica assim até a gente passar.
- Com `grolm-livre`: o Eco de Grolm está de pé ao lado de Grolm, de verdade, e os dois se olham.
- Com `fitas-soltas`: Pip fala baixo com um Eco de sapo, e ele dissolve em névoa branca, devagar.

## Ato 2: Crise

**Foco 7 — A cadeira do espelho** (decisão 2, só sem `nara` e sem `nara-resgatada`; senão, cena sem decisão)

Com `nara` ou `nara-resgatada`:

> Nara olha as estantes cinza e para num ponto fixo. "Eu o vi aqui", ela diz. "Ele estava perguntando se alguém ainda
> procurava por nós. Eu disse que sim, mas ele não ouviu."

Cena sem decisão. Laço de Nara +.

Sem as duas marcas:

> Na beira da estrada, sentada numa cadeira de pedra, uma batedora de lenço cinza olha para a frente. Ao lado dela, a cadeira
> de Aldren, vazia, está virada para a névoa. O lenço de Nara está no encosto, dobrado.

Nara não olha para você. _"Eu ainda estou esperando"_, ela diz. Pip abre o caderno. A fita dela não está mais aqui.

| Escolha                                            | Agora                                                                                                   | Marca            | Depois                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------- |
| Bram fala com ela (com `carta-entregue`: sem dado) | Bram se ajoelha ao lado dela e diz o que a carta dele dizia. Ela levanta. Sem a carta: dado, 12 ou mais | `nara-resgatada` | Nara vem com a guilda. Sobe o Eco. Se o dado falhar, a cena segue como "esperar com ela" |
| Esperar com ela, sem dizer nada                    | Vocês dois ficam em silêncio por um foco. Ela se levanta sozinha                                        | `nara-resgatada` | Nara vem, mas o laço sobe mais devagar                                                   |
| Deixá-la, com respeito                             | Você apoia a mão no ombro dela e segue. Ela não se mexe                                                 | `nara-fica`      | Nara não vem agora. No final, ela volta por outro caminho (ver o epílogo)                |
| Pular: **Bram decide**                             | Bram vai até ela e não diz nada. Ele só se senta ao lado, e espera                                      | `nara-resgatada` | Como "esperar com ela"                                                                   |

Aviso "Nara vai se lembrar disso" nas duas primeiras (retorno garantido: foco 14 e epílogo).

Nenhuma escolha aqui tira Nara para sempre. Com `nara-fica`, ela volta de qualquer jeito (ver o epílogo), mais devagar.

**Foco 8 — Pausa** (espaço S3: padrão e alternativas V5 e V6)

> A estrada passa por uma ponte de pedra sobre nada. Do outro lado, uma porta sem parede. Brasa a atravessa e volta,
> satisfeito, sem entender por que ninguém quer fazer o mesmo.

Sem decisão.

**Foco 9 — Pausa** (espaço S4: padrão e alternativas V7 e V8)

> Gloin desmonta e remonta o fecho do escudo, sem pressa. Korga o observa. "Quando eu era criança, nunca conseguia terminar
> um brinquedo", diz. Gloin: "Eu também não."

Sem decisão.

**Foco 10 — Aldren conta** (gargalo central; decisão 3)

> No fim da estrada, uma porta alta, de duas folhas, aberta. Dentro, uma figura de armadura nobre e gasta, de costas, de
> frente para uma lareira apagada. Névoa sai das frestas da armadura, em fios finos. A voz vem de dentro do elmo, sem pressa:
> "Eu sabia que alguém ia voltar."
> Ele não se vira. "Lio não morreu. Eu o deixei na Fenda, esperando, e a névoa o segurou lá. É ela que o mantém. É ela que me
> mantém também." A voz fica mais baixa. "Se eu a tirar, ele volta. E eu sinto tudo, de uma vez."

Aqui está o fragmento do arco de Aldren para o Salão: a última revelação. Tirar a névoa liberta o reino e também Lio, mas
tira de Aldren a única coisa que o impede de sentir tudo.

| Escolha                | Agora                                                                                           | Marca             | Depois                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------- |
| "Eu vim buscar Lio"    | Aldren fica quieto. _"E eu?"_, ele diz, quase sem voz                                           | `resposta-lio`    | Eco +1. No final, a primeira fala de Aldren é uma pergunta sobre ele |
| "Eu vim buscar você"   | Ele se vira meio passo. _"Eu não pedi."_ _"Eu sei."_                                            | `resposta-aldren` | Eco +1. No final, a primeira fala de Aldren é sobre Lio              |
| "A guilda decide"      | Bram dá um passo à frente. _"A gente decide junto."_ Ninguém fala mais                          | nenhuma           | Sem Eco extra. Mais tempo de conversa no foco 16                     |
| Pular: **Bram decide** | Bram se coloca ao lado de Aldren, de frente para a lareira, e diz: _"Você continua um de nós."_ | nenhuma           | Como "a guilda decide", e o laço de Bram sobe                        |

Aviso "Aldren vai se lembrar disso" nas duas primeiras (retorno garantido: epílogo e temporada 2).

**Foco 11 — Pausa** (espaço S5: padrão e alternativas V9 e V10)

> A guilda se afasta da porta para decidir o que fazer. Ninguém se afasta demais. Korga fica de costas para a lareira, e
> encara a porta.

Sem decisão.

**Foco 12 — O espelho** (decisão 4: um caminho que você não tomou)

> No fundo do salão, uma parede de espelho escuro. Quando você se aproxima, ela não mostra o seu rosto: mostra a estrada que
> você fez, de ponta a ponta, acesa. E, ao lado, em silhueta, os caminhos que você não tomou.
> "Só um", diz a voz de Aldren, de longe. "O espelho só mostra um."

| Escolha                               | Agora                                                                                                      | Efeito | Depois                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------- |
| Olhar o caminho que ficou na Floresta | Por um momento, você vê a ponte de Bram, mas com outra decisão. Bram solta ou segura, e o fim é outro      | nenhum | Cena curta, só para você. Sem custo e sem mudança |
| Olhar o caminho que ficou nas Minas   | Dorn, sem a pena, repetindo "quase", e Gloin sem o martelo. Dois finais para a mesma forja                 | nenhum | Como acima                                        |
| Olhar o caminho que ficou no Pântano  | Morga com a fita de Pip na mão, e Pip, no tornozelo, de fita ainda amarrada                                | nenhum | Como acima                                        |
| Olhar o caminho que ficou nas Ruínas  | O arquivista guardando a versão heroica, e o Escriba, sem rosto, apagando mais um nome                     | nenhum | Como acima                                        |
| Não olhar                             | Brasa se senta na frente do espelho, de costas, e o cobre com o próprio corpo                              | nenhum | Nada                                              |
| Pular: **Pip decide**                 | Pip escolhe o caminho que você levou mais tempo para decidir e o descreve, baixo, sem olhar para o espelho | nenhum | Como "olhar", com a narração dele                 |

Cada vinheta mostra o caminho em silhueta da região, **só se você tomou outro**. Se você já tomou aquele caminho, a vinheta
mostra a decisão seguinte. Não há Eco aqui: ver não é fazer. É o fluxograma de Detroit: o jogo mostra o quanto você poderia
ter feito, e não cobra por isso.

**Foco 13 — Pausa** (espaço S6: padrão e alternativas V11)

> A lamparina de Bram está quase no fim. Ele a olha, em silêncio, e a deixa acesa, por teimosia.

Sem decisão.

**Foco 14 — A mesa das provas** (fixo)

> No salão, a mesa é igual à do Saguão: o mesmo tampo, os mesmos nós na madeira. Só que aqui as cadeiras estão viradas para
> a porta, e a lareira está apagada. Quando você pousa a mochila, as provas que carregou se arrumam sozinhas sobre a mesa.

Aparecem só as que você tem, uma por marca:

| Se você tem         | O que aparece sobre a mesa                                  |
| ------------------- | ----------------------------------------------------------- |
| `fita-de-lio`       | A fita azul, com a letra "Volto para buscar você"           |
| `rosto-de-lio`      | O desenho do rosto de pedra de Lio, tirado pelo arquivista  |
| `molde-guardado`    | O molde de ferro, com as duas linhas da encomenda           |
| `molde-gloin`       | O molde, na mão de Gloin, que o segura sem olhar            |
| `pagina`            | A crônica verdadeira, colada, com a página da Fenda no meio |
| `carta-entregue`    | A carta de Nara a Bram, dobrada no peito dele               |
| `partitura-achada`  | A última canção do Coro, nas mãos de Ivo                    |
| `estandarte-levado` | O estandarte, esticado sobre a mesa como mapa               |
| `promessa`          | A fita escura de Korga, apertada no pulso                   |
| `nara-resgatada`    | O lenço de Nara, dobrado ao lado do mapa                    |
| `nara-fica`         | Uma cadeira vazia, e o lenço pendurado no encosto           |

Sem as provas, a mesa fica quase vazia, e o foco mostra só as cadeiras. Cada prova de `molde-guardado`, `fita-de-lio` e
`rosto-de-lio` que está sobre a mesa conta o ponto de Eco da tabela. Ele nunca aparece como número.

Sem decisão: é a cena em que a campanha faz uma pausa para mostrar o que você trouxe.

**Foco 15 — Pausa** (espaço S7: padrão e alternativas V12)

> Cada um escolhe uma cadeira. Ninguém escolhe a de Aldren. Ninguém escolhe a de Lio. Brasa pula na do meio, e todo mundo
> finge que foi de propósito.

Sem decisão.

**Foco 16 — Quem fala primeiro** (decisão 5)

> Aldren virou, finalmente, de frente para a mesa. O elmo continua fechado. "Eu escuto um de vocês", ele diz. "Um por vez.
> Quem fala?"

A escolha é de quem, entre os que estão presentes e têm laço Próximo ou mais, fala primeiro. Os outros ajudam, cada um com
um gesto, quando a hora chega:

| Quem fala               | Primeira fala                                                           | Gesto dos outros no foco 18                                                                                     |
| ----------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Bram                    | _"Eu segurei meia ponte por três anos. Você pode largar a sua."_        | Com `verdade-bram`: ele segura a porta, sem peso na voz. Com `bram-poupado`: ele não consegue olhar para Aldren |
| Nara (se presente)      | _"Você me perguntou se alguém ainda procurava por nós. Eu estou aqui."_ | Ela estende o lenço a Aldren, sem dizer nada                                                                    |
| Gloin                   | _"Fui eu que forjei isso. Eu sabia o que você pediu."_                  | Com `molde-gloin`: ele abre o fecho do elmo, devagar. Sem a marca, ele só encosta a mão                         |
| Korga                   | _"Ninguém fica para trás. Eu quebrei. Eu volto."_                       | Com `promessa`: ele cobra de Aldren a mesma frase, e a fita escura brilha                                       |
| Pip                     | _"Eu anotei tudo. Posso ler uma coisa?"_                                | Com `fita-de-lio` ou `pagina`: ele lê a letra de Aldren, em voz alta, e a lareira acende uma brasa              |
| O arquivista            | _"A página está de volta. Eu a arranquei, e a devolvo."_                | Com `pagina`: o salão inteiro ressoa. Sem ela, ele só abaixa a cabeça                                           |
| Ivo                     | _"Eu sei como a canção termina. Posso cantá-la?"_                       | Com `cancao-verdade` ou `cancao-esperanca`, Ivo canta. Com `partitura-achada`, a canção é inteira               |
| Pular: **Korga decide** | Korga dá um passo à frente antes de você falar. _"Eu volto."_           | Como "Korga"                                                                                                    |

O companheiro que fala primeiro **não muda o Eco**. Ele muda a cena e é quem Aldren olha. O laço Leal que o Desarmado pede é
checado em Nara e em Gloin, falem eles primeiro ou não.

**Foco 17 — A porta do espelho** (fixo)

> Atrás da lareira, uma porta de madeira velha, quase do tamanho de uma pessoa. Aldren a olha sem se mexer. "Ela dá para a
> Fenda", ele diz. "É por ali que se sai da névoa."

Sem a lamparina, é só a porta. Com a lamparina acesa, a cena abre o Achado **A Cadeira de Lio**.

Sem decisão no foco.

## Ato 4: Resultados

**Foco 18 — Aldren, o Cavaleiro Vazio** (chefe)

O chefe é o mesmo para todos. O combate continua vindo da sua tarefa; o Eco, o laço e as marcas decidem como termina. A
arena é o Espelho do Saguão.

| Desfecho            | Quando                                                        | O que acontece                                                                         |
| ------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| O Cavaleiro Inteiro | Eco 0 a 5                                                     | Luta inteira, sem pausa. A armadura aguenta até o fim. Quando cai, a névoa cai com ela |
| O Cavaleiro Rachado | Eco 6 a 11, ou Eco 12 ou mais sem laço Leal com Nara ou Gloin | A luta tem a primeira rachadura no meio. Ele para, a mão no peito, e dá para conversar |
| Aldren Desarmado    | Eco 12 ou mais, e laço Leal com Nara ou Gloin                 | A luta tem um golpe só. Depois, Aldren abaixa a espada, e é ele quem tira o elmo       |

Variantes de cena, em qualquer desfecho:

- Com `forja-apagada`: ele chega sem a armadura que se refaz. Cada golpe deixa uma marca que fica, e ele repara, em silêncio.
- Sem `forja-apagada`, com a Lâmina Pronta: o último golpe da luta é de Gloin, com a Lâmina. Ele a olha, e diz só _"Está bom."_
- Com `grolm-livre`: Grolm e a tribo entram pelo lado, de clavas. Aldren os reconhece, e hesita.
- Com `armadura-lembrada`: a Armadura Oca ajoelha ao lado do espelho e fica ali até o fim.
- Com `estandarte-levado`: você ergue o estandarte antes do primeiro golpe. Aldren o olha, e abaixa a espada meio dedo.
- Com `promessa`: Korga grita a frase da guilda no meio da luta, e a armadura de Aldren estremece.
- Com `badalo-devolvido`: o sino de Orvalho toca de longe, inteiro, e a névoa fica mais fina por um turno.

**Foco 19 — O elmo** (decisão 6, só no desfecho Rachado; nos outros, cena sem decisão)

**No Rachado**

> Aldren cai de joelhos, as rachaduras brilhando de azul-frio. A espada fica no chão. "Eu poderia continuar", ele diz. "Mas
> não sei mais por quê."

| Escolha                | Agora                                                                               | Marca           | Depois                                                             |
| ---------------------- | ----------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------ |
| Estender a mão         | Você estende a mão aberta. Ele a olha por muito tempo, e não a pega. Mas se levanta | `mao-estendida` | Ele vai embora sozinho, sem névoa. Lio sai pela porta e vai a você |
| Terminar a luta        | Você dá o último golpe. A névoa cai com ele. Lio é encontrado                       | nenhuma         | Final do Cavaleiro Inteiro, com o peso de ter escolhido isso       |
| Pular: **Bram decide** | Bram se ajoelha à frente de Aldren e estende a mão aberta por você                  | `mao-estendida` | Como "estender a mão"                                              |

**No Inteiro**

A armadura aguenta até o fim. Sem decisão. A voz de dentro do elmo, no último golpe: _"Obrigado por voltar."_ A névoa cai
com ele. Lio é encontrado.

**No Desarmado**

Aldren coloca a espada no chão, com cuidado, e leva as mãos ao elmo. O fecho cede, devagar. Ele o tira com as duas mãos.
Sob o elmo, um rosto cansado, de olhos molhados. _"Eu não queria sentir"_, ele diz. _"Eu senti. Está tudo bem."_
Sem decisão.

**Foco 20 — A mesa completa** (epílogo, três finais)

### Final A: O Cavaleiro Inteiro

Quando: Eco 0 a 5, ou "Terminar a luta" no Rachado.

> A névoa cai, como um pano de fumaça deixando uma sala. No fim da estrada, uma figura magra, de manto azul desbotado e
> giz na mão, riscando uma marca numa pedra. "Vocês demoraram", diz Lio. "Eu marquei a trilha. Está toda marcada."

- Volta ao Saguão: **todos os companheiros que você tem**, mais **Lio**. A cadeira de Aldren fica vazia.
- A armadura, sem ninguém dentro, é posta no Saguão como aviso. Os estandartes do corredor ficam, rasgados, onde caíram.
- Com `resposta-lio`: Lio fala de Aldren com uma tristeza que parece alívio. Com `resposta-aldren`: Lio pergunta por ele e
  espera a resposta com cuidado.
- Relíquia: **a Armadura Vazia**.
- Gancho: a temporada 2 começa com um Saguão onde há uma cadeira que ninguém ocupa.

### Final B: O Cavaleiro Rachado

Quando: Eco 6 a 11, ou Eco 12 ou mais sem laço Leal com Nara ou Gloin, com "Estender a mão".

> Aldren se levanta, devagar, a mão no peito. Sem névoa, sem armadura que se refaz, ele parece menor. Lio, na porta, o olha
> sem dizer nada. "Eu volto um dia", diz Aldren. "Quando souber como." Ele sai sozinho, pela porta atrás da lareira.

- Volta ao Saguão: **todos os companheiros que você tem**, mais **Lio**, que se senta na cadeira de Aldren no dia seguinte,
  sem saber por quê.
- Com `mao-estendida`: Aldren deixa a espada sobre a mesa, com o cabo virado para a cadeira dele.
- Com `estandarte-levado`: ele leva um pedaço do estandarte consigo.
- Relíquia: **o Giz de Lio**.
- Gancho: a temporada 2 tem um mapa com uma porta que ninguém abre, e uma carta de Aldren a cada tantas semanas.

### Final C: Aldren Desarmado

Quando: Eco 12 ou mais, laço Leal com Nara ou Gloin.

> Aldren coloca o elmo sobre a mesa, entre as cadeiras. Ao lado dele, na porta atrás da lareira, Lio, com giz na mão,
> espera. "Foi mais fácil do que eu pensava", diz Lio. "Ele voltou na hora."

- Volta ao Saguão: **todos os companheiros que você tem**, **Lio** e **Aldren**. A última cadeira da mesa é dele.
- Com `nara-fica`: Aldren traz Nara pela mão, e pede desculpa a ela, em voz baixa, na frente de todos.
- Com `manto-de-lio`: Aldren coloca o manto de aprendiz sobre os ombros de Lio, sem dizer nada.
- Com `cancao-verdade` ou `cancao-esperanca`: Ivo canta a canção inteira, uma vez, e nunca mais.
- Com `fitas-soltas`: Pip fecha o caderno de vez, pela primeira vez, e o deixa na mesa.
- Relíquia: **a Mesa Completa**.
- Gancho: a temporada 2 começa com uma mesa cheia, e um mapa que ninguém desenhou.

### Em todos os finais

- **Nara.** Com `nara` ou `nara-resgatada`, ela volta com a guilda. Com `nara-fica`, a cadeira dela fica vazia no Final A e no
  B, e Nara chega semanas depois, pelo mural, num contrato especial de 4 a 6 focos (o caminho de volta). No Final C, Aldren a
  traz.
- **Gloin, Korga e Pip, o arquivista, Ivo e Bram** voltam sempre. O que muda é quanto falam e o que fica escrito no Saguão.
- **A crônica.** Pip e o arquivista escrevem a última página da campanha com as marcas que você fez, e ela vira a abertura do
  mural.
- **Todos os finais terminam a campanha.** A temporada 2 só é escrita depois de você jogar a 1 inteira.

## Achado: A Cadeira de Lio

(2 focos, opcional; só com a lamparina acesa antes do chefe, no foco 17)

> Na mesa do espelho, uma cadeira a mais. Pequena, de madeira clara, com um manto de aprendiz dobrado sobre o assento,
> azul-desbotado, as costuras gastas de tanto uso. Alguém o dobrou com cuidado, mas nunca o vestiu.

| Escolha                   | Agora                                                                                    | Marca          | Depois                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| Levar o manto             | Você o pega, dobra de novo e o carrega, sem dizer nada                                   | `manto-de-lio` | Eco +1. No final, o manto é devolvido a Lio. No Final C, Aldren o coloca sobre os ombros dele |
| Deixar o manto na cadeira | Você o ajeita e segue                                                                    | nenhuma        | O manto fica na cadeira. No Final A, Lio o encontra lá                                        |
| Pular: **Gloin decide**   | Gloin dobra o manto sobre o braço e o leva, sem pedir licença. _"Alguém tem que levar."_ | `manto-de-lio` | Como "levar o manto"                                                                          |

## Pool de cenas da trilha

Sete focos do Salão Vazio são **espaços de trilha**: 3, 5, 8, 9, 11, 13 e 15. A cena do roteiro é a padrão; as 12 de baixo são
alternativas, para duas campanhas nunca terem a mesma trilha.

Regras do pool:

- **Nenhuma cena cria marca.** Elas só mexem em laço. A planilha de estado não muda por causa delas.
- **Sem decisão.** Cada fala tem no máximo 2 frases.
- **Sem Eco.** O Eco só sobe pelas fontes da tabela acima.
- A mesma cena não se repete na região.

### Foco 3: acampamento

**V1 — O fogo pequeno** · Quando: sempre

> A fogueira é do tamanho de uma mão. Gloin a olha com certo orgulho. "Menor que isso, só vela", diz. Brasa dá a volta nela
> uma vez, para conferir.

Efeito: laço de Gloin +.

**V2 — A fila dos nomes** · Quando: `nara-resgatada` ou `nara`

> Nara conta em voz baixa os nomes da guilda, de cor, e para no sétimo. Bram a olha, e termina por ela. Ela agradece
> sem falar.

Efeito: laço de Nara +, laço de Bram +.

### Foco 5: pausa

**V3 — O sétimo estandarte** · Quando: sempre

> Pip aponta um estandarte menor, cinza, no fim da fila. "Este era o de Lio. Ele que costurou." Ninguém diz nada. Korga o
> toca com a ponta do dedo.

Efeito: laço de Pip +, laço de Korga +.

**V4 — A pergunta do arquivista** · Quando: `pagina`

> O arquivista se aproxima de Pip. "Posso ver como você anotou a Fenda?" Pip lhe passa o caderno. Ele o lê em silêncio, e
> devolve com um aceno.

Efeito: laço do arquivista +, laço de Pip +.

### Foco 8: pausa

**V5 — A porta sem parede** · Quando: sempre

> Ivo atravessa a porta sem parede, para do outro lado, e canta uma nota. A nota volta, igual. Ele sorri. "Sabe o que
> é isso? É o fim da canção."

Efeito: laço de Ivo +.

**V6 — O que o Coro lembrava** · Quando: `cancao-verdade` ou `cancao-esperanca`

> Ivo cantarola o começo da canção. Korga acompanha, desafinado, e os dois chegam ao mesmo verso sem combinar. Eles se
> olham, e não dizem nada.

Efeito: laço de Ivo +, laço de Korga +.

### Foco 9: pausa

**V7 — O escudo e o fecho** · Quando: sempre

> Gloin entrega o fecho remontado a Bram. "Pode usar. Não vai prender de novo." Bram o testa, e não prende.

Efeito: laço de Gloin +, laço de Bram +.

**V8 — Os dois brinquedos** · Quando: sempre

> Korga tira do bolso um bichinho de madeira com uma pata faltando. "Era meu", diz. Gloin o pega, mede a perna com o dedo,
> e devolve sem tocar. "Gosto dele assim."

Efeito: laço de Korga +, laço de Gloin +.

### Foco 11: pausa

**V9 — A lareira apagada** · Quando: sempre

> A lareira não tem cinza. Parece nunca ter tido fogo. Pip se agacha, olha para dentro, e tira um graveto novo da bolsa.
> "Posso?", pergunta, para ninguém.

Efeito: laço de Pip +.

**V10 — O lenço no encosto** · Quando: `nara-fica`

> Bram aperta o lenço de Nara contra o peito, sem perceber. Ele o dobra, o desdobra e o dobra de novo, até Korga tocar no
> ombro dele.

Efeito: laço de Bram +.

### Foco 13: pausa

**V11 — A teimosia da lamparina** · Quando: sempre

> A lamparina de Bram apaga. Ele a reacende com um estalo, por teimosia, e a olha. "Anão não larga o que começou", diz. E, depois
> de um tempo: "Tem hora que deve."

Efeito: laço de Bram +.

### Foco 15: pausa

**V12 — A cadeira do meio** · Quando: sempre

> Brasa dorme na cadeira do meio. Alguém joga um cobertor sobre ele, e ninguém assume. De manhã, o cobertor é de Gloin.

Efeito: laço de Gloin +.

## Mapa de Destinos do Salão Vazio

Ao fim da campanha, o mapa mostra **todas as cinco regiões** de uma vez, com o caminho que você fez aceso, e os que ficaram
para trás em silhueta. A pergunta é a mesma de sempre: _"Quanto da história você viu?"_ Sem porcentagens de outros jogadores.

Silhuetas só do Salão:

- _"Um caminho em que Nara se levantava sem ninguém dizer nada."_
- _"Um caminho em que o estandarte voltava inteiro."_
- _"Um caminho em que a guilda decidia junto."_
- _"Um caminho em que Aldren ficava de armadura."_
- _"Um caminho em que Aldren tirava o elmo sozinho."_
- _"Um caminho em que Lio era encontrado primeiro."_
- _"Algo que só a luz encontrava, ao lado da lareira."_ (se a Cadeira de Lio não foi achada)

O final da campanha também registra, numa linha só, qual dos três você teve, e se o Mapa de Destinos tem caminhos ainda não
vistos. Jogar de novo com um herói novo é o jeito de vê-los.

## Monstros da região

Os combates comuns usam os **Ecos da Névoa**, os monstros já vencidos recoloridos em cinza-azulado por script, sem arte nova.
O chefe é Aldren, o Cavaleiro Vazio, com a armadura nobre e gasta e a névoa saindo das frestas. Nos desfechos Rachado e
Desarmado, as rachaduras e o rosto sem elmo são feitos por script a partir do desenho existente. O cenário é o Espelho do
Saguão: mesas iguais, lareira apagada, cadeiras vazias.

## Falas

A cena é contada como conversa, uma fala por vez, com retrato. Personagens com retrato já existente: todos os companheiros,
**Aldren**, **Lio**, **Tomé**, **Grolm**, **Fiapo** e **Bartô**. Cada fala tem no máximo 2 frases, e cada decisão cabe em
cerca de 60 palavras.

## Regras do roteiro

- Pular nunca tira nada e não conta como escolha sua. Quem decide é Brasa, Bram, Gloin, Korga, Pip ou Nara (se presente).
- Nenhum final dá o que fazer a você. Nenhum final tira companheiro de forma definitiva.
- O Eco é oculto e nunca é exibido como número.
- Metade das pausas não tem decisão.
- Nenhum aviso "vai se lembrar" sem cena futura que o cumpra (ver planilha de estado).
- O dado é um d20 rolado no servidor; a tela mostra o número. Com a lamparina, mostra também a dificuldade.
- A temporada 2 só é escrita depois de você jogar a temporada 1 inteira.

## O que muda no código

| Hoje (Floresta, Minas, Pântano e Ruínas)         | Para o Salão Vazio                                                                                                                                               |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eco de Aldren como qualidade oculta, sem fórmula | **Fórmula do Eco**: soma de pontos da tabela deste roteiro, com limites 0 a 5, 6 a 11 e 12 ou mais, e a exceção do laço Leal                                     |
| Marcas das regiões anteriores                    | Novas: `estandarte-levado`, `nara-fica`, `resposta-lio`, `resposta-aldren`, `manto-de-lio`, `mao-estendida`, `final-inteiro`, `final-rachado`, `final-desarmado` |
| `skip.decider` até o arquivista e Ivo            | Sem mudança. No Salão, quem decide é Bram, Gloin, Korga ou Pip                                                                                                   |
| Chefes com 2 ou 3 desfechos                      | `bossOutcome` de Aldren: Inteiro, Rachado ou Desarmado, calculado pelo Eco, pelo laço de Nara e Gloin e pela decisão 6                                           |
| Decisões sempre visíveis                         | Decisão 2 condicionada a duas marcas ausentes; decisão 6 condicionada ao desfecho do chefe                                                                       |
| Epílogo com variantes por marca                  | Três finais, cada um com a lista de marcas que mudam a cena, a relíquia e o gancho da temporada 2                                                                |
| Sem retorno de companheiro depois do final       | Nara pode voltar semanas depois por um contrato especial (`nara-fica`), com 4 a 6 focos                                                                          |
| Sem estado final registrado                      | `final-inteiro`, `final-rachado` e `final-desarmado` ficam gravados, porque a temporada 2 e o mural leem o final                                                 |
| Relíquia por região                              | **A Armadura Vazia**, **o Giz de Lio** ou **a Mesa Completa**, conforme o final                                                                                  |
| Região abre pelo nível 20                        | Abre pelo nível 35 **ou** ao terminar as Ruínas                                                                                                                  |

## Em aberto

- Calibrar o Eco por simulação: os limites 0 a 5, 6 a 11 e 12 ou mais foram escolhidos para que quem faz metade do que as
  regiões oferecem fique no Rachado. Conferir com jogadas reais, em especial se o Desarmado é alcançável sem fazer tudo.
- Decidir se `nara-fica` deve levar mesmo semanas para voltar, ou se o contrato especial pode chegar na semana seguinte.
- Escrever as quatro vinhetas do espelho (uma por região, em duas versões cada) e as falas da conversa do foco 16 para cada
  quem-fala.
- Definir o efeito da Lâmina Pronta no último golpe, junto com o resto do equipamento.
- Conferir no plano do PixelLab a arte nova que o Salão pede: o estandarte rasgado e o remendado, o espelho escuro, a Armadura
  Vazia no Saguão, o Giz de Lio e a Mesa Completa, e os selos das marcas novas. Aldren, Lio, a Cadeira de Lio e o Espelho do
  Saguão já existem.
- Revisar o tom do foco 10 e do foco 19 com você: são as cenas em que Aldren fala da dor, e o final em que ele escolhe sair
  sozinho.

## Implementação (20/12/2026)

Está em `Backend/src/adventure/content/salao.content.ts`, e o Eco em `rules/echo.util.ts`. O que ficou diferente:

- **Falas:** encurtadas. Os focos 10 e 19 seguem o rascunho e ainda pedem a sua leitura.
- **Vinhetas do espelho e falas do foco 16:** as vinhetas foram escritas na implementação e pedem revisão.
- **Espelho:** a versão da vinheta depende de uma marca só por região; "Pip decide" é uma fala, sem efeito.
- **Gestos do foco 18:** valem para quem você escolheu; na pausa pulada, só a fala de Korga. O de Ivo não distingue a canção.
- **Lâmina Pronta:** o golpe de Gloin é só texto, e aparece sempre que a forja não foi apagada.
- **Falta:** a cena "O Retorno" (2 pontos de Eco), o contrato que traz a Nara de volta, os 9 selos, a arte das cinco
  regiões juntas no Mapa de Destinos e a abertura pelo nível 35.
- **Ecos da Névoa:** o foco usa os monstros comuns; as folhas cinza não foram ligadas.
