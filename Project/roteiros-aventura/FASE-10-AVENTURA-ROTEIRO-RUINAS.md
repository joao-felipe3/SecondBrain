# Aventura, região 4: as Ruínas do Coro Mudo (rascunho v1)

Escrito em 19/12/2026, depois do Pântano. Segue o [arco da campanha](../FASE-10-AVENTURA-CAMPANHA.md) e usa as marcas plantadas
na [Floresta](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md), nas [Minas](FASE-10-AVENTURA-ROTEIRO-MINAS.md) e no
[Pântano](FASE-10-AVENTURA-ROTEIRO-PANTANO.md). É um rascunho para você aprovar: nada daqui está no código, e os números
(páginas, dados, custos) precisam ser calibrados por simulação.

## Em uma frase

Um coro que cantava a crônica de toda missão da guilda, e um escriba sem rosto que apaga os nomes depois. A região fala de
**esquecer o que já foi feito**: o jogo devolve a você, com as suas próprias palavras, o que você de fato fez.

## Estrutura

| Item              | Valor                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Nível de abertura | 20, ou ao terminar o Pântano                                                                                                             |
| Focos             | 32, mais 6 dos Achados (opcionais)                                                                                                       |
| Gargalos escritos | Foco 1 (abertura), foco 16 (a página arrancada) e foco 31 (o Escriba)                                                                    |
| Trilha            | 15 dos 32 focos são espaços sorteados por pré-requisito (_storylets_), com 28 cenas alternativas; os outros 17 são fixos                 |
| Decisões          | 8 (a 6 só existe com a marca `sino`), mais 2 nos Achados                                                                                 |
| Quem volta        | **O arquivista** e **Ivo, o bardo**                                                                                                      |
| Quem acompanha    | Brasa, Bram, Gloin, Korga, Pip e, se `nara` ou `nara-resgatada`, Nara                                                                    |
| Chefe             | O Escriba Sem Rosto                                                                                                                      |
| Regra de ouro     | Esquecer nunca tira nada de você. A crônica pode _parecer_ apagada na tela, e tudo volta quando você restaura. Nada é perdido de verdade |

## O que é novo em relação ao Pântano

| Novidade                            | Para que serve                                                                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Páginas**                         | O saque de coleta. Três páginas restauram uma passagem da crônica na mesa do arquivista. Limite de 8 na bolsa                                                         |
| **Crônica apagada**                 | Na tela da Crônica, algumas linhas das regiões anteriores aparecem em branco enquanto você está nas Ruínas. É só visual: os dados continuam lá, e voltam ao restaurar |
| **Restauro**                        | Na mesa do arquivista, 3 páginas devolvem uma passagem: a cena da sua escolha, mais uma linha do que você fez de verdade (ver abaixo)                                 |
| **Lembrança**                       | Qualidade oculta, de 0 a 4. Sobe a cada passagem restaurada e em algumas escolhas. Nunca desce. O Escriba lê esse valor                                               |
| **Laço com o arquivista e com Ivo** | Cinco degraus, como os outros. Cada um só corre risco depois de duas cenas de convívio (focos 10 e 13 para o arquivista; 11 e 15 para Ivo)                            |

**A linha do que você fez.** Cada passagem restaurada fecha com uma fala do arquivista que cita o seu histórico real: _"Na
terça, você terminou 3 focos. O maior foi 'Relatório do trimestre'."_ O título vem das tarefas que você ligou aos focos e
só aparece para você. A opção fica ligada por padrão e pode ser desligada nas configurações da Aventura. Desligada, a fala
cita só os números. Nunca cita tarefa que você apagou ou arquivou.

**Economia.** A bolsa leva até 8 páginas e continua levando 6 ervas.

| Ganho por foco | Páginas | Ervas |
| -------------- | ------: | ----: |
| Coleta         |  2 ou 3 |     0 |
| Caça           |  0 ou 1 |     1 |

Custos: restaurar uma passagem, 3 páginas; alimentar o Livro Faminto, 2; reescrever um nome na parede, 1. A lamparina
continua custando 3 ervas. Nenhuma escolha fica travada por falta de recurso: a versão sem custo existe, só é menos generosa.

## Ato 1: Chamado

**Foco 1 — O pátio sem rostos** (gargalo de abertura)

> Na mesa do Saguão, o mapa ganhou um pátio de colunas caídas, desenhado a carvão. Em cada coluna, uma estátua sem rosto.
> Pip passa o dedo por cima e a ponta fica preta. "Alguém raspou um nome aqui", ele diz, baixo. "Com muito cuidado."
> Brasa já está na porta, de rabo em pé.

- Com `fitas-soltas`: Pip levanta o caderno. _"Eu soltei três anos de bilhetes. Agora quero ler um que ninguém escreveu."_
- Com `promessa`: Korga amarra a fita no pulso e a aperta. _"Ele vai ouvir de mim."_
- Com `nome-lio` ou `fita-de-lio`: o mapa tem, em letra pequena, um L bem riscado ao lado do pátio.
- Com `livro-queimado`: um bilhete de Gloin: _"Se tiver um arquivista lá, peça desculpa por mim. Queimei uma página."_

**Foco 2 — A entrada do Coro**

> Um pátio de pedra rachada, colunas caídas e hera. As estátuas têm corpo, manto e mãos, e nenhuma tem rosto. Ao fundo, um
> pórtico de pedra, com letras gravadas por toda a volta, quase todas apagadas.

