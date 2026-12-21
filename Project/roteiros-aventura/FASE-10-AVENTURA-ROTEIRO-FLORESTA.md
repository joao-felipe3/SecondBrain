# Aventura, região 1: a Floresta do Sino Calado (v2)

A v1 foi escrita e aprovada em 14/12/2026 e já está no código (`Backend/src/adventure/content/forest.content.ts`). Esta v2,
de 19/12/2026, reescreve as decisões a partir da pesquisa sobre jogos de escolha e do
[arco da campanha](../FASE-10-AVENTURA-CAMPANHA.md). Ela só entra no código depois da sua aprovação. A v1 continua no git.

## O que mudou da v1 para a v2

| Na v1                                                                | Na v2                                                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 8 focos, 3 decisões                                                  | 12 focos, 4 decisões e uma quinta que depende do chefe. Metade das pausas fica sem decisão |
| "Ajudar ou guardar" e "soltar ou deixar preso": resposta certa óbvia | Dilemas entre dois bens: o rapaz ou a lamparina para achar Nara; a vila ou a amiga         |
| O Final A dependia de uma combinação que ninguém adivinhava          | A lamparina mostra um vislumbre antes da escolha grande, e Agda dá a pista no começo       |
| Pular só seguia o caminho seguro                                     | "A guilda decide": Brasa ou Bram escolhem pela personalidade deles, e isso vira cena       |
| Grolm: a cena mudava, o desfecho não                                 | Três desfechos: derrotado, rendido ou em fuga, com ou sem o badalo                         |
| Nara e Bram só voltavam                                              | Laço com Bram, que muda o que ele diz e faz nos finais                                     |
| Sem aviso de consequência                                            | "Bram vai se lembrar disso" em duas escolhas, ambas com retorno garantido                  |
| Fim da região só com a crônica                                       | Mapa de Destinos com o caminho tomado e os outros em silhueta                              |

## Premissa

A névoa engoliu a floresta e calou o sino da vila de Orvalho. Sem o sino, a névoa chega às casas um pouco mais a cada
noite. A última carta de Nara e Bram veio de lá, com metade de um mapa. Mestra Agda guardou a carta por três anos, sem
ter quem mandar. Agora tem você.

**Ritmo:** 12 focos com quest fecham a região. Coleta ou caça, a história anda do mesmo jeito; muda o que você traz.

| Ganho por foco | Ervas de mana |
| -------------- | ------------- |
| Coleta         | 2 ou 3        |
| Caça           | 0 ou 1        |

Agda entrega 2 ervas junto com a carta. **A bolsa leva no máximo 6 ervas.** Poção custa 3 ervas e recupera Sanidade.
Acender a lamparina custa 3 ervas, e procurar Nara com luz custa 5 (3 com `luz-guardada`).

Sem o limite, quem só colhe chegaria à decisão 4 com umas 22 ervas e não haveria dilema. Na simulação com o limite, quem
tratou Tomé paga a busca com luz ou o vislumbre, nunca os dois. Quem guardou as ervas costuma pagar ambos, se não gastar
com poção logo antes. Procurar no escuro não custa nada, então ninguém fica travado.

## Ato 1: Chamado

**Foco 1 — A carta**

> Agda empurra a carta pelo balcão. "Três anos guardada. Traga-os de volta, ou traga notícia."
> Ela segura a sua mão um instante a mais. "Nara marcava as árvores com riscos que só aparecem na luz. Ela sempre
> achou que alguém viria."
> Brasa acorda, se espreguiça e sai na sua frente.

_A pista de Agda é a premonição do Final A: guardar luz importa._

**Foco 2 — Os riscos nas árvores**

> Brasa para diante de um pinheiro e mia. Há três riscos na casca, quase apagados. Uma seta, um círculo, uma seta.
> Embaixo, a lápis, alguém escreveu: _"B., não me espera."_

_Primeira cena de convívio com Nara, mesmo ausente._

## Ato 2: Crise

**Foco 3 — O batedor ferido** (decisão 1: dilema entre dois bens)

> Tomé, um rapaz de Orvalho, está caído junto à trilha, a perna presa sob um galho. "Duas ervas e eu ando", ele diz.
> "Tenho uma irmã esperando lá na vila."
> Brasa olha para ele, depois para a sua bolsa, onde as ervas também acenderiam a lamparina.

