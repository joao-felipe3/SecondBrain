# Aventura: o arco da campanha "A Guilda Caída"

Escrito em 19/12/2026, a partir da pesquisa sobre decisões em jogos de escolha (Detroit: Become Human, Until Dawn,
Telltale, Reigns, Hades, Fallen London) e da tese de Palomino. Complementa os [requisitos](FASE-10-AVENTURA-REQUISITOS.md)
o [roteiro da Floresta](roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-FLORESTA.md) e o [roteiro das Minas](roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-MINAS.md) o [roteiro do Pântano](roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-PANTANO.md) o [roteiro das Ruínas](roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-RUINAS.md) e o [roteiro do Salão Vazio](roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-SALAO.md). Nada daqui além da Floresta v1 está no código. As Minas, o Pântano, as Ruínas e o Salão Vazio estão em rascunho, esperando a sua aprovação.

## A ideia em uma frase

Aldren se perdeu porque não conseguiu voltar ao que deixou pela metade. Você é quem volta. A campanha inteira pergunta se
dá para trazer alguém de volta da névoa, inclusive ele.

## O que copiar dos jogos de escolha, e o que não

| Copiar                                              | De onde                         | Como entra aqui                                                              |
| --------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| Consequências que se acumulam e só aparecem depois  | Until Dawn, Detroit             | Marcas plantadas numa região e testadas duas regiões depois                  |
| Relação com o personagem antes de poder perdê-lo    | Detroit (Hank), Telltale (Doug) | Laços com cada companheiro, e duas cenas de convívio antes de qualquer risco |
| Premonição que torna a perda justa                  | Until Dawn (totens)             | A lamparina mostra um vislumbre antes das escolhas grandes                   |
| Mostrar o caminho tomado e os que ficaram para trás | Detroit (fluxograma)            | Mapa de Destinos ao fim de cada região                                       |
| Falhar faz a história andar                         | Hades                           | Pular e voltar depois de dias parado geram cenas, nunca cobrança             |

**Não copiar:** cronômetro de decisão, QTE, morte por reflexo, aviso de "vai se lembrar" em toda escolha, punição por
ausência (o erro documentado do Habitica).

## Regiões e duração

A campanha atual tem só a Floresta, com 8 focos. A meta passa a ser uma **temporada de 8 a 10 semanas**, para a aventura
durar o tempo de um hábito se firmar e não acabar na primeira semana.

Os nomes, os temas, os níveis e os chefes são os aprovados em 18/12/2026 no [plano do PixelLab](adr/020-phase-10-pixel-art-direction.md).
Uma região abre pelo nível **ou** ao terminar a anterior, para ninguém ficar parado esperando o nível.

| #   | Região                  | Nível | Representa                  |   Focos | Achados (focos) | Quem volta                       | Chefe                     |
| --- | ----------------------- | ----: | --------------------------- | ------: | --------------: | -------------------------------- | ------------------------- |
| 1   | Floresta do Sino Calado |     1 | Começar                     |      12 |               2 | Nara e Bram                      | Grolm, o líder goblin     |
| 2   | Minas da Veia Partida   |     5 | Perfeccionismo              |      24 |               5 | Gloin                            | Dorn, o Capataz de Ferro  |
| 3   | Pântano das Promessas   |    10 | Prometer mais do que cabe   |      28 |               5 | Korga e Pip (e Nara, no Final B) | Morga, a Bruxa do Lodo    |
| 4   | Ruínas do Coro Mudo     |    20 | Esquecer o que já foi feito |      32 |               6 | O arquivista e Ivo               | O Escriba Sem Rosto       |
| 5   | O Salão Vazio (final)   |    35 | O que ficou pela metade     |      20 |               2 | Aldren, se a história permitir   | Aldren, o Cavaleiro Vazio |
|     | **Total**               |       |                             | **116** |          **20** |                                  |                           |

O fio comum: Aldren passou por cada lugar antes de você e ofereceu a cada chefe um jeito de não terminar o que começou.
Dorn manda refazer tudo, Morga guarda uma fita para cada promessa nunca cumprida e o Escriba apaga os nomes de quem ficou
para trás.

Com os Achados da névoa, são cerca de **136 focos**, umas 57 h de trabalho focado em focos de 25 min. Com 3 focos de
quest por dia, 5 dias por semana, isso dá umas **9 semanas**. Os Achados são opcionais, então quem não procura termina
com os 116 focos da campanha, em umas 8 semanas. Depois vem a temporada 2, com o mundo que as suas escolhas deixaram, e o
mural de contratos continua.