Com `nome-lio` ou `fita-de-lio`, Brasa para diante de uma estátua do lado, pequena, de manto de aprendiz. Ela parece
diferente das outras. É a porta do Achado **A Estátua com Rosto**, abaixo, e não custa lamparina. Sem as marcas, a estátua
só aparece com a lamparina acesa.

**Foco 3 — O pórtico dos nomes** (decisão 1: dizer um nome)

> Uma voz sem boca sai do pórtico, calma e cansada: _"Diga um nome, e eu me lembro dele. Diga outro, e eu esqueço o
> primeiro."_

| Escolha                                          | Agora                                                                              | Efeito                      | Depois                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------- |
| Dizer "Aldren"                                   | O pórtico se abre devagar. A voz: _"Esse eu guardei. Ninguém o chamou de volta."_  | Eco de Aldren +             | O pórtico lembra dele no foco 29                                      |
| Dizer "Lio" (só com `nome-lio` ou `fita-de-lio`) | O pórtico treme e abre de uma vez. Uma luz atravessa o pátio até a estátua pequena | Lembrança +1; laço de Pip + | A estátua do foco 2 acende sozinha, e você a reconhece antes de todos |
| Dizer o nome de um companheiro                   | Ele se abre. O companheiro olha para você, sem saber o que dizer                   | laço dele +                 | Nenhum                                                                |
| Pular: **Pip decide**                            | Pip escreve um nome no ar com a pena e o pórtico se abre. Ele não diz qual         | nenhum                      | Pip guarda um segredo, e conta no foco 15                             |

Sem aviso "vai se lembrar disso": a consequência é a luz da estátua, não uma marca.

**Foco 4 — Acampamento** (espaço S1: padrão e alternativas R1 e R2)

> A fogueira cabe entre duas colunas caídas. Brasa se enrola numa mão de pedra. Bram olha para cima: "Dizem que este
> coro cantava a guilda inteira. Eu só ouço o vento."

Sem decisão.

**Foco 5 — Os copistas** (espaço S2: padrão e alternativas R3 e R4)

> No fim do pátio, uma fileira de Livros Famintos copia páginas sozinhos, e cada cópia sai um pouco diferente. Quando um
> acaba, rasga a original e a engole.

Sem decisão. Com `livro-queimado`, Gloin desvia o olhar: _"Eu faria igual."_

## Ato 2: Crise

**Foco 6 — A armadura que guarda um nome** (decisão 2)

> Uma Armadura Oca vigia uma porta baixa, de espada na mão. Quando você se aproxima, ela não ataca: segura, contra o peito
> vazio, um papel enrolado. O visor, preto por dentro, parece esperar.

| Escolha                    | Agora                                                                                                    | Marca / efeito      | Depois                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------- |
| Dar uma página para o elmo | Gasta 1 página. A armadura se ajoelha e o visor acende, quente. O papel tem um nome que você não conhece | `armadura-lembrada` | No chefe, as armaduras ocas ficam de lado. No Salão Vazio, o Cavaleiro hesita ao vê-la |
| Derrubá-la                 | A luta vem da sua tarefa. O papel se desfaz em cinza                                                     | nenhuma             | Saque maior. Nada depois                                                               |
| Pular: **Gloin decide**    | Gloin pega o papel com cuidado, o lê, e o devolve ao peito dela. Ela não se mexe mais                    | `armadura-lembrada` | Como a primeira, sem gastar página                                                     |

Aviso "a armadura vai se lembrar disso" na primeira (retorno garantido: chefe e Salão Vazio).

**Foco 7 — Pausa** (espaço S3: padrão e alternativas R5 e R6)

> Uma estante sem livros, com uma única lombada: _"Crônicas II"_. Não há tomo I. Pip a vira, a abre, e sorri sem querer.
> "Desenhos. Alguém desenhava cada missão em vez de escrevê-la."

Sem decisão.

**Foco 8 — O saguão de leitura** (espaço S4: padrão e alternativas R7 e R8)

> Um salão de mesas tombadas, com papéis presos por pedras. Em cada papel, uma linha riscada, e em cada riscado, outra
> linha por cima. Quem corrigiu nunca terminou.

Com a lamparina acesa, a cena também mostra o caminho até o órgão quebrado, onde mora o Achado **A Partitura do Coro**.
Sem decisão.

**Foco 9 — O Livro Faminto** (decisão 3)

> Um livro enorme, de boca aberta, come as próprias páginas, uma a uma. Ele para quando vê você e abaixa a capa, como um
> cão faminto diante de um osso.

| Escolha                 | Agora                                                                    | Efeito                  | Depois                                             |
| ----------------------- | ------------------------------------------------------------------------ | ----------------------- | -------------------------------------------------- |
| Alimentá-lo (2 páginas) | Ele mastiga devagar e vomita uma página limpa, com um desenho            | uma passagem restaurada | O arquivista a usa no foco 10, sem custo           |
| Tirar o livro dele      | A luta vem da sua tarefa. O livro cede, rasgado                          | saque maior             | Nada depois                                        |
| Pular: **Pip decide**   | Pip lê para ele em voz alta, baixinho. O livro fecha os olhos e adormece | laço de Pip +           | Pip passa a ler à noite, e o livro dorme com Brasa |

Sem aviso "vai se lembrar disso": é uma decisão pequena, de efeito imediato.

**Foco 10 — O arquivista** (convívio 1; fixo)

> Atrás de uma pilha de estantes caídas, um homem magro de óculos remenda uma crônica com linha e agulha. Ele não levanta
> os olhos. "Se vieram ler, a biblioteca está fechada. Se vieram queimar, já queimaram."