| Escolha                     | Agora                                                                    | Marca          | Depois                                                              |
| --------------------------- | ------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------- |
| Tratar a perna dele         | Gasta 2 ervas                                                            | `tome`         | No foco 6 ele mostra a vala seca; no Pântano, volta como mensageiro |
| Guardar as ervas para a luz | Elas ficam com você; você o ajuda a se arrastar até a trilha             | `luz-guardada` | Na decisão 4, procurar com luz custa 3 ervas em vez de 5            |
| Pular: **Brasa decide**     | Brasa segue em frente, rabo em pé. Você vai atrás e promete mandar ajuda | nenhuma        | Tomé chega à vila sozinho, mancando, no epílogo                     |

Aviso com "Tomé vai se lembrar disso" na primeira escolha (retorno garantido no foco 6 e no Pântano).

**Foco 4 — O acampamento**

> Você acende uma fogueira pequena. Brasa dorme em cima da metade do mapa, como se a protegesse.

Variante com `tome`: _"Tomé conta que a irmã toca o sino aos domingos. Tocava."_
Sem decisão. É uma pausa de descanso.

**Foco 5 — O goblin na armadilha** (decisão 2: informação e moral)

> Um goblin magro está pendurado pelo pé numa armadilha da própria tribo. Foram os goblins que calaram o sino. Ele não
> pede nada. Só olha. No pescoço, um fiapo de pano vermelho, igual ao lenço de Nara.

Com a lamparina acesa: _"Se ele fugir, o acampamento vai saber que você está vindo."_

| Escolha                      | Agora                                                                                                         | Marca                              | Depois                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Soltar                       | Dado: 8 ou mais, ele aponta para o leste e some; menos, foge levando 1 erva                                   | `fiapo`; se falhar, `goblin-fugiu` | Com `fiapo`, ele abre o portão no chefe e guia a guilda nas Minas. Com `goblin-fugiu`, a erva volta no foco 10 |
| Perguntar sobre o pano antes | Ele fala: _"Moça do lenço vermelho foi com o homem de armadura. Grolm obedece ao homem."_ Depois você o solta | `segredo-grolm`                    | No chefe, você pode oferecer a Grolm uma saída                                                                 |
| Deixar preso                 | Você recolhe o saque que ele guardava (+2 ervas) e segue em silêncio                                          | `frieza`                           | No chefe, os tambores já tocam                                                                                 |
| Pular: **Brasa decide**      | Brasa rói a corda até ela arrebentar. O goblin cai, encara o gato e foge                                      | nenhuma                            | Nada mais; o goblin não volta                                                                                  |

**Foco 6 — O que a escolha trouxe**

- Com `tome`: _"Tomé manca ao seu lado e aponta uma vala seca. Por ali ninguém vigia."_ O saque vem maior.
- Com `frieza`: _"Os goblins conhecem a trilha melhor que você. A primeira flecha passa rente."_ O saque vem menor.
- Sem marca: _"A trilha segue quieta. Quieta demais."_

**Foco 7 — Bram e a ponte** (decisão 3: verdade ou proteção)

> Um homem enorme e calvo segura meia ponte nos ombros para a névoa não levar o resto. "Nara foi na frente. Disse que
> voltava." Ele não tira os olhos do outro lado. "Faz quanto tempo?"

| Escolha                 | Agora                                                                                         | Marca          | Laço Bram  | Depois                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------- | -------------- | ---------- | --------------------------------------------------------------- |
| Contar: três anos       | Bram solta a ponte, que cai. _"Três anos segurando a coisa errada."_ Ele vem com você         | `verdade-bram` | sobe       | Nos finais, ele confia em você; sobe o Eco de Aldren            |
| Poupá-lo: "pouco tempo" | Bram respira e continua segurando. Você atravessa pela ponte inteira, mais rápido             | `bram-poupado` | igual      | No epílogo ele descobre, e o laço cai, a não ser que Nara volte |
| Pular: **Brasa decide** | Brasa atravessa a ponte e senta do outro lado, olhando para Bram. Ele entende sozinho e solta | nenhuma        | sobe pouco | Bram vem, calado                                                |

Aviso com "Bram vai se lembrar disso" nas duas primeiras escolhas (retorno garantido nos finais).

**Foco 8 — O caminho com Bram**

> Bram anda na frente, abrindo a névoa com os braços. "Ela riscava as árvores para eu achar o caminho. Eu nunca vim."

Com `verdade-bram`: _"Obrigado por não mentir. Agda teria mentido."_
Com `bram-poupado`: _"Vamos achar ela hoje. Ela deve estar perto."_
Sem decisão.

**Achado da névoa: a Árvore dos Nomes** (opcional, 2 focos)