**Regiões mais longas não querem dizer mais texto por foco.** Cada região tem 3 gargalos escritos à mão (abertura,
encontro central, chefe) e, entre eles, uma trilha de _storylets_: cenas curtas de 2 a 4 falas com pré-requisitos
(marcas, laços, região, comportamento) e efeitos. Só cerca de metade das pausas traz uma decisão; as outras trazem uma
cena curta de acampamento ou só o saque. A pausa continua sendo pausa.

## O arco de Aldren

A missão que ficou pela metade foi a **Fenda de Cinza**. A guilda subiu para fechá-la, e uma tempestade os pegou no meio
do caminho. Aldren votou para continuar; a guilda votou para descer. Lio, o aprendiz mais novo, tinha ido na frente para
marcar a trilha e não ouviu o chamado. Ninguém voltou para buscá-lo. Aldren nunca se perdoou, e a névoa foi o jeito que
ele achou para ninguém mais ter que lembrar.

Cada região revela um pedaço, sempre por alguém que carrega uma parte da culpa:

| Região      | Fragmento                                                                                                               | Quem conta         |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Floresta    | "Um homem de armadura perguntou se alguém ainda procurava por nós."                                                     | Nara (ou o goblin) |
| Minas       | Gloin forjou a armadura do Cavaleiro, na forja que Dorn hoje guarda. Aldren pediu "uma que não deixe sentir nada".      | Gloin              |
| Pântano     | A guilda tinha uma promessa: "ninguém fica para trás". Korga a quebrou na descida da Fenda, e Morga guarda a fita dela. | Korga              |
| Ruínas      | A crônica da missão termina numa página arrancada. O Escriba apagou o nome de Lio de todo o Coro.                       | O arquivista       |
| Salão Vazio | Lio não morreu. Ficou preso na névoa da Fenda, esperando, e é a névoa que o mantém.                                     | Aldren             |

A última revelação muda a pergunta do final: tirar a névoa liberta o reino e também Lio, mas tira de Aldren a única
coisa que o impede de sentir tudo de uma vez.

### Eco de Aldren

Qualidade oculta, que sobe com tudo o que mostra que dá para voltar ao que ficou por fazer:

- trazer de volta um companheiro (Nara, Gloin, Korga e Pip, o arquivista e Ivo);
- escolher a verdade nas decisões de "verdade ou proteção";
- retomar depois de uma interrupção ou de dias parado (decisão implícita, sempre positiva);
- terminar uma região sem abandonar ninguém pelo caminho.