- Com `livro-queimado`: _"Foi você quem queimou o Livro de Inspeção. Eu o conhecia. Era um livro mau, e era a única prova."_
  Laço do arquivista +, e ele passa a falar com você.
- Sem `livro-queimado`: ele oferece uma xícara de chá frio, sem dizer nada. Brasa se senta ao lado dele.

Ele mostra a mesa de restauro: _"Três páginas devolvem uma passagem. Eu não prometo que alegra."_ Sem decisão.

**Foco 11 — Ivo, na escada** (convívio 1 com Ivo; espaço S5: padrão e alternativas R9 e R10)

> Numa escadaria que não leva a lugar nenhum, um bardo de alaúde partido tira uma única nota, pára, e começa de novo.
> Sempre a mesma nota. Quando a nota acaba, ele diz, sem ouvir resposta: "Eu sei como começa. Eu nunca soube como termina."

Sem decisão.

**Foco 12 — Pausa** (espaço S6: padrão e alternativas R11 e R12)

> Bram afina o machado como quem toca um instrumento. Ivo o olha de longe e, sem querer, acompanha com a nota que ainda tem.
> Os dois param ao mesmo tempo, e fingem que nada aconteceu.

Sem decisão.

**Foco 13 — A mesa de restauro** (convívio 2 com o arquivista; espaço S7: padrão e alternativas R13 e R14)

> O arquivista abre a mesa. Páginas rasgadas, frascos de cola, uma lupa. "Escolha uma", diz. "A que mais lhe pesa."

Com 3 páginas, você pode restaurar uma passagem das regiões anteriores. Cada uma devolve a cena da sua escolha mais a
linha do que você fez de verdade, e sobe a Lembrança.

| Passagem    | O que devolve                                                               |
| ----------- | --------------------------------------------------------------------------- |
| Floresta    | A cena em que você escolheu quem salvar na ponte, e o que Bram disse depois |
| Minas       | A hora em que alguém disse "está bom" em vez de "refaça"                    |
| Pântano     | A primeira fita que você cumpriu, ou a primeira que soltou sem culpa        |
| Esta região | A estátua do foco 2, com uma linha sobre o que você já fez nas Ruínas       |

Sem decisão: restaurar é sempre opcional, e é bom usar mais de uma vez. Marca o segundo convívio do arquivista: a partir
daqui, ele pode correr risco.

**Foco 14 — O que o Coro cantava** (espaço S8: padrão e alternativas R15 e R16)

> Ivo desce do degrau e fica de pé, pela primeira vez, no meio do salão. "Esta sala ressoava", ele diz. "Cada missão
> virava uma canção. A guilda inteira cantava a que mais lhe doía."

Sem decisão.

**Foco 15 — O jantar de Ivo** (convívio 2 com Ivo; espaço S9: padrão e alternativas R17 e R18)

> Ivo divide com você um pão duro. "Eu parei de cantar na noite em que a guilda desceu a Fenda. Não por medo. Porque eu não
> sabia como a canção terminava, e uma canção sem fim é uma mentira."

Se Pip guardou o segredo do foco 3, ele o conta agora: _"Eu
disse o nome de Lio no pórtico. Não tive coragem de contar a vocês."_

A partir daqui, Ivo pode correr risco. Sem decisão.

**Foco 16 — A página arrancada** (gargalo central; decisão 4)

> O arquivista pousa a agulha. "A crônica da missão da Fenda termina em uma página que não existe", ele diz. "Eu a
> arranquei. Estava escrito ali que a guilda desceu e deixou o aprendiz para trás, e que Aldren votou por continuar." Ele
> tira a página do bolso, dobrada em quatro. "Eu só queria que ninguém tivesse que carregar isso."

Aqui está o fragmento do arco de Aldren para as Ruínas: o que a crônica contava, e que o Escriba, depois, apagou do Coro.
Ele estende a página para você.

| Escolha                        | Agora                                                                                    | Marca / efeito  | Depois                                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| Restaurar a crônica verdadeira | Ele cola a página de volta, em silêncio. Dói. O Coro inteiro ressoa por um instante      | `pagina`; Eco + | No Salão Vazio, você pode dizer o nome de Lio a Aldren. O arquivista fica mais pesado e mais inteiro |
| Deixar a versão heroica        | Ele guarda a página de novo. O Saguão ganha uma crônica gloriosa, sem a Fenda            | nenhuma         | O Saguão fica em paz. No Salão Vazio, você não tem o nome de Lio para dizer                          |
| Pular: **Pip decide**          | Pip copia a página no caderno, letra por letra, e a devolve ao arquivista sem dizer nada | `pagina`        | Como "restaurar", mas o arquivista só descobre mais tarde, e se zanga por um momento                 |

Aviso "o arquivista vai se lembrar disso" na primeira (retorno garantido: Salão Vazio).

**Foco 17 — O arquivista e Ivo vêm junto** (fixo)

> O arquivista enfia a agulha no colarinho e guarda os óculos. "Alguém precisa conferir a grafia." Ivo, ao lado, sem
> aliança com ninguém, carrega o alaúde partido nas costas, e uma nota, só uma, no bolso.

O arquivista passa a ser **decisor** (_o que protege a memória_) e Ivo também (_o final mais bonito_). Sem decisão.

## Ato 3: Transformação

**Foco 18 — Pausa** (espaço S10: padrão e alternativas R19 e R20)

> Pela primeira vez, a guilda inteira anda junto. Gloin conta os passos, Korga canta baixo uma melodia, Ivo a corrige, e
> Pip anota. Ninguém comenta.

Sem decisão.

**Foco 19 — O corredor dos nomes** (fixo)