Se a lamparina estiver acesa nesta pausa, Brasa acha um acampamento antigo da guilda, coberto de musgo. Numa árvore, os
nomes estão gravados à faca, e um deles foi riscado. O Achado corre em paralelo aos focos 9 e 10 e termina com uma escolha:
mostrar a árvore a Bram ou guardar o segredo. Detalhes no [arco da campanha](../FASE-10-AVENTURA-CAMPANHA.md#achados-da-névoa-side-quests).

## Ato 3: Transformação

**Foco 9 — A voz ou o sino** (decisão 4: dois bens, com premonição)

> Bram ouve a voz de Nara, longe, para o lado errado. O acampamento goblin, e o sino, ficam para o outro. Do sino vem
> outro som: a névoa batendo nas janelas de Orvalho.

Com a lamparina acesa, o vislumbre: _"Duas cadeiras acesas na mesa do mapa. Ou uma, e uma vila inteira acordando."_
Sem a lamparina, Brasa mia para os dois lados e não escolhe.

| Escolha                | Agora                                                                | Marca          | Laço Bram | Depois                                          |
| ---------------------- | -------------------------------------------------------------------- | -------------- | --------- | ----------------------------------------------- |
| Procurar com luz       | Gasta 5 ervas (3 com `luz-guardada`); você a encontra                | `nara`         | sobe      | Final A possível                                |
| Procurar no escuro     | Dado: 11 ou mais, você a encontra. Com laço de Bram alto, +2 no dado | `nara` ou nada | sobe      | Final A possível se passar                      |
| Ir direto ao sino      | Chega antes de a névoa entrar nas casas                              | `sino`         | cai       | Final B; Orvalho salva; o sino ajuda nas Ruínas |
| Pular: **Bram decide** | Bram vai atrás da voz no escuro: o mesmo dado de "no escuro"         | `nara` ou nada | sobe      | Como "no escuro"                                |

**Foco 10 — Às portas do acampamento**

O que você vê depende das marcas, e a cena prepara o chefe:

- Com `fiapo`: o goblin que você soltou espera junto do portão.
- Com `goblin-fugiu`: junto do portão, a erva que ele levou está no chão, amarrada com um fio vermelho (+1 erva).
- Com `segredo-grolm`: você sabe que Grolm só obedece por medo.
- Com `nara`: Nara conta os vigias em voz baixa; ela conhece o acampamento por dentro.
- Com `frieza` ou sem nada: os tambores já estão tocando.

## Ato 4: Resultados

**Foco 11 — Grolm, o líder goblin** (chefe; a decisão 5 só aparece se ele se render)

O chefe é o mesmo para todos. O combate continua vindo da sua tarefa; as marcas decidem como ele termina.

| Desfecho                  | Quando                                 | O que acontece                                                                                        |
| ------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Grolm se rende            | `fiapo` ou `segredo-grolm`             | _"Ele não dorme há dias. Desde que o homem de armadura veio."_ Grolm larga a clava e abre a decisão 5 |
| Grolm é derrotado         | `nara` ou `tome`, sem as marcas acima  | Você chega por onde ele não esperava, e a luta termina rápido                                         |
| Grolm foge com o badalo   | Nenhuma das marcas acima, e sem `sino` | Ele arranca o badalo do sino e some na névoa, rumo às Minas. Marca `badalo-levado`                    |
| Grolm foge de mãos vazias | Nenhuma das marcas acima, com `sino`   | Você chegou ao sino antes dele. Grolm larga a clava e some na névoa                                   |

**Decisão 5: o que fazer com Grolm** (moral cinzenta)

> Grolm está de joelhos. Do lado de fora, os moradores de Orvalho que os goblins prenderam esperam a sua palavra.

| Escolha                                      | Marca         | Depois                                                                     |
| -------------------------------------------- | ------------- | -------------------------------------------------------------------------- |
| Libertá-lo em troca do caminho para as Minas | `grolm-livre` | Ele some com a tribo; no Salão Vazio, chega com ela para lutar do seu lado |
| Entregá-lo à vila                            | `grolm-preso` | Orvalho faz justiça; no epílogo, a vila canta o seu nome                   |
| Pular: **Bram decide**                       | `grolm-preso` | Bram o amarra e leva até a vila, sem uma palavra                           |

**Foco 12 — O sino**

### Final A: Duas cadeiras

Quando: marca `nara`.

> O sino toca e a névoa recua até os pinheiros. Nara junta as duas metades do mapa sobre um toco.
> "Ele esteve aqui", ela diz. "Perguntou se alguém ainda procurava por nós."

- Voltam ao Saguão: **Nara e Bram**, à mesa do mapa. Relíquia: **o Mapa Inteiro**.
- Com `verdade-bram`: Bram olha para Nara e diz _"Três anos"_. Ela responde _"Eu sei. Eu contei."_
- Com `bram-poupado`: Nara conta a ele o tempo que passou. Bram olha para você, mas o laço não cai, porque ela voltou.

### Final B: Uma cadeira vazia

Quando: sem a marca `nara`.

> O sino toca. Bram fica olhando a névoa que sobrou entre as árvores até escurecer. Depois dobra a metade do mapa e a
> guarda no seu bolso, não no dele.

- Volta ao Saguão: **só Bram**; a cadeira de Nara fica vazia. Relíquia: **a Meia Carta**.
- Com `sino`: Orvalho inteira está na praça. A irmã de Tomé toca o sino até as mãos doerem.
- Com `badalo-levado`, a cena abre de outro jeito: _"O sino está mudo, sem badalo. A irmã de Tomé bate no bronze com um
  martelo. O som sai pela metade, e a névoa recua só até a cerca."_
- Com `bram-poupado`: _"Você sabia que fazia três anos."_ Ele não diz mais nada. O laço cai.
- Gancho: no Pântano, alguém viu uma batedora de lenço vermelho andando ao lado de um cavaleiro.

### Em ambos

- Com `grolm-livre`: a crônica registra que a tribo de Grolm sumiu rumo às Minas.
- `badalo-levado` só acontece no Final B. O sino toca pela metade até você recuperar o badalo nas Minas.

## Mapa de Destinos da Floresta

Depois do foco 12, o mapa mostra os 5 pontos de decisão e o Achado. O caminho que você fez fica aceso; os outros aparecem
como silhuetas com uma pista:

- _"Um caminho em que Tomé mostrava a vala."_
- _"Um caminho em que o goblin falava do pano vermelho."_
- _"Um caminho em que Bram soltava a ponte."_
- _"Um caminho com duas cadeiras acesas."_
- _"Um caminho em que Orvalho acordava com o sino."_
- _"Algo que só a luz encontrava, perto da ponte."_ (se a Árvore dos Nomes não foi achada)

## Falas no acampamento

A cena é contada como conversa, uma fala por vez, com o retrato de quem fala, como na v1. Personagens novos de fala:
Tomé (substitui "o rapaz") e a irmã de Tomé, só no Final B com `sino` ou `badalo-levado`. Cada fala tem no máximo 2 frases, e o texto de
cada decisão cabe em cerca de 60 palavras, para tudo se resolver em menos de um minuto.

## Regras do roteiro

- Pular nunca tira nada e não conta como escolha sua. Quem decide é Brasa ou Bram, pela personalidade.
- Metade das pausas não tem decisão. A pausa continua sendo pausa.
- Nara não se perde para sempre: no Final B, ela reaparece no Pântano, e dá para trazê-la de volta.
- O aviso "vai se lembrar disso" só aparece nas decisões 1 e 3, que têm retorno garantido.
- O dado é um d20 rolado no servidor; a tela mostra o número. Com a lamparina, mostra também a dificuldade.
- A campanha muda cena, texto e saque; o HP do combate continua vindo da sua tarefa.

## O que muda no código

| Hoje (v1)                                            | Para a v2                                                                                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Mark` com 6 valores fixos                           | Marcas novas: `tome`, `luz-guardada`, `fiapo`, `goblin-fugiu`, `segredo-grolm`, `verdade-bram`, `bram-poupado`, `badalo-levado`, `grolm-livre`, `grolm-preso`, `nome-lio` |
| `DecisionId` com 3 decisões                          | 5 decisões, a quinta condicionada ao desfecho do chefe                                                                                                                    |
| `skip` com texto fixo                                | `skip.decider` (`brasa` ou `bram`) e o texto da cena de quem decidiu                                                                                                      |
| Sem laços                                            | `bonds: { bram: number; nara: number }` no estado, com degraus de 0 a 4                                                                                                   |
| `endingFor` fixo: `nara` + (`clemencia` ou `atalho`) | Final A só com `nara`; variantes de fala pelos laços e pelas marcas `sino` e `verdade-bram`                                                                               |
| Chefe com desfecho único                             | `bossOutcome`: rendido, derrotado, em fuga com o badalo ou em fuga de mãos vazias, calculado pelas marcas                                                                 |
| Lamparina mostra só a dificuldade                    | Lamparina mostra também o vislumbre (`omen`) das decisões 2 e 4                                                                                                           |
| `FOREST_TUNING.length = 8`                           | `length = 12`, `herbCap = 6` e `lightSearchCost = 5`                                                                                                                      |
| Campanhas já começadas na v1                         | Quem já está na floresta termina na v1; a v2 vale para campanhas novas                                                                                                    |
