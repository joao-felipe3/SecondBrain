# Aventura, região 1: a Floresta do Sino Calado

Roteiro da fatia 1, escrito em 14/12/2026 e aprovado no mesmo dia ([plano](FASE-10-AVENTURA-PLANO.md), passo 1).

## Premissa

A névoa engoliu a floresta e calou o sino da vila de Orvalho. A última carta de Nara e Bram veio de lá, com metade de um
mapa. Mestra Agda guardou a carta por três anos, sem ter quem mandar. Agora tem você.

**Ritmo:** 8 focos concluídos fecham a região. Coleta ou caça, a história anda do mesmo jeito; muda o que você traz.

| Ganho por foco | Ervas de mana |
| -------------- | ------------- |
| Coleta         | 2 ou 3        |
| Caça           | 0 ou 1        |

Agda entrega 2 ervas junto com a carta, para a primeira escolha ser sempre possível. Poção custa 3 ervas e recupera Sanidade. Carregar a lamparina custa 3 ervas.

## Ato 1: Chamado

**Foco 1 — A porta do Saguão**

> Agda empurra a carta pelo balcão. "Três anos guardada. Traga-os de volta, ou traga notícia."
> Brasa acorda, se espreguiça e sai na sua frente.

## Ato 2: Crise

**Foco 2 — O batedor ferido** (decisão 1)

> Um rapaz da vila está caído junto à trilha, a perna presa sob um galho. "Duas ervas e eu ando", diz ele.

| Escolha             | Agora                | Marca    |
| ------------------- | -------------------- | -------- |
| Ajudar              | Gasta 2 ervas        | `atalho` |
| Guardar as ervas    | Elas ficam com você  | `pressa` |
| Pular (nada decide) | O herói avisa a vila | nenhuma  |

**Foco 3 — O que a escolha trouxe**

- Com `atalho`: _"O rapaz manca ao seu lado e aponta uma vala seca. Por ali ninguém vigia."_
- Com `pressa`: _"Os goblins conhecem a trilha melhor que você. A primeira flecha passa rente."_ O saque vem menor.
- Sem marca: _"A trilha segue quieta. Quieta demais."_

**Foco 4 — O goblin na armadilha** (decisão 2)

> Um goblin magro está pendurado pelo pé numa armadilha da própria tribo. Ele não pede nada. Só olha.

| Escolha             | Agora                                                             | Marca       |
| ------------------- | ----------------------------------------------------------------- | ----------- |
| Soltar              | Dado: 8 ou mais, ele agradece; menos, foge levando parte do saque | `clemencia` |
| Deixar preso        | Você recolhe o que estava no chão                                 | `frieza`    |
| Pular (nada decide) | A corda arrebenta sozinha                                         | nenhuma     |

**Foco 5 — Bram**

> Um homem enorme e calvo segura meia ponte nos ombros para a névoa não levar o resto. "Nara foi na frente. Disse que
> voltava." Ele não pergunta há quanto tempo. Você também não conta.

## Ato 3: Transformação

**Foco 6 — A luz ou o caminho** (decisão 3)

> Bram ouve a voz de Nara, longe, para o lado errado. O acampamento goblin, e o sino, ficam para o outro.

| Escolha             | Agora                                             | Marca          |
| ------------------- | ------------------------------------------------- | -------------- |
| Procurar com luz    | Gasta 3 ervas; você a encontra                    | `nara`         |
| Procurar no escuro  | Dado: 11 ou mais, você a encontra                 | `nara` ou nada |
| Ir direto ao sino   | Chega antes; o saque do chefe vem maior           | `sino`         |
| Pular (nada decide) | Bram procura sozinho: o mesmo dado de "no escuro" | `nara` ou nada |

**Foco 7 — Grolm, o líder goblin**

O chefe é o mesmo para todos; a cena depende do que você fez.

- Com `clemencia`: o goblin que você soltou abre o portão. _"Ele não dorme há dias. Desde que o homem de armadura veio."_
- Com `atalho`: você chega pela vala, e Grolm está de costas.
- Com `sino`: o acampamento ainda está desarmado, e o saque de Grolm, à vista.
- Com `frieza` ou sem nada: os tambores já estão tocando quando você aparece.

## Ato 4: Resultados

**Foco 8 — O sino**

### Final A: Duas cadeiras

Quando: marca `nara` **e** pelo menos uma entre `clemencia` e `atalho`.

> O sino toca e a névoa recua até os pinheiros. Nara junta as duas metades do mapa sobre um toco.
> "Ele esteve aqui", ela diz. "Perguntou se alguém ainda procurava por nós."

- Voltam ao Saguão: **Nara e Bram**, à mesa do mapa. Relíquia: **o Mapa Inteiro**.

### Final B: Uma cadeira vazia

Quando: qualquer outro caminho.

> O sino toca. Bram fica olhando a névoa que sobrou entre as árvores até escurecer. Depois dobra a metade do mapa e a
> guarda no seu bolso, não no dele.

- Volta ao Saguão: **só Bram**; a cadeira de Nara fica vazia. Relíquia: **a Meia Carta**.
- Gancho: no Pântano, alguém viu uma batedora andando ao lado de um cavaleiro.

## Falas no acampamento

A cena é contada como conversa, uma fala por vez, com o retrato de quem fala. O texto de cada fala está em
`Backend/src/adventure/content/forest.content.ts`. Sobre o roteiro acima, entraram falas curtas para os personagens:
Brasa mia nos focos 1 e 3, o goblin grita no foco 3 (com `pressa`), Grolm fala no foco 7 e Bram responde nos dois
finais. O rapaz da vila não tem arte e fala sem retrato; no foco 6 Nara é só voz, em silhueta.

## Regras do roteiro

- Pular nunca tira nada e não conta como escolha sua.
- Nara não se perde para sempre: no Final B ela reaparece na região 3.
- O dado é um d20 rolado no servidor; a tela mostra o número.
- A campanha muda cena, texto e saque; o HP do combate continua vindo da sua tarefa.