> Um corredor cheio de nomes gravados na parede, centenas, uns por cima dos outros. Quase todos estão riscados. Ao fim, um
> espaço em branco, grande como uma porta, onde alguém raspou tudo com cuidado.

Com `nome-lio` ou `fita-de-lio`, o espaço em branco tem o contorno de uma letra: L.

**Foco 20 — O que escrever na parede** (decisão 5)

> O arquivista oferece uma faca de gravar. "Reescreva um nome. Só um. O Escriba passa por aqui toda noite."

| Escolha                                             | Agora                                                                                    | Efeito                       | Depois                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------- |
| Escrever o nome de um companheiro (1 página)        | Você grava o nome com cuidado. O companheiro fica olhando a parede, e depois você        | laço dele +, Lembrança +1    | O nome fica na parede até o fim da região                  |
| Escrever "Lio" (só com `nome-lio` ou `fita-de-lio`) | O espaço em branco recebe a letra, e a parede treme. Alguém, ao longe, tropeça no escuro | Lembrança +1, Eco +          | O Escriba sente. No chefe, ele hesita ao ouvir o nome      |
| Escrever o seu próprio nome                         | Pip: _"Ninguém escreve o próprio nome."_ Brasa se deita embaixo dele                     | Lembrança +1                 | No epílogo, o arquivista o copia na crônica, sem perguntar |
| Pular: **Bram decide**                              | Bram pega a faca e grava um nome só: o de Nara. A mão dele treme                         | laço de Bram +, Lembrança +1 | Se Nara está com você, ela lê, e não diz nada              |

**Foco 21 — Pausa** (espaço S11: padrão e alternativas R21 e R22)

> A guilda dorme encostada na parede dos nomes. Brasa, no meio, desenha com a pata um L na poeira. Ninguém o apaga.

Sem decisão.

**Foco 22 — A sala de cópia** (espaço S12: padrão e alternativas R23 e R24)

> Uma sala com mil mesas, e em cada mesa uma pena que escreve sozinha. Cada pena copia a mesma frase: _"Não foi nada."_

Sem decisão.

**Foco 23 — O sino de longe** (decisão 6, só com `sino`)

Com `sino`, em algum lugar muito longe, o sino de Orvalho toca. O som atravessa as Ruínas e as penas param, uma a uma.

> "Eu conheço esse som", diz Ivo, sem fôlego. "É de uma vila inteira acordando."

| Escolha                                 | Agora                                                                            | Marca           | Depois                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------- |
| Usar o sino agora, para passar sem luta | Os copistas ficam parados. Você atravessa a sala, e ganha tempo                  | nenhuma         | Saque normal, sem combate neste foco                                        |
| Guardar o toque para o Escriba          | Pip escreve o ritmo no caderno. Você segue em silêncio                           | `sino-guardado` | No chefe, o Escriba fica calado por um turno inteiro, e a luta é mais curta |
| Pular: **Ivo decide**                   | Ivo toca a nota que lhe sobrou, no alaúde partido. Os copistas se viram, atentos | nenhuma         | Como "usar agora", e Ivo sorri pela primeira vez                            |

Aviso "o sino vai se lembrar disso" na segunda (retorno garantido: chefe).

Sem `sino`, a sala é só uma sala silenciosa: Pip afina o ouvido e diz _"Aqui, nem o vento passa."_ Sem decisão.

**Foco 24 — Pausa** (espaço S13: padrão e alternativas R25 e R26)

> A guilda dobra um canto da biblioteca e acende uma lamparina. O arquivista cola páginas em silêncio. Ivo, pela primeira
> vez em três anos, dorme.

Sem decisão.

**Foco 25 — Os copistas atacam** (fixo)

> Os Livros Famintos, todos juntos, avançam abrindo e fechando as capas. Uma Armadura Oca, de longe, ergue a espada, e
> baixa de novo. Ela escolhe não escolher.

Com `armadura-lembrada`, a Armadura Oca fica de lado e ajuda a segurar a porta. Combate normal, vindo da sua tarefa.

**Foco 26 — A canção sem fim** (decisão 7: Ivo)

> Ivo tira o alaúde das costas e o afina com os dedos. "Se eu cantar, preciso decidir", diz. "Ou como terminou, ou como
> ainda pode terminar."

| Escolha                           | Agora                                                                                 | Marca              | Depois                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------- |
| Cantar o que aconteceu            | Ivo canta a Fenda como foi. Todos escutam. A sala fica em silêncio por um longo tempo | `cancao-verdade`   | No Salão Vazio, Ivo canta isso a Aldren. Dói, e o Eco sobe                |
| Cantar o que ainda pode acontecer | Ivo inventa um final aberto. Ninguém sabe se ele acredita                             | `cancao-esperanca` | No Salão Vazio, Ivo canta isso. Aldren hesita, e o laço com ele pesa mais |
| Pular: **Korga decide**           | Korga fala devagar: _"Cumpra a palavra dada. Cante como foi."_                        | `cancao-verdade`   | Como a primeira                                                           |

Aviso "Ivo vai se lembrar disso" nas duas primeiras (retorno garantido: Salão Vazio).

**Foco 27 — Pausa** (espaço S14: padrão e alternativas R27)

> Depois da canção, ninguém sabe o que dizer. Gloin prepara um chá. Brasa se deita sobre o alaúde.

Sem decisão.

**Foco 28 — A porta da biblioteca** (espaço S15: padrão e alternativas R28)

> Um portão de madeira, aberto ao céu. Do outro lado, estantes sem teto, e no fundo um órgão quebrado, com os tubos
> apontados para as estrelas.