A conta de pontos e os limites de cada final estão no [roteiro do Salão Vazio](roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-SALAO.md#como-o-eco-de-aldren-é-contado).

### Os três finais

| Final               | Quando                                 | O que acontece                                                                                     |
| ------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| O Cavaleiro Inteiro | Eco baixo                              | Luta. A névoa cai com ele, Lio é encontrado, e a armadura fica vazia no Saguão como aviso.         |
| O Cavaleiro Rachado | Eco médio                              | Dá para conversar. Você pode estender a mão ou terminar a luta. Ele vai embora sozinho, sem névoa. |
| Aldren Desarmado    | Eco alto e laço Leal com Nara ou Gloin | Quem tira o elmo é Aldren. Ele e Lio voltam juntos, e a última cadeira do Saguão é dele.           |

Todos os finais terminam a campanha. Nenhum depende de ter trabalhado mais horas: depende das escolhas e de voltar.

## Companheiros: ferida, dilema e laço

Cada companheiro tem um **laço** com você, em cinco degraus sem números na tela: Distante, Cauteloso, Próximo, Leal,
Inseparável. Ele muda falas no Saguão, reações às suas escolhas e o que o companheiro faz no final. Laço baixo nunca
trava o progresso; só muda a cena. Um companheiro só pode correr risco depois de duas cenas de convívio com ele.

| Companheiro  | Ferida                                                      | Dilema da volta                                                                                                      |
| ------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Nara         | Foi na frente e deixou Bram para trás, como Lio foi deixado | Ela ou a vila: procurar Nara ou tocar o sino que protege Orvalho                                                     |
| Bram         | Segurou meia ponte por três anos com medo de soltar         | Verdade ou proteção: contar há quanto tempo ela sumiu                                                                |
| Gloin        | Forjou a armadura do Cavaleiro                              | Quebrar o cadinho de Dorn (o Cavaleiro perde a armadura que se refaz) ou reacender a fornalha para forjar a sua arma |
| Korga e Pip  | Korga quebrou a promessa "ninguém fica para trás"           | Cumprir uma promessa feita a Morga, que prende Pip, ou quebrá-la de novo e pagar o preço                             |
| O arquivista | Arrancou a página da missão para proteger a guilda          | Restaurar a crônica verdadeira (dói, mas o Eco sobe) ou deixar a versão heroica (o Saguão fica em paz)               |
| Ivo, o bardo | Parou de cantar porque não sabia como a canção terminava    | Que final você deixa ele compor: o que aconteceu ou o que ainda pode acontecer                                       |

**Pular uma decisão = "a guilda decide".** Quem decide é o companheiro presente, pela personalidade dele, e isso gera
uma cena curta. Não conta como escolha sua, não pune e alimenta o laço com quem decidiu.

| Quem decide | Personalidade                  | Tende a                          |
| ----------- | ------------------------------ | -------------------------------- |
| Brasa       | Curioso, segue o próprio nariz | O caminho desconhecido           |
| Bram        | Leal e prudente                | Proteger alguém, mesmo com custo |
| Nara        | Rápida, confia no instinto     | O atalho arriscado               |
| Gloin       | Prático                        | O que rende equipamento          |
| Korga       | Impulsivo, honra acima de tudo | Cumprir a palavra dada           |
| Pip         | Medroso e esperto              | O caminho escondido              |

## Consequências entre regiões

Toda região testa pelo menos duas marcas antigas e planta uma que só aparece duas regiões depois.

| Plantada em        | Marca           | Testada em                  | O que muda                                                                            |
| ------------------ | --------------- | --------------------------- | ------------------------------------------------------------------------------------- |
| Floresta           | `tome`          | Pântano                     | Tomé, o batedor que você tratou, chega como mensageiro e avisa da emboscada           |
| Floresta           | `fiapo`         | Minas                       | O goblin que você soltou conhece as galerias e guia a guilda                          |
| Floresta           | `sino`          | Ruínas                      | O sino de Orvalho toca de longe e cala o Escriba por um turno                         |
| Floresta           | `grolm-livre`   | Salão Vazio                 | Grolm aparece com a tribo na batalha final, do seu lado                               |
| Floresta           | sem `nara`      | Pântano                     | Nara está ao lado do Cavaleiro; dá para trazê-la de volta ali                         |
| Floresta           | `badalo-levado` | Minas                       | Grolm levou o badalo do sino; recuperá-lo nas Minas faz Orvalho tocar inteiro de novo |
| Minas              | `forja-apagada` | Salão Vazio                 | O Cavaleiro chega sem a armadura que se refaz                                         |
| `mineira-livre`    | marca           | Minas, decisão 1            | Minas foco 18 e chefe                                                                 |
| `badalo-devolvido` | marca           | Minas, decisão 3            | Minas epílogo (o sino de Orvalho toca inteiro)                                        |
| `ordem-de-aldren`  | marca           | Minas, decisão 6            | Minas chefe (Dorn aceita)                                                             |
| `livro-queimado`   | marca           | Minas, decisão 6            | Minas chefe (Dorn esquece); Ruínas (o arquivista)                                     |
| `pedra-pronta`     | marca           | Minas, Achado Pedra Sem Fim | Minas chefe                                                                           |
| `molde-gloin`      | marca           | Minas, Achado Molde Partido | Salão Vazio (Gloin abre o fecho do elmo)                                              |
| `molde-guardado`   | marca           | Minas, Achado Molde Partido | Salão Vazio (mostrar o molde a Aldren)                                                |
| Pântano            | `promessa`      | Salão Vazio                 | Korga cobra de Aldren a promessa "ninguém fica para trás"                             |
| Ruínas             | `pagina`        | Salão Vazio                 | Com a crônica verdadeira, você pode dizer o nome de Lio a Aldren                      |

## Decisões implícitas (o seu comportamento real)

Só desbloqueiam. Nenhuma tira marca, companheiro, recurso ou progresso.

| Comportamento                            | Efeito                                                                                                            |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Focos em dias seguidos                   | Sobe a Vigília: falas de reconhecimento e cenas extras no Saguão                                                  |
| Voltar depois de 2 ou mais dias parado   | Cena "O Retorno": _"A névoa recuou quando você atravessou a porta. Aldren nunca voltou. Você voltou."_ Sobe o Eco |
| Retomar uma tarefa depois de interrupção | Pequena chance de storylet de companheiro que também voltou a algo                                                |
| Energia baixa (Fase 14)                  | Cenas na versão curta e Modo Gentil por um dia                                                                    |

## Perda sem culpa

Um companheiro pode não voltar ao fim de uma região, como Nara no Final B. Quatro condições:

1. Só vem de escolha explícita, com risco sinalizado pela lamparina ou por uma fala. Nunca de ausência, de pular ou de um
   dado sem aviso.
2. É contada como tragédia da história, nunca como falha sua.
3. Sempre há um caminho de volta mais adiante (a cadeira vazia pode ser ocupada de novo).
4. No Modo Gentil, a perda só é adiada.

## Mapa de Destinos

Ao fim de cada região, um mapa mostra:

- o caminho que você tomou, aceso;
- os caminhos não tomados como silhuetas, com uma pista sem spoiler (_"um caminho em que o goblin sabia algo"_);
- as marcas ganhas como selos;
- uma nota de Pip comparando com as suas campanhas anteriores, quando houver ("Da outra vez, você soltou o goblin").

Sem porcentagens de outros jogadores, porque o app é de uma pessoa só.

## "Isso será lembrado"

Um aviso discreto (a pena de Pip anotando, ou "Bram vai se lembrar disso") aparece só nas escolhas com retorno garantido.
Cada aviso exibido precisa estar ligado, na planilha de estado, a uma cena futura que o cumpra.

## Achados da névoa (side quests)

A ideia original da névoa já dizia: _"Há coisas que só a luz encontra: um atalho, um baú, um companheiro ferido."_ Os
Achados são essas coisas. O mural traz missões procedurais e os companheiros trazem missões pessoais; os Achados são
**histórias de lugar**, únicas e escritas à mão, que contam o lado escondido do arco de Aldren.

### Regras

- **Encontrados, nunca oferecidos.** Aparecem quando você acende a lamparina num ponto certo da região ou quando um
  contrato traz um rumor. É mais um uso para a lamparina, além do vislumbre.
- **2 a 4 focos cada**, com um dilema pequeno e uma consequência que volta mais tarde.
- **Opcionais de verdade.** Sobem o Eco de Aldren e os laços, mas o melhor final continua possível sem nenhum.
- **No máximo um ativo por vez**, para a pausa não virar lista de pendências.
- **Não somem e não têm prazo.**
- **No Mapa de Destinos**, os que você não achou aparecem como silhueta: _"Algo que só a luz encontrava, perto da ponte."_

### Os oito Achados

| Região      | Achado              | Focos | Onde se acha                      | O que revela ou muda                                                                 |
| ----------- | ------------------- | ----: | --------------------------------- | ------------------------------------------------------------------------------------ |
| Floresta    | A Árvore dos Nomes  |     2 | Lamparina acesa no foco 8         | Os nomes da guilda gravados à faca; um riscado é o de Lio, e quem riscou foi Aldren  |
| Minas       | O Molde Partido     |     3 | Lamparina na forja de Dorn        | O molde da armadura do Cavaleiro, com a encomenda de Aldren gravada por dentro       |
| Minas       | A Pedra Sem Fim     |     2 | Rumor de contrato de mineiros     | Um kobold lixa a mesma pedra há três anos. Você pode declarar a pedra pronta por ele |
| Pântano     | A Fita de Lio       |     3 | Lamparina entre as fitas de Morga | Uma fita com a letra de Aldren: "volto para buscar você"                             |
| Pântano     | O Barqueiro         |     2 | Rumor de contrato de Orvalho      | Um barqueiro leva promessas para o outro lado; ele carrega uma de Nara               |
| Ruínas      | A Partitura do Coro |     3 | Lamparina no órgão quebrado       | A última canção do Coro, sem o final. Ivo pode terminá-la                            |
| Ruínas      | A Estátua com Rosto |     3 | Lamparina no pátio                | A única estátua que o Escriba não apagou. É Lio, com o rosto de quem ainda espera    |
| Salão Vazio | A Cadeira de Lio    |     2 | Lamparina antes do chefe          | Uma cadeira a mais na mesa do espelho do Saguão, com um manto de aprendiz dobrado    |

### Exemplo: a Árvore dos Nomes

> Com a lamparina acesa no foco 8, Brasa acha um acampamento antigo, coberto de musgo. Numa árvore, os nomes da guilda
> estão gravados à faca. Um deles foi riscado até ficar ilegível.

Em 2 focos você descobre que era Lio, e que quem riscou foi Aldren.

| Escolha                 | Efeito                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------- |
| Mostrar a árvore a Bram | Ele lembra de Lio; o laço sobe e o Eco também, mas Bram fica em silêncio até o sino   |
| Guardar o segredo       | Marca `nome-lio`: nas Ruínas, você reconhece a Estátua com Rosto antes de todos       |
| Pular: **Brasa decide** | Brasa arranha a casca até o nome aparecer de novo. Bram vê sozinho, sem você explicar |

## Mural de contratos

> **Descartado em 20/12/2026:** disputaria com o mural de tarefas. Ver `FASE-10-PENDENCIAS.md`, seção 4.

A campanha é a história principal. O contrato é a missão curta que você pega quando quer variar, quando a região está
parada ou quando a campanha já acabou. Requisitos AV44 a AV55.

### Onde fica e quem cuida

No Saguão, na vinheta `board-readers`. Antes do Pântano, Mestra Agda cuida dele com poucos pedidos simples. Quando Korga e
Pip voltam, o mural cresce e ganha tipos novos de contrato. Assim, trazê-los de volta também é uma recompensa.

### O ciclo

1. **Ofertas do dia:** 3 contratos, renovados todo dia. O que você não pegou some sem custo.
2. **Antes do foco:** você escolhe a quest da campanha ou um contrato e liga a uma tarefa.
3. **Durante o foco:** o herói colhe ou luta sozinho.
4. **Na pausa:** um relato curto. Contratos de 2 ou 3 focos têm uma complicação no meio, com uma decisão.
5. **No fim:** a recompensa e, às vezes, um rumor que puxa a campanha ou abre um contrato especial.

### Exemplo: o moleiro de Orvalho (2 focos)

> O moleiro precisa de 6 ervas para o filho com febre. _Floresta, coleta, 2 focos._

Na pausa do foco 1: _"O menino não está doente. Está com medo da névoa e não dorme."_

| Escolha                                | Efeito                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| Entregar as ervas mesmo assim          | Recompensa normal                                                              |
| Gastar uma erva na lamparina da janela | Recompensa menor; Orvalho passa a confiar em você e oferece contratos melhores |
| Pular: **Brasa decide**                | Brasa dorme na cama do menino. Recompensa normal e uma cena curta              |

### As peças

O Backend sorteia a combinação; o texto é escrito à mão.

| Peça        | Exemplos                                                     | Quantas escrever |
| ----------- | ------------------------------------------------------------ | ---------------- |
| Quem pede   | Moleiro de Orvalho, minerador anão, goblin da tribo de Fiapo | ~10              |
| O que fazer | Caçar, colher, escoltar, investigar, entregar                | ~6               |
| Onde        | Só regiões já liberadas, agora sem névoa                     | 1 por região     |
| Complicação | A decisão do meio, com um dilema pequeno                     | ~15              |
| Recompensa  | Ervas, equipamento, laço, rumor                              | ~8               |

Cerca de 40 textos curtos dão centenas de combinações. A mesma complicação não volta antes de algumas semanas.

### O que o mural lê

| Fonte                    | Efeito                                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marcas da campanha       | Orvalho salva: contratos da vila. Grolm livre: contratos de goblins. Nara de volta: contratos de batedora                                                             |
| Projeto da tarefa ligada | Cada projeto pode ter uma afinidade opcional: estudo puxa contratos do arquivista; código, da forja de Gloin; escrita, do bardo Ivo. Sem afinidade, o sorteio é livre |
| Laços                    | Com laço Próximo ou mais, o companheiro traz uma vez por semana um **contrato especial**: a missão pessoal dele, de 4 a 6 focos, ligada à ferida                      |

### Regras

- Nada vence com punição, e não há meta diária de contratos.
- A recompensa nunca supera a da campanha.
- Com o AV10 (regiões liberadas pelo nível), os contratos são o jeito de subir de nível enquanto a próxima região espera.
- O mural continua depois do final e entre temporadas.

## Depois da campanha

- **O mural continua** com tudo o que as suas escolhas abriram.
- **Missões pessoais** dos companheiros seguem chegando pelos contratos especiais.
- **Temporada 2** começa no mundo que você deixou: quem voltou, quem ficou e o que Aldren virou mudam o ponto de partida.
  Só será escrita depois de você jogar a temporada 1 inteira.
- **Jogar de novo** com um herói novo, com os caminhos em silhueta do Mapa de Destinos para descobrir.

## Planilha de estado

Fica em `Backend/src/adventure/content/` junto do conteúdo. Uma linha por marca, laço ou qualidade: onde é definida e
onde é testada. Marca definida e nunca testada é bug.

| Estado                                              | Tipo      | Definido em                              | Testado em                                                  |
| --------------------------------------------------- | --------- | ---------------------------------------- | ----------------------------------------------------------- |
| `tome`                                              | marca     | Floresta, decisão 1                      | Floresta focos 4 e 6, chefe; Pântano                        |
| `luz-guardada`                                      | marca     | Floresta, decisão 1                      | Floresta decisão 4 (busca com luz)                          |
| `fiapo`                                             | marca     | Floresta, decisão 2                      | Floresta chefe; Minas                                       |
| `goblin-fugiu`                                      | marca     | Floresta, decisão 2 (dado)               | Floresta foco 10                                            |
| `segredo-grolm`                                     | marca     | Floresta, decisão 2                      | Floresta chefe                                              |
| `frieza`                                            | marca     | Floresta, decisão 2                      | Floresta focos 6 e 10                                       |
| `verdade-bram`                                      | marca     | Floresta, decisão 3                      | Floresta foco 8 e finais; Eco de Aldren                     |
| `bram-poupado`                                      | marca     | Floresta, decisão 3                      | Floresta foco 8 e finais                                    |
| `nome-lio`                                          | marca     | Floresta, Árvore dos Nomes               | Ruínas (Estátua com Rosto)                                  |
| `nara`                                              | marca     | Floresta, decisão 4                      | Floresta foco 10, chefe e finais; Pântano                   |
| `sino`                                              | marca     | Floresta, decisão 4                      | Floresta chefe e finais; Ruínas                             |
| `badalo-levado`                                     | marca     | Floresta, chefe                          | Floresta Final B; Minas                                     |
| `grolm-livre`                                       | marca     | Floresta, decisão 5                      | Salão Vazio                                                 |
| `grolm-preso`                                       | marca     | Floresta, decisão 5                      | Floresta epílogo (vila)                                     |
| `forja-apagada`                                     | marca     | Minas, dilema de Gloin                   | Salão Vazio                                                 |
| `promessa`                                          | marca     | Pântano, dilema de Korga                 | Salão Vazio                                                 |
| `emboscada-negociada`                               | marca     | Pântano, decisão 3                       | Pântano chefe                                               |
| `fita-sapo`                                         | marca     | Pântano, decisão 1                       | Pântano foco 7 e chefe                                      |
| `chama-seguida`                                     | marca     | Pântano, decisão 2                       | Pântano foco 20 e chefe                                     |
| `nara-resgatada`                                    | marca     | Pântano, decisão 5                       | Pântano foco 27; Salão Vazio; mural (contratos de batedora) |
| `fitas-soltas`                                      | marca     | Pântano, decisão 8                       | Pântano epílogo; mural (contratos de pântano)               |
| `carta-entregue`                                    | marca     | Pântano, Achado O Barqueiro              | Salão Vazio (Bram diz o que precisa a Nara)                 |
| `fita-de-lio`                                       | marca     | Pântano, Achado A Fita de Lio            | Ruínas (Estátua com Rosto); Salão Vazio                     |
| `pagina`                                            | marca     | Ruínas, dilema do arquivista             | Salão Vazio                                                 |
| `armadura-lembrada`                                 | marca     | Ruínas, decisão 2                        | Ruínas chefe; Salão Vazio (o Cavaleiro hesita)              |
| `sino-guardado`                                     | marca     | Ruínas, decisão 6                        | Ruínas chefe                                                |
| `cancao-verdade`                                    | marca     | Ruínas, decisão 7                        | Salão Vazio (Ivo canta a Aldren)                            |
| `cancao-esperanca`                                  | marca     | Ruínas, decisão 7                        | Salão Vazio (Ivo canta a Aldren)                            |
| `esquecer-aceito`                                   | marca     | Ruínas, decisão 8                        | Ruínas epílogo (o arquivista restaura a linha)              |
| `rosto-de-lio`                                      | marca     | Ruínas, Achado A Estátua com Rosto       | Salão Vazio (mostrar o rosto a Aldren)                      |
| `partitura-achada`                                  | marca     | Ruínas, Achado A Partitura do Coro       | Salão Vazio (a canção inteira)                              |
| `estandarte-levado`                                 | marca     | Salão Vazio, decisão 1                   | Salão Vazio foco 18 e final                                 |
| `nara-fica`                                         | marca     | Salão Vazio, decisão 2                   | Salão Vazio epílogo (contrato especial de Nara)             |
| `resposta-lio`                                      | marca     | Salão Vazio, decisão 3                   | Salão Vazio epílogo; temporada 2                            |
| `resposta-aldren`                                   | marca     | Salão Vazio, decisão 3                   | Salão Vazio epílogo; temporada 2                            |
| `manto-de-lio`                                      | marca     | Salão Vazio, Achado A Cadeira de Lio     | Salão Vazio final (Lio recebe o manto)                      |
| `mao-estendida`                                     | marca     | Salão Vazio, decisão 6                   | Salão Vazio final B                                         |
| `final-inteiro`, `final-rachado`, `final-desarmado` | marca     | Salão Vazio, epílogo                     | Temporada 2; mural                                          |
| Laço Bram                                           | laço      | Floresta, decisões 3 e 4                 | Floresta finais; Salão Vazio                                |
| Laço Nara                                           | laço      | Floresta, decisão 4 e final              | Pântano; Salão Vazio                                        |
| Laço Gloin                                          | laço      | Minas, decisões 4 e 5                    | Minas final; Salão Vazio                                    |
| Laço Korga                                          | laço      | Pântano, decisões 4 e 7                  | Pântano final; Salão Vazio                                  |
| Laço Pip                                            | laço      | Pântano, decisões 4 e 6                  | Pântano final; Salão Vazio                                  |
| Palavra                                             | qualidade | Pântano, fitas cumpridas                 | Pântano chefe                                               |
| Laço do arquivista                                  | laço      | Ruínas, decisões 4 e 5                   | Ruínas final; Salão Vazio                                   |
| Laço Ivo                                            | laço      | Ruínas, decisões 1 e 7                   | Ruínas final; Salão Vazio                                   |
| Lembrança                                           | qualidade | Ruínas, passagens restauradas e decisões | Ruínas chefe                                                |
| Bastante                                            | qualidade | Minas, decisões 1, 4 e 6 e Achado        | Minas chefe                                                 |
| Eco de Aldren                                       | qualidade | Todas as regiões                         | Salão Vazio                                                 |
| Vigília                                             | qualidade | Comportamento                            | Saguão                                                      |

## Lugares antigos (20/12/2026)

As relíquias funcionam como chaves, no estilo das insígnias: a de uma região abre um canto de uma região anterior. A
visita é opcional, não tem prazo e não anda a trilha da região atual. São duas cenas, uma escolha e o retorno dela.

| Lugar              | Onde     | Abre com             |
| ------------------ | -------- | -------------------- |
| A fenda lacrada    | Floresta | O Rebite (Minas)     |
| A forja submersa   | Minas    | A Fita de Pip        |
| O sino sem corda   | Pântano  | A Pena do Coro       |
| O coro de cadeiras | Ruínas   | O fim do Salão Vazio |
| A lareira sem fogo | Salão    | A Fita de Pip        |

**Nível (AV10):** não trava a história. A partir do nível 5 (Floresta), 10 (Minas), 20 (Pântano) e 35 (Ruínas), um
foco de caça em cada três traz o Eco do monstro, a versão cinzenta. No Salão os monstros comuns são sempre Ecos.

**Constância e retomada (AV13):** aos 3, 7, 14 e 30 dias seguidos, uma fala de reconhecimento no acampamento, sem
contador. Retomar a tarefa de um foco interrompido dá uma chance em três de uma cena curta.

**Perda sem culpa (AV39):** pular a pausa nunca perde a Nara, nem com o dado ruim, e o final do sino mudo só vem de ir direto ao sino. No Modo Gentil, um dado ruim também não a perde na escolha de procurar no escuro. As decisões que podem custar um companheiro (a voz na Floresta, a cadeira no Salão, as fitas de Morga) levam a etiqueta "Decisão importante", e "Deixar passar" nelas pede um segundo toque de confirmação.