Com a lamparina acesa, o foco mostra o caminho até o órgão e abre o Achado **A Partitura do Coro**. Sem decisão.

## Ato 4: Resultados

**Foco 29 — O Escriba oferece** (fixo; decisão 8)

> Um vulto longo aparece entre as estantes, de capuz vazio e pena do tamanho de uma lança. Ele não ataca. "Eu apago o que
> pesa", diz, com a voz de muita gente. "Diga o que você quer esquecer, e eu o risco por você."

Com `armadura-lembrada`, o vulto olha de lado para a armadura que ficou no portão. Com `sino-guardado`, ele toca, sem
querer, o ouvido, como quem lembra de um som.

| Escolha                             | Agora                                                                                  | Marca / efeito    | Depois                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| Recusar                             | "Eu prefiro lembrar." O Escriba hesita, e a pena treme                                 | Lembrança +1      | No chefe, a luta começa mais devagar                                                    |
| Aceitar esquecer uma escolha pesada | Uma linha da crônica fica em branco na tela, e uma folha de cima dela cai, como poeira | `esquecer-aceito` | No epílogo, o arquivista a restaura de graça, e diz só: _"Eu sabia que você ia pedir."_ |
| Pular: **O arquivista decide**      | O arquivista se põe na frente, de óculos, e diz um não longo e cheio de números        | Lembrança +1      | Como "recusar"                                                                          |

Aviso "o Escriba vai se lembrar disso" nas duas primeiras (retorno garantido: chefe e epílogo).

**Foco 30 — A biblioteca aberta ao céu** (fixo)

> As estantes sem teto vão até onde a vista alcança, e o céu entra por cima. Cada estante tem um livro aberto, com as
> páginas viradas para baixo. O Escriba caminha entre elas, e onde passa, os livros fecham.

Com a lamparina acesa, o vislumbre da decisão do chefe: _"Uma boca sem rosto, que pronuncia um nome, e se enche."_ Sem a
lamparina, é só a biblioteca. Sem decisão.

**Foco 31 — O Escriba Sem Rosto** (chefe)

O chefe é o mesmo para todos. O combate continua vindo da sua tarefa; as marcas e a Lembrança decidem como termina.

| Desfecho            | Quando                                   | O que acontece                                                                                                                                         |
| ------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| O Escriba lembra    | `pagina` e (`nome-lio` ou `fita-de-lio`) | Você diz "Lio" em voz alta. O capuz vazio se enche, devagar, de um rosto velho e cansado: o do primeiro escriba do Coro. _"Foi Aldren quem me pediu."_ |
| O Escriba cede      | Lembrança 3 ou 4, sem as marcas acima    | Ele abaixa a pena e a deixa cair. _"Eu só apaguei o que pesava."_ A luta é curta, e o vulto some em tinta                                              |
| O Escriba é vencido | Nenhum dos acima                         | A luta vem inteira da sua tarefa. Ele cai, rasgado, e a pena se parte. O Coro fica em silêncio, mas inteiro                                            |

Variantes de cena, em qualquer desfecho:

- Com `sino-guardado`: o sino toca de longe, e o Escriba fica calado por um turno inteiro.
- Com `armadura-lembrada`: a Armadura Oca ajoelha ao lado do vulto, e baixa a espada.
- Com `cancao-verdade` ou `cancao-esperanca`: Ivo canta uma estrofe, e o Escriba para para ouvir.
- Com `esquecer-aceito`: o Escriba tem uma linha da crônica na mão, em branco, e a devolve a você sem dizer nada.

**Foco 32 — O Coro cala, e recomeça** (epílogo)

- O arquivista e Ivo voltam ao Saguão. Sempre. O arquivista assume `library-reader`; Ivo, o `stair-bard`.
- Com `pagina`: a crônica verdadeira fica numa mesa do Saguão, aberta, sem moldura. Com a versão heroica, a crônica
  fica fechada, num armário, e o arquivista a olha de vez em quando.
- Com `cancao-verdade` ou `cancao-esperanca`: Ivo toca a canção inteira no Saguão, uma vez, e nunca mais.
- Com `esquecer-aceito`: o arquivista restaura a linha em branco, sem uma palavra.
- Com `fitas-soltas`: Pip acrescenta ao fim da crônica uma página dele, só com a palavra _"cumpriu"_.
- Com `badalo-devolvido`: dá para ouvir o sino de Orvalho, inteiro, no silêncio entre duas frases.
- Relíquia: **A Pena do Coro** (uma pena branca, sem tinta). Quem a segura lembra do que escreveu e do que fez.
- Gancho: o caminho segue para uma névoa que nunca se dissipa. Um salão de portas abertas, e uma única cadeira vazia.

## Achados das Ruínas

**Achado: A Estátua com Rosto** (3 focos, opcional; com `nome-lio` ou `fita-de-lio` sem custo, senão com a lamparina acesa no pátio)

> Entre as estátuas sem rosto, uma tem o manto de aprendiz, e a hera sobre o rosto é mais grossa que nas outras. Quando você
> a afasta, sob a pedra, um rosto jovem, de olhos abertos, que parece esperar alguém.

| Escolha                        | Agora                                                                          | Marca          | Depois                                                                |
| ------------------------------ | ------------------------------------------------------------------------------ | -------------- | --------------------------------------------------------------------- |
| Limpar o rosto                 | Vocês passam um foco limpando a pedra. O rosto fica nítido                     | `rosto-de-lio` | No Salão Vazio, você pode mostrá-lo a Aldren, e Bram reconhece quem é |
| Deixar como está, um marco     | Você pousa a mão no ombro da estátua e segue. O rosto continua à vista         | nenhuma        | A estátua fica no mapa, como lugar de parada                          |
| Pular: **O arquivista decide** | O arquivista limpa com cuidado, tira um desenho do rosto e o guarda na crônica | `rosto-de-lio` | Como "limpar", mas a pedra continua suja e o desenho fica com ele     |

Com `fita-de-lio`, a fita azul do Pântano cabe no pescoço da estátua, e a cena ganha uma fala de Pip.

**Achado: A Partitura do Coro** (3 focos, opcional; só com a lamparina acesa no órgão quebrado)

> Numa estante do órgão, um caderno de música amarelado, com a última pauta em branco. A tinta da penúltima ainda parece
> molhada. É a última canção do Coro, sem o final.

| Escolha                     | Agora                                                                                  | Marca              | Depois                                                      |
| --------------------------- | -------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------- |
| Dar a partitura a Ivo       | Ele a lê em silêncio e chora, sem som. Depois pega o alaúde e toca sem parar até o fim | `partitura-achada` | No Salão Vazio, Ivo canta a canção inteira. Sobe o Eco      |
| Ler a partitura em voz alta | Você lê a pauta vazia como se cantasse. Os Livros Famintos se aquietam, ouvindo        | `partitura-achada` | No Salão Vazio, você mesmo pode cantar uma estrofe a Aldren |
| Pular: **Ivo decide**       | Ivo a guarda dentro do alaúde, sem ler. _"Ainda não."_                                 | nenhuma            | A partitura fica com ele, e ele só a mostra no epílogo      |

## Pool de cenas da trilha

Quinze focos das Ruínas são **espaços de trilha**: 4, 5, 7, 8, 11, 12, 13, 14, 15, 18, 21, 22, 24, 27 e 28. A cena do roteiro
é a padrão; as 28 de baixo são alternativas, para duas campanhas nunca terem a mesma trilha.

Regras do pool:

- **Nenhuma cena cria marca.** Elas só mexem em laço e, nas da mesa do arquivista, na Lembrança. A planilha de estado não muda por causa delas.
- **Sem decisão.** Cada fala tem no máximo 2 frases.
- **Cena obrigatória vence o sorteio:** a mesa de restauro (foco 13), o segundo convívio de Ivo (foco 15) e a lamparina nos focos 8 e 28.
- A mesma cena não se repete na região.

### Foco 4: acampamento

**R1 — O silêncio do Coro** · Quando: sempre

> Bram prende a respiração e escuta. "Nem vento", diz. Brasa mia uma vez, e o eco vem, três vezes, cada vez mais devagar.

Efeito: nenhum.

**R2 — A conta dos nomes** · Quando: `nara` ou `nara-resgatada`

> Nara traça com a unha os riscos de um nome apagado. "Alguém raspou com raiva", diz. "Ou com muito cuidado."

Efeito: laço de Nara +.

### Foco 5: os copistas

**R3 — A cópia errada** · Quando: sempre

> Um Livro Faminto copia uma página e erra uma palavra. Pip a corrige com a pena, às escondidas. O livro olha para ele,
> confuso, e copia a correção.

Efeito: laço de Pip +.

**R4 — O copista que sobrou** · Quando: `fitas-soltas`

> Um livro pequeno se arrasta atrás de Pip, copiando as pegadas dele. Pip o olha, suspira e o deixa seguir.

Efeito: nenhum.

### Foco 7: pausa

**R5 — A lombada que sobrou** · Quando: sempre

> Gloin examina a encadernação de um tomo vazio. "Boa costura", diz. "Só que não há nada dentro."

Efeito: laço de Gloin +.

**R6 — O caderno de Pip e o do Coro** · Quando: `fitas-soltas` ou `promessa`

> Pip põe o caderno ao lado da crônica do Coro. A letra dele é menor, mais firme. "A deles ainda tem espaço", diz. "A minha
> está cheia."

Efeito: nenhum.

### Foco 8: o saguão de leitura

A lamparina acesa continua mostrando o caminho do Achado em qualquer variante.

**R7 — O riscado mais longo** · Quando: sempre

> Num papel, um riscado atravessa dez linhas. Ao fim, uma única palavra, com letra firme: _"Basta."_ Gloin a olha e
> reconhece o gesto. Não diz nada.

Efeito: laço de Gloin +.

**R8 — O papel preso** · Quando: sem `nome-lio` e sem `fita-de-lio`

> Uma pedra prende uma folha com um desenho de uma torre de vigia. No rodapé, em letra miúda: _"Marcar a trilha antes da
> tempestade."_ O nome de quem escreveu foi raspado.

Efeito: nenhum. É uma pista sem spoiler para Lio.

### Foco 11: Ivo, na escada

**R9 — A nota que não passa** · Quando: sempre

> Ivo toca a nota, e dessa vez Korga a canta junto, com a voz grossa e desafinada. Ivo sorri. "Mais baixo", diz. Korga
> tenta de novo.

Efeito: laço de Ivo +, laço de Korga +.

**R10 — O alaúde partido** · Quando: com `forja-apagada` ou laço de Gloin alto

> Gloin examina o alaúde sem pedir licença. "Eu poderia remendar", diz. "Mas não vou, porque ia refazer." Ivo ri alto. Foi a
> primeira vez.

Efeito: laço de Ivo +, laço de Gloin +.

### Foco 12: pausa

**R11 — A letra errada** · Quando: sempre

> Ivo escreve a letra de uma canção na parede com carvão, e erra uma palavra. Apaga com a manga. Escreve de novo. Brasa
> assina o canto com a pata.

Efeito: nenhum.

**R12 — O encarte do arquivista** · Quando: sempre

> O arquivista cola páginas num encarte com cuidado cirúrgico. "Cada uma tem lado", ele murmura. "O de fora é o que
> contam. O de dentro é o que aconteceu."

Efeito: nenhum.

### Foco 13: mesa de restauro

A mesa de restauro é obrigatória nesse foco; as alternativas só mudam a fala de abertura.

**R13 — O chá frio** · Quando: sempre

> O arquivista serve chá para todos, frio. "Se esquentasse, eu esqueceria", ele diz. "Prefiro o amargo que dura."

Efeito: laço do arquivista +.

**R14 — O óculos** · Quando: sempre

> O arquivista limpa o óculos na manga e os recoloca. "Faz três anos que não vejo ninguém direito", diz. "Preciso de
> mais uma volta de lente."

Efeito: laço do arquivista +.

### Foco 14: o que o Coro cantava

**R15 — A estrofe do Coro** · Quando: sempre

> Ivo canta uma estrofe sem palavras, e as paredes devolvem quatro vozes de volta. Ele para, com os olhos arregalados.
> "Elas estão aqui."

Efeito: laço de Ivo +.

**R16 — A mão no ombro** · Quando: `promessa`

> Korga põe a mão no ombro de Ivo, sem dizer nada. Ivo o olha. "Você também ficou por último?" Korga: "Fiquei por último
> sempre. Até hoje."

Efeito: laço de Korga +, laço de Ivo +.

### Foco 15: o jantar de Ivo

O segundo convívio de Ivo é obrigatório; as alternativas só mudam a abertura.

**R17 — O pão duro** · Quando: sempre

> Ivo mastiga devagar e conta: "Eu ensinava o Coro a cantar baixinho, para ninguém ouvir o erro. Era o melhor Coro do
> reino."

Efeito: laço de Ivo +.

**R18 — A corda partida** · Quando: sempre

> Uma corda do alaúde solta, e Ivo a deixa balançar. "Não faz mal", diz. "Eu nunca soube tocar com todas."

Efeito: laço de Ivo +.

### Foco 18: pausa

**R19 — O passo de todos** · Quando: sempre

> A guilda anda no mesmo compasso sem combinar. Gloin repara primeiro e finge que não. Brasa troca de lado para
> acompanhar.

Efeito: nenhum.

**R20 — A pergunta de Bram** · Quando: sempre

> Bram para na frente do arquivista. "Quem escreveu a primeira linha da crônica da guilda?" O arquivista sorri: "Aldren,
> numa tarde de chuva. Ele escrevia melhor do que eu."

Efeito: laço de Bram +, laço do arquivista +.

### Foco 21: pausa

**R21 — O L na poeira** · Quando: `nome-lio` ou `fita-de-lio`

> De manhã, o L de Brasa continua na poeira. Pip o copia no caderno, num canto, onde ninguém lê. Ninguém, menos você.

Efeito: laço de Pip +.

**R22 — O sono sem sonho** · Quando: sem `nome-lio` e sem `fita-de-lio`

> A guilda dorme sem sonhar. De manhã, ninguém lembra de nada. Pip anota isso no caderno, e fica olhando a página em branco.

Efeito: nenhum.

### Foco 22: a sala de cópia

**R23 — A pena que parou** · Quando: sempre

> Uma pena, só uma, para de escrever e se vira para você. Ela flutua um instante e volta ao papel, trêmula, escrevendo a
> frase com letra diferente: _"Foi alguma coisa."_

Efeito: nenhum.

**R24 — A mesa vazia** · Quando: `pagina`

> Uma mesa sem pena. Sobre ela, uma folha em branco, e o arquivista a olha demais. "Eu sentava aqui", diz. "Antes de
> arrancar a página."

Efeito: laço do arquivista +.

### Foco 24: pausa

**R25 — O livro que dorme** · Quando: depois da decisão 3, com "alimentar" ou "Pip decide"

> O Livro Faminto que você poupou dorme ao pé da lamparina. A cada respiração, uma página se vira sozinha, devagar.

Efeito: laço de Pip +.

**R26 — O que o Coro guarda** · Quando: sempre

> Gloin acha uma lamparina velha numa estante, com o pavio ainda inteiro. "Alguém deixou acesa", diz. "E se esqueceu de
> apagar."

Efeito: laço de Gloin +.

### Foco 27: pausa

**R27 — O alaúde e o gato** · Quando: sempre

> Brasa dorme sobre o alaúde. Ivo o olha por um tempo. "Eu o deixaria assim", diz. "A nota que ele faz quando respira é
> melhor que a minha."

Efeito: laço de Ivo +.

### Foco 28: a porta da biblioteca

A lamparina acesa continua abrindo o Achado em qualquer variante.

**R28 — O céu entre as estantes** · Quando: sempre

> Pela primeira vez em muitas regiões, você vê estrelas. O arquivista levanta os óculos para olhar. "Eu tinha esquecido a
> cor", diz.

Efeito: laço do arquivista +.

## Mapa de Destinos das Ruínas

O caminho que você fez fica aceso; os outros aparecem como silhuetas com uma pista:

- _"Um caminho em que o pórtico se abria para um nome só."_
- _"Um caminho em que a armadura ajoelhava."_
- _"Um caminho em que o livro dormia."_
- _"Um caminho em que a crônica verdadeira voltava ao lugar."_
- _"Um caminho em que um nome era escrito na parede."_
- _"Um caminho em que o sino calava as penas."_
- _"Um caminho em que Ivo cantava o fim como ele foi."_
- _"Um caminho em que o Escriba ganhava um rosto."_
- _"Algo que só a luz encontrava, entre as estátuas."_ (se a Estátua com Rosto não foi achada)
- _"Um caderno de música com a última pauta em branco."_ (se a Partitura do Coro não foi achada)

## Monstros da região

Os combates comuns usam os monstros já aprovados no plano do PixelLab: **Armadura Oca** e **Livro Faminto**. O chefe é o
Escriba Sem Rosto, com a túnica longa, o capuz vazio e a pena do tamanho de uma lança. O cenário do chefe é a biblioteca
aberta ao céu: estantes e órgão quebrado.

## Falas

A cena é contada como conversa, uma fala por vez, com retrato. Personagens com retrato já existente: **o arquivista** e
**Ivo**. Personagens novos de fala: **a voz do pórtico** (sem retrato, só texto) e **o Escriba** (só a voz, até o foco 31).
Cada fala tem no máximo 2 frases, e cada decisão cabe em cerca de 60 palavras.

## Regras do roteiro

- Pular nunca tira nada e não conta como escolha sua. Quem decide é Brasa, Bram, Gloin, Korga, Pip, Nara (se presente) e, a
  partir do foco 17, o arquivista ou Ivo.
- A crônica na tela só _parece_ apagada. Os dados continuam intactos, e a região nunca perde progresso real.
- Restaurar uma passagem é sempre opcional, e a Lembrança nunca desce.
- Metade das pausas não tem decisão.
- O arquivista e Ivo não são perdidos em nenhuma rota. A única variação é o quanto falam e o que fica escrito no Saguão.
- Nenhum aviso "vai se lembrar" sem cena futura que o cumpra (ver planilha de estado).
- A linha "do que você fez de verdade" só aparece com a opção ligada, só para você, e nunca cita tarefa apagada ou arquivada.
- O dado é um d20 rolado no servidor; a tela mostra o número. Com a lamparina, mostra também a dificuldade.

## O que muda no código

| Hoje (Floresta, Minas e Pântano)           | Para as Ruínas                                                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recursos: ervas, minério e junco           | **Páginas**, com limite de 8                                                                                                                                        |
| Sem estado visual da crônica               | **Crônica apagada**: flag por linha, só de exibição, ligada ao progresso da região e desfeita ao restaurar                                                          |
| Qualidades: Vigília, Bastante e Palavra    | Acrescenta **Lembrança** (0 a 4, nunca desce)                                                                                                                       |
| `bonds: { bram, nara, gloin, korga, pip }` | Acrescenta `arquivista` e `ivo`                                                                                                                                     |
| `skip.decider` até Pip e Korga             | Acrescenta `arquivista` (_protege a memória_) e `ivo` (_o final mais bonito_)                                                                                       |
| Marcas das regiões anteriores              | Novas: `armadura-lembrada`, `pagina` (já na planilha), `sino-guardado`, `cancao-verdade`, `cancao-esperanca`, `esquecer-aceito`, `rosto-de-lio`, `partitura-achada` |
| Sem leitura do histórico real              | A linha "do que você fez" lê as tarefas ligadas aos focos, com opção de desligar e só para o próprio usuário                                                        |
| `bossOutcome` de Morga                     | `bossOutcome` do Escriba: lembra, cede ou vencido, calculado por `pagina`, `nome-lio`, `fita-de-lio` e pela Lembrança                                               |
| Região abre pelo nível 10                  | Abre pelo nível 20 **ou** ao terminar o Pântano                                                                                                                     |
| Relíquia por região                        | **A Pena do Coro**                                                                                                                                                  |

## Em aberto

- Calibrar páginas, dados, custos e a Lembrança necessária para cada desfecho do chefe por simulação.
- Decidir se a linha "do que você fez de verdade" é boa ou invasiva. Ela é o espelho da Fase 15 aplicado à Aventura, mas lê títulos de tarefas.
- Escrever o texto das passagens restauradas (4 por região anterior, uma por escolha pesada).
- Conferir no plano do PixelLab a arte nova que as Ruínas pedem: a mesa de restauro, a página rasgada, o pórtico dos nomes, o corredor
  dos nomes, a Armadura Oca ajoelhada, o Escriba com rosto, Ivo cantando e o gesto do arquivista.
- Revisar o tom do foco 16 e do foco 31 com você: são as cenas em que a região fala sobre esconder a verdade para proteger quem
  se ama.

## Implementação (19/12/2026)

Está em `Backend/src/adventure/content/ruins.content.ts`. O que ficou diferente deste rascunho:

- **Não entrou, porque pede decisão sua:** a linha do que você fez de verdade (lê títulos de tarefas e pede a opção nas
  configurações) e a crônica apagada na tela da Crônica.
- **Restauro:** virou uma decisão única no foco 13 (escolher a região), e não uma mesa que se usa várias vezes.
- **Falas:** encurtadas para caber em 2 frases cada.
- **`nome-lio`:** nenhuma região grava essa marca; valem só as condições com `fita-de-lio`.
- **Nomes no pórtico e na parede:** há dois companheiros para escolher em cada, não todos.
- **Sino (foco 23):** "passar sem luta" é só texto; o combate continua vindo da tarefa.
- **R10** depende só de `forja-apagada`, sem a condição de laço alto com Gloin.
- **Abertura:** só ao terminar o Pântano (o "ou nível 20" não entrou).
- **Ainda não feito:** o Mapa de Destinos das Ruínas e o Eco de Aldren.
- **Números:** páginas, dados, custos e Lembrança são os deste rascunho, sem simulação.
