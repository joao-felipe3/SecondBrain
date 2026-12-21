# Aventura, região 3: o Pântano das Promessas (rascunho v1)

Escrito em 19/12/2026, depois das Minas. Segue o [arco da campanha](../FASE-10-AVENTURA-CAMPANHA.md) e usa as marcas plantadas
na [Floresta](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md) e nas [Minas](FASE-10-AVENTURA-ROTEIRO-MINAS.md). É um rascunho para
você aprovar: nada daqui está no código, e os números (junco, dados, custos) precisam ser calibrados por simulação.

## Em uma frase

Um pântano onde cada promessa vira uma fita, e uma bruxa que guarda todas as que ninguém cumpriu. A região fala de
**prometer mais do que cabe**: o jogo recompensa prometer pouco e terminar, nunca prometer muito.

## Estrutura

| Item              | Valor                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Nível de abertura | 10, ou ao terminar as Minas                                                                                                     |
| Focos             | 28, mais 5 dos Achados (opcionais)                                                                                              |
| Gargalos escritos | Foco 1 (abertura), foco 14 (a verdade de Korga) e foco 27 (Morga)                                                               |
| Trilha            | 12 dos 28 focos são espaços sorteados por pré-requisito (_storylets_), com 22 cenas alternativas; os outros 16 são fixos        |
| Decisões          | 8 (a 5 só existe sem a marca `nara`), mais 2 nos Achados                                                                        |
| Quem volta        | **Korga** (o orc) e **Pip** (o pequeno encapuzado). Nara também, se a marca `nara` não existir                                  |
| Quem acompanha    | Brasa, Bram, Gloin e, se `nara`, Nara                                                                                           |
| Chefe             | Morga, a Bruxa do Lodo                                                                                                          |
| Regra de ouro     | Prometer é sempre opcional, e nunca prometer nada é um caminho completo. Quebrar uma promessa nunca tira marca, laço ou recurso |

## O que é novo em relação às Minas

| Novidade                 | Para que serve                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fitas**                | Em algumas decisões você pode _prometer_. Cada promessa vira uma fita no seu pulso, com um ganho agora e uma cena de cumprimento depois                             |
| **Limite de 3 fitas**    | O pulso só leva 3. Para prometer uma quarta, Pip desata uma das antigas, sem custo. É a mecânica da região: prometer mais do que cabe tem de passar por uma escolha |
| **Palavra**              | Qualidade oculta, de 0 a 4, que sobe cada vez que você cumpre uma fita. Nunca desce. Morga lê esse valor                                                            |
| **Fita solta**           | Uma fita que você não cumpriu. Não pune: só muda uma fala do sapo, de Pip e de Morga                                                                                |
| **Laço com Korga e Pip** | Cinco degraus, como os dos outros. Cada um só corre risco depois de duas cenas de convívio (focos 10 e 11 para Korga; 11 e 15 para Pip)                             |
| **Junco**                | O saque de coleta. Paga o pedágio, a balsa e algumas decisões                                                                                                       |

**Economia.** A bolsa leva até 8 juncos e continua levando 6 ervas.

| Ganho por foco |  Junco | Ervas |
| -------------- | -----: | ----: |
| Coleta         | 2 ou 3 |     0 |
| Caça           | 0 ou 1 |     1 |

Custos: o pedágio do sapo, 2 juncos; a balsa de Morga, 3; a lamparina continua custando 3 ervas. Como nas outras
regiões, nenhuma escolha fica travada por falta de recurso: a versão sem custo existe, só é menos generosa.

**Como uma fita funciona.** Prometer dá um ganho maior na hora (+2 juncos, por exemplo) em troca de uma cena de
cumprimento mais adiante. Se a cena sair e você a cumprir, a Palavra sobe. Se você pular a cena ou nunca a ativar, a
fita fica solta, sem aviso, sem perda e sem culpa. Quem promete pouco e cumpre termina com Palavra 3 ou 4. Quem promete
tudo e solta tudo termina com Palavra 0, e a região também fecha.

## Ato 1: Chamado

**Foco 1 — O bilhete molhado** (gargalo de abertura)

> Na mesa do Saguão, o mapa tem um desenho novo: uma passarela torta sobre água escura, com uma fita amarrada na ponta.
> Brasa cheira o desenho e espirra. Gloin, em silêncio, empurra para você um papel dobrado em quatro. "Estava no bolso da
> bigorna. Eu nunca soube de quem."

O papel é um bilhete molhado, escrito à pressa: _"Entreguei. Prometo. — Kor"_. Está rasgado no resto.

- Com `tome`: Tomé chega correndo ao Saguão, ofegante. _"Nunca me esqueci do que você fez. Os sapos do Pântano estão com a
  passarela. Eu levo vocês até a entrada."_
- Sem `tome`: o bilhete chega sozinho, pela janela, boiando numa poça de água escura. Ninguém sabe como.
- Sem `nara`: no verso, a tinta é de outra mão: _"Uma batedora de lenço vermelho passou por aqui, ao lado de um cavaleiro."_
- Com `badalo-devolvido`: Agda deixa um recado na mesa: _"O sino toca inteiro. Mas toca de longe, como se alguém ainda
  não quisesse ouvir."_

**Foco 2 — O portão dos bilhetes**

> Uma passarela de tábuas, sobre água escura, com lanternas fracas e juncos altos. Na entrada, um sapo gordo de pé,
> apoiado numa lança de junco, com um colar de bilhetes molhados no pescoço. "Ninguém passa sem prometer", ele diz.

| Se você tem      | O que acontece                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `tome`           | Tomé reconhece o sapo e o cumprimenta pelo nome. _"É o Bartô. Só gosta de ser ouvido."_        |
| `fiapo`          | Fiapo, de longe, assobia para o sapo. Ele dá de ombros: _"Amigo de goblin passa."_ Sem decisão |
| nenhuma das duas | Gloin examina a lança. _"Junco bom. Quem faz isso tem tempo."_ O sapo estufa o peito           |

Com `fiapo`, o pedágio é dispensado e o foco 3 vira uma cena curta sem decisão.

**Foco 3 — O pedágio** (decisão 1: prometer grande, prometer pouco ou pagar)

> "Uma promessa ou dois juncos", diz o sapo, abrindo o colar. "Eu anoto. Eu sempre anoto."

| Escolha                                                   | Agora                                                           | Fita / marca          | Depois                                                                                |
| --------------------------------------------------------- | --------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------- |
| Prometer grande: "Volto com tudo o que o pântano precisa" | Ele fica encantado. +3 juncos, e você ganha uma fita grande     | `fita-sapo`           | No foco 7 ele cobra: _"Cadê tudo?"_ Cumprir é uma cena longa; soltar é uma cena curta |
| Prometer pouco: "Devolvo o bilhete que você me der"       | Ele anota e desconfia. +1 junco, e uma fita pequena             | `fita-sapo` (pequena) | No foco 7 ele entrega um bilhete simples. Cumprir é uma cena curta                    |
| Pagar 2 juncos                                            | Ele conta duas vezes, e rasga o bilhete                         | nenhuma               | Nada depois; o sapo fica sem anotar nada, e vai ficar rabugento                       |
| Pular: **Gloin decide**                                   | Gloin paga os 2 juncos sem uma palavra e olha para o outro lado | nenhuma               | Como "pagar"                                                                          |

Aviso "o sapo vai se lembrar disso" nas duas primeiras (retorno garantido: foco 7 e o chefe).

**Foco 4 — Acampamento** (espaço S1: padrão e alternativas P1 a P3)

> Brasa dorme no colo de Gloin, e a lamparina de Bram brilha na água. Uma gota cai da árvore, e o mundo para por um
> segundo. "Aqui até o silêncio tem dono", diz Bram.

Sem decisão.

## Ato 2: Crise

**Foco 5 — O fogo-fátuo** (decisão 2: seguir ou verificar)

> Uma chama azul flutua à beira da passarela, e tem rosto: olhos tristes, boca pequena. "Sei um atalho", ela sussurra. "Mas
> alguém tem de me seguir até o fim, e eu nunca terminei nenhuma caminhada."

Com a lamparina acesa, a chama muda de cor e a dificuldade aparece.

| Escolha                                    | Agora                                                                                        | Fita / marca    | Depois                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------- |
| Seguir, prometendo ir até o fim            | A chama acende os juncos e abre uma passagem. +2 juncos e um atalho (um foco curto a menos)  | `chama-seguida` | No foco 20 você a leva até onde ela queria chegar. Cumprir sobe a Palavra |
| Pedir que prove o atalho (dado: 9 ou mais) | Passou: ela mostra o caminho sem pedir nada. Falhou: você segue pela passarela, mais devagar | nenhuma         | Nada depois                                                               |
| Ignorar e seguir pela passarela            | Segue a passarela, sem atalho                                                                | nenhuma         | A chama some, e Bram diz: _"Ela estava sozinha."_                         |
| Pular: **Pip decide**                      | **Brasa decide** e segue a chama para dentro dos juncos                                      | `chama-seguida` | Como "seguir", sem a fita                                                 |

Korga e Pip só decidem por você a partir do foco 16. Até lá, quem decide é Brasa, Bram, Gloin ou Nara.

**Foco 6 — A passarela** (espaço S2: padrão e alternativas P4 e P5)

> A passarela atravessa um trecho em que as tábuas têm nomes pintados, cada uma de uma cor. "Cada tábua é uma promessa que
> alguém cumpriu", diz Gloin, passando o dedo. "As que sumiram, não."

Sem decisão.

**Foco 7 — O sapo cobra** (espaço S3: cobrança da decisão 1; alternativas P6 e P7 na seção do pool)

Com `fita-sapo`, esta cena tem prioridade sobre o sorteio:

> O sapo reaparece de outro lado da água, de lança em punho e colar aberto. "Prometeu voltar com tudo", ele diz. "Cadê?"

| Escolha                | Agora                                                                          | Efeito     |
| ---------------------- | ------------------------------------------------------------------------------ | ---------- |
| Cumprir (fita grande)  | Um contrato longo: 2 focos de coleta no brejo. O sapo guarda o bilhete e sorri | Palavra +1 |
| Cumprir (fita pequena) | Um bilhete simples entregue a uma cabana. Um foco só                           | Palavra +1 |
| Soltar a fita          | Pip, ou Gloin, desata o nó. O sapo suspira: _"Eu sabia."_ Sem custo            | nenhum     |

Sem `fita-sapo`, a cena é uma alternativa de trilha (P6 ou P7), que está no pool abaixo, no foco 7.

**Foco 8 — A emboscada** (decisão 3: emboscar, negociar ou desviar)

> Os sapos de Morga montaram uma emboscada na passarela, atrás de um trecho de juncos altos. Eles não querem lutar: só
> cumprir a ordem de recolher qualquer um que passe sem fita.

- Com `tome`: Tomé chegou antes. _"Eu vi eles armarem. Atrás da terceira lanterna."_ A decisão ganha uma opção a mais: **desviar**,
  sem dado.
- Sem `tome`: você só os vê quando a lança passa rente à orelha de Brasa.

| Escolha                    | Agora                                                                                          | Marca                 | Depois                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------- |
| Negociar (dado: 9 ou mais) | Falar com os sapos. Passou: eles baixam as lanças, e um deles conta onde Morga guarda as fitas | `emboscada-negociada` | No chefe, os sapos ficam em fila atrás de você, sem atacar |
| Surpreender os sapos       | Você chega primeiro. A luta é curta, e o saque vem maior                                       | nenhuma               | No chefe, os sapos vêm de lança em riste                   |
| Desviar (só com `tome`)    | Tomé guia por um caminho lateral. Perde um foco de saque, ganha uma conversa com Tomé          | nenhuma               | Tomé volta ao Orvalho com um recado seu                    |
| Pular: **Bram decide**     | Bram abaixa a lança de um sapo com a mão e fala devagar. Eles o ouvem                          | `emboscada-negociada` | Como "negociar"                                            |

Aviso "os sapos vão se lembrar disso" nas duas primeiras (retorno garantido: chefe).

**Foco 9 — Pausa** (espaço S4: padrão e alternativas P8 e P9)

> Você espreme a água de uma meia. Brasa a cheira, desiste. Bram tira as botas. "Anão não gosta de pé molhado", ele diz,
> e então se corrige: "Anão não gosta de promessa sem terra firme."

Sem decisão.

## Ato 3: Transformação

**Foco 10 — A cabana de Korga** (convívio 1 com Korga; fixo)

> Uma cabana sobre palafitas, cheia de bilhetes presos nas paredes com pregos. Um orc enorme, de ombros caídos, afia uma
> lança que ninguém usa. Ele não olha para você. Olha para o fogo. "Eu tinha uma coisa para dizer a alguém", ele diz.
> "Esqueci a quem."

Brasa pula no colo dele. Korga, de olhos úmidos, coça o gato atrás da orelha e não reclama.
Sem decisão. Com `nara`, Nara senta no chão ao lado dele sem dizer nada.

**Foco 11 — O pequeno encapuzado** (convívio 1 com Pip, e 2 com Korga; espaço S5: padrão e alternativas P10 e P11)

> Num canto da cabana, um pequeno encapuzado escreve num caderno de capa de couro. Parece não ouvir nada. Quando você chega
> perto, a pena para no ar. "Eu não sou aquele que você procura", ele diz. "Eu só anoto."

Pip fala baixo, com medo de quem o ouve e esperto o bastante para se esconder. A partir daqui, ele pode decidir por você.
Sem decisão.

**Foco 12 — O caderno de Pip** (fixo)

> O caderno de Pip está cheio de linhas riscadas. Em quase todas, uma única palavra: _"prometo"_. Embaixo, outra letra, mais
> firme: _"cumpriu"_ ou _"soltou"_. A coluna de _"cumpriu"_ é bem mais curta.
> "Eu anoto tudo", diz Pip. "Mas não posso decidir nada. Fiz um trato, e agora o trato decide por mim."

Se você tem fitas no pulso, Pip as lê em voz alta, sem julgar. Se tem fitas soltas, ele só as anota, e muda de assunto.
Sem decisão.

**Foco 13 — Pausa** (espaço S6: padrão e alternativas P12 e P13)

> A chuva começa de repente, e a cabana vira o único lugar seco por quilômetros. Todos se apertam. Ninguém fala. Pip
> escreve, Korga afia, Bram conta as goteiras.

Sem decisão.

**Foco 14 — O que Korga quebrou** (gargalo central; decisão 4)

> "A guilda tinha uma promessa", diz Korga. "Ninguém fica para trás. Foi a primeira coisa que Aldren nos ensinou." Ele
> larga a lança. "Na descida da Fenda, a tempestade veio, e eu corri. Pip estava atrás. Eu o ouvi chamar. Eu não parei."
> Pip, de longe, sem levantar os olhos: "Eu cheguei sozinho. Morga estava esperando com uma fita. Prometi guardar os
> bilhetes dela para que ela deixasse Korga em paz."

Aqui está o fragmento do arco de Aldren para o Pântano: a promessa que a guilda fez e quebrou. Morga guarda a fita de
Korga, e Pip paga com anos de trabalho. Como você responde?

| Escolha                  | Agora                                                           | Laço Korga | Laço Pip | Depois                                                     |
| ------------------------ | --------------------------------------------------------------- | ---------- | -------- | ---------------------------------------------------------- |
| "Todo mundo corre"       | Korga fecha os olhos. _"Eu devia ter ficado."_                  | sobe       | igual    | Ele fica mais leve, e menos honesto consigo                |
| "Você ouviu e não parou" | Ele assente. Pip levanta a cabeça pela primeira vez             | sobe, mais | sobe     | Sobe o Eco de Aldren; Korga pesa mais, e fica mais inteiro |
| Pular: **Brasa decide**  | Brasa pula no colo de Pip e se aninha. Korga vê, e fala sozinho | sobe pouco | sobe     | Korga vem, calado                                          |

Aviso "Korga vai se lembrar disso" na segunda escolha (retorno garantido: decisão 7).

**Foco 15 — O jantar na cabana** (convívio 2 com Pip; espaço S7: padrão e alternativas P14 e P15)

> Korga divide uma sopa de junco. Pip come encolhido num canto, sem tirar o capuz. Pela primeira vez, ele fala sem ser
> perguntado: "Eu tinha medo de você, Korga. Hoje eu tenho medo por você."

A partir daqui, Korga e Pip podem correr risco. Sem decisão.

**Foco 16 — Korga e Pip vêm junto** (fixo)

> Korga pendura a lança nas costas. Pip fecha o caderno e o prende no cinto. "Eu só vou como cronista", ele avisa. "Se
> precisar de coragem, procure outro."
> Brasa o aprova, subindo no capuz.

Korga passa a ser **decisor** (_cumpre a palavra dada_) e Pip também (_o caminho escondido_). Sem decisão.

**Foco 17 — O cavaleiro na margem** (decisão 5, só sem `nara`; com `nara`, cena sem decisão)

> Do outro lado da água, na margem, um cavaleiro de armadura parado como estátua. Ao lado dele, sentada na lama, uma
> batedora de lenço vermelho. O lenço, agora, é cinza.

Com a lamparina acesa: _"Ela está ali há tempo demais. A lama já sobe pelas botas."_

**Sem `nara`**: você chega à margem. Nara não se mexe. _"Ele pediu que eu esperasse"_, diz, sem olhar. _"Prometi."_ Pip lê, baixo:
a fita dela está no cajado de Morga.

| Escolha                               | Agora                                                                                    | Marca / fita            | Depois                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------- |
| Prometer que volta por ela (uma fita) | Nara aceita sair, mas vai ficar esperando uma fita sua                                   | `nara-resgatada` + fita | No foco 20 ou no chefe você cumpre. Cumprir sobe a Palavra e o laço |
| Ficar ao lado dela, sem prometer nada | Passam um foco juntos, em silêncio. Ela se levanta sozinha                               | `nara-resgatada`        | Nara vem, mas o laço sobe mais devagar                              |
| Pular: **Bram decide**                | Bram vai até a margem, tira o lenço cinza dela e o lava na água. Ela olha para ele, e ri | `nara-resgatada`        | Como "ficar ao lado", e o laço de Bram sobe                         |

Aviso "Nara vai se lembrar disso" na primeira. Sem `nara-resgatada`, você deixa Nara, e Bram continua sem notícia dela:
Nara só reaparece depois, no Salão Vazio, onde ainda dá para trazê-la de volta (Final B, cadeira vazia).

**Com `nara`**: Nara reconhece a armadura e fica de pé, sem se mexer. _"Eu o vi em outro lugar. Ele perguntava se alguém
ainda procurava por nós."_ Ela dá um passo, e não passa da margem. O cavaleiro não se mexe. Efeito: Eco de Aldren +,
e Nara passa a falar dele com menos medo. Sem decisão.

**Foco 18 — Pausa** (espaço S8: padrão e alternativas P16 e P17)

> Nara, Korga e Bram dividem o mesmo toco. Ninguém fala de Aldren. Todos, de um jeito ou de outro, pensam nele.

Sem decisão.

**Foco 19 — As fitas penduradas** (fixo)

> A ilha de Morga aparece no fim de uma ponte de cordas. Na beira da água, centenas de fitas penduradas em galhos, de todas
> as cores, todas amarradas em nós frouxos, ao vento. Cada uma é uma promessa. Algumas têm nomes. Muitas, não.

Se você tem fitas soltas, algumas delas já estão ali, penduradas, com o seu nome. Pip as desvia com o pé, sem dizer nada.
Se tem fitas cumpridas, o galho onde elas estariam está vazio.

## Achados do Pântano

**Achado: A Fita de Lio** (3 focos, opcional; só com a lamparina acesa entre as fitas)

> Uma fita azul, mais velha que as outras, presa num galho baixo. Com a luz, aparecem as letras: _"Volto para buscar você.
> — Aldren"_. Embaixo, um nome que alguém tentou arrancar e não conseguiu: LIO.

| Escolha               | Agora                                                                         | Marca         | Depois                                                                             |
| --------------------- | ----------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------- |
| Levar a fita          | Você a leva no bolso, sem contar a ninguém                                    | `fita-de-lio` | Nas Ruínas, você a reconhece na Estátua com Rosto. No Salão Vazio, mostra a Aldren |
| Mostrar a Korga       | Korga a segura em silêncio. _"Ele prometeu. Eu prometi. Nós dois quebramos."_ | `fita-de-lio` | Laço de Korga sobe. No Salão Vazio, Korga cobra pelo que a fita diz                |
| Pular: **Pip decide** | Pip copia a fita no caderno, letra por letra, e a deixa no galho              | `fita-de-lio` | Como "levar", mas sem a fita original; só a cópia                                  |

**Achado: O Barqueiro** (2 focos, opcional; só com o rumor de um contrato de Orvalho)

> Um barqueiro de capuz leva promessas para o outro lado da água, uma por viagem, em caixinhas de madeira. Quando você
> pergunta, ele mostra uma: _"Para Bram, de Nara. Três anos atrás. Ele nunca veio buscar."_

| Escolha                        | Agora                                                                                | Marca            | Depois                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------ | ---------------- | --------------------------------------------------------------- |
| Entregar a carta a Bram agora  | Bram lê. Ele fica um tempo sem dizer nada. Depois dobra o papel e o guarda no peito  | `carta-entregue` | Laço de Bram sobe. No Salão Vazio, Bram sabe o que dizer a Nara |
| Guardar para entregar com Nara | Você guarda a caixinha. Só dá para entregar quando `nara-resgatada` ou `nara` existe | nenhuma          | A cena de entrega acontece no foco 25, com Nara presente        |
| Pular: **Brasa decide**        | Brasa abre a caixinha com os dentes e leva a carta direto a Bram                     | `carta-entregue` | Como "entregar agora"                                           |

Com `nara`, Nara está na cena: _"Eu escrevi, e não mandei. Ele só mandou porque alguém lhe deu coragem."_ Ela entrega a
carta em pessoa, e o resultado é o mesmo.

## Ato 4: Resultados

**Foco 20 — O que você prometeu** (espaço S9: cobrança das fitas ativas)

Qualquer fita ativa tem prioridade sobre o sorteio, uma por vez:

| Fita            | Cena                                                                                                       | Efeito                        |
| --------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `chama-seguida` | Você leva o fogo-fátuo até uma clareira cercada de juncos. _"Só queria ver o céu."_ Ele se apaga, sorrindo | Palavra +1                    |
| Fita de Nara    | Você volta por Nara no tempo certo e a leva ao Saguão em segurança, em meio ao pântano                     | Palavra +1; laço de Nara sobe |
| Nenhuma fita    | Uma pausa curta: Gloin mostra uma ferramenta que fez em segredo                                            | laço de Gloin +               |

Fita solta é só desatada, sem cena e sem custo.

**Foco 21 — Pausa antes da ilha** (espaço S10: padrão e alternativas P18 e P19)

> A ponte de cordas balança de leve. Ninguém quer ser o primeiro. Korga pigarreia, Pip abre o caderno, Bram olha para cima.
> Brasa entra na ponte, e a escolha está feita.

Sem decisão.

**Foco 22 — A balsa de Morga** (decisão 6: Pip e o medo)

> A ponte termina numa balsa pequena, com uma lanterna fraca. Pip para na beira da água. "Ela me conhece", ele diz. "Se eu
> entrar, ela vai se lembrar do trato."

| Escolha                     | Agora                                                                                        | Laço Pip   | Depois                                                |
| --------------------------- | -------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------- |
| Deixar Pip esperar na balsa | Ele agradece, e fica de sentinela. Você enfrenta Morga sem o caderno dele                    | sobe       | Pip fica do lado de fora, e perde uma cena no chefe   |
| Pedir que venha             | Pip hesita. Segura a mão de Korga e entra. Gasta 3 juncos na balsa (ou você rema, sem custo) | sobe mais  | Pip vê Morga de frente. É a cena mais dura do Pântano |
| Pular: **Pip decide**       | Pip chega pelo caminho escondido, atrás da cabana, e espera lá. Nenhum custo                 | sobe pouco | Como "pedir que venha", mas ele aparece na hora certa |

Aviso "Pip vai se lembrar disso" nas duas primeiras (retorno garantido: decisão 7).

**Foco 23 — A beira da ilha** (espaço S11: padrão e alternativas P20 e P21; mantém o vislumbre)

> A ilha tem uma cabana torta, um caldeirão sem fogo e uma árvore cheia de fitas até onde a vista alcança.

Com a lamparina acesa, o vislumbre da decisão 7: _"Uma fita só, pendurada num cajado. Duas mãos em volta dela, uma grande e
uma pequena."_ Sem a lamparina, é só a ilha.
Sem decisão.

**Foco 24 — Morga e a fita de Korga** (decisão 7, a maior da região)

> Morga está sentada à porta da cabana, curvada, de chapéu de raízes, com o cajado cheio de fitas no colo. Ela não ataca.
> Olha para Korga, e para Pip, e diz, sem raiva: "Eu guardo o que ninguém cumpre. Alguém tem de guardar."
> Ela ergue uma fita grossa e escura. "Esta é a sua, orc. Você prometeu: ninguém fica para trás. Prometa outra vez, e eu a
> desfaço. E o pequeno é livre."

Aqui está o dilema de Korga.

| Escolha                                                        | Agora                                                                                                     | Marca / efeito                   | Depois                                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------- |
| Deixar Korga prometer de novo (trazer Aldren ou ficar com ele) | Korga repete a promessa, com a voz grossa. A fita de Pip se desfaz. Morga amarra uma nova no pulso do orc | `promessa`; Pip livre; fita nova | No Salão Vazio, Korga cobra de Aldren a mesma promessa. Cumprir sobe a Palavra                  |
| Quebrar o trato, e pagar o preço                               | Korga recusa. Morga fecha os olhos. _"Eu sabia."_ A fita de Pip fica, e ele vem com ela no tornozelo      | nenhuma; Pip preso a uma fita    | Pip vem, mas o laço dele fica em "Próximo", no máximo, até um contrato especial desfazer a fita |
| Pular: **Korga decide**                                        | Korga estende o pulso antes de você falar. _"Eu prometo."_                                                | `promessa`                       | Como "prometer de novo"                                                                         |

Aviso "Korga vai se lembrar disso" na primeira (retorno garantido: Salão Vazio). O preço da segunda **nunca** tira nada: só
muda quanto Pip se aproxima, e uma cena a mais no mural.

**Foco 25 — A fita de Pip** (espaço S12: consequência da decisão 7; padrão e alternativas P22)

- Com `promessa`: Pip tira o capuz pela primeira vez. _"Três anos. Eu tinha esquecido como o ar é de outra cor."_
- Sem `promessa`: Pip dobra a ponta da fita e a prende debaixo da bota. _"Não pesa. Só lembra."_
- Se você guardou a carta do Barqueiro (Achado), a entrega acontece aqui, com Nara presente.
  Sem decisão.

**Foco 26 — A porta da cabana** (fixo)

> A porta é feita de fitas trançadas. Morga atravessa, sem pressa, de cajado na mão. "Eu não quero lutar", ela diz. "Mas
> o pântano não aceita fita solta. Se eu não a guardar, ela apodrece. E um dia alguém vai querer essa fita de volta."

Prepara o chefe. Com `emboscada-negociada`, os sapos formam fila ao seu lado, desarmados.

**Foco 27 — Morga, a Bruxa do Lodo** (chefe)

O chefe é o mesmo para todos. O combate continua vindo da sua tarefa; as marcas e a Palavra decidem como termina.

| Desfecho          | Quando                                   | O que acontece                                                                                                |
| ----------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Morga cede        | Palavra 3 ou 4, ou `promessa`            | Ela olha as fitas no seu pulso e abaixa o cajado. _"Alguém cumpriu."_ A luta é curta, e acaba numa conversa   |
| Morga é derrotada | Palavra 0 a 2, sem `promessa`            | A luta vem inteira da sua tarefa. Morga cai sem rancor, e as fitas se agitam ao vento                         |
| Morga escuta      | `emboscada-negociada`, sem os dois acima | Os sapos ficam entre vocês, ela apoia o cajado no chão e não há luta. _"Se eles confiam em você, eu escuto."_ |

Variantes de cena, em qualquer desfecho:

- Com `fita-sapo` cumprida: Bartô, o sapo, entra na ilha com o bilhete na mão e o entrega a Morga, que o lê em silêncio.
- Com `emboscada-negociada`: os sapos pedem a Morga que pare. Ela hesita.
- Com `chama-seguida` cumprida: o fogo-fátuo aparece, brilhando, e pousa no cajado dela.
- Com `nara-resgatada`: Nara tira o lenço cinza e o amarra no cajado, ao lado de uma fita velha. _"Esta é minha. Pode soltar."_

**Decisão 8: as fitas de Morga** (depois do chefe)

> Morga, sem forças, olha as fitas penduradas. "Se você as soltar, ninguém mais vai lembrar", ela diz. "Se não soltar,
> alguém vai ter que guardar. Eu estou cansada."

| Escolha                | Agora                                                                                         | Marca          | Depois                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------ |
| Soltar todas as fitas  | Os nós se desatam de uma vez. As fitas voam. Algumas tinham nomes que você reconhece          | `fitas-soltas` | Morga some, aliviada. No mural, contratos de pântano trazem promessas das pessoas de volta |
| Deixar Morga guardando | Ela abaixa a cabeça. _"Obrigada."_ O pântano continua, em paz                                 | nenhuma        | No mural, Morga é uma cliente: entrega fitas a quem as quer de volta                       |
| Pular: **Pip decide**  | Pip abre o caderno e copia, nome por nome, todas as fitas. Depois pede a Morga para soltá-las | `fitas-soltas` | Como "soltar", e Pip passa a ser o cronista da guilda                                      |

**Foco 28 — O que o pântano prometeu** (epílogo)

- Korga e Pip voltam ao Saguão. Sempre. Korga assume o mural ao lado de Agda; Pip, a pena da crônica.
- Com `promessa`: Korga amarra a fita dele na mesa do mapa, ao lado do Mapa Inteiro ou da Meia Carta.
- Com `fitas-soltas`: o pântano clareia. A água fica mais rasa, e o céu aparece.
- Com `badalo-devolvido`: o sino de Orvalho toca inteiro, e dá para ouvi-lo, de longe, no meio dos juncos.
- Com `forja-apagada`: Gloin pendura o rebite na cabana de Korga, com um prego novo.
- Relíquia: **a Fita de Pip** (uma fita simples, sem nó). Quem a segura sabe quanto prometeu e quanto cumpriu.
- Gancho: nas Ruínas do Coro Mudo, um arquivista guarda uma crônica da missão da Fenda. Falta uma página.

## Pool de cenas da trilha

Doze focos do Pântano são **espaços de trilha**: 4, 6, 7, 9, 11, 13, 15, 18, 20, 21, 23 e 25. O foco 20 só cobra fitas e não
tem alternativas. A cena do roteiro é a padrão; as 22 de baixo são alternativas, para duas campanhas nunca terem a mesma
trilha.

Regras do pool:

- **Nenhuma cena cria marca.** Elas só mexem em laço e, nas de cobrança, na Palavra. A planilha de estado não muda por causa delas.
- **Sem decisão.** Cada fala tem no máximo 2 frases.
- **Cena obrigatória vence o sorteio:** a cobrança do sapo (foco 7), o vislumbre (foco 23), a carta do Barqueiro (foco 25) e o laço mínimo de Korga e Pip antes de qualquer risco.
- A mesma cena não se repete na região.

### Foco 4: acampamento

**P1 — A conta da chuva** · Quando: sempre

> Bram conta as gotas que caem na lamparina e desiste na quarta. "Em anão, é pecado contar o que não se pode terminar."
> Brasa derruba a lamparina de propósito.

Efeito: laço de Bram +.

**P2 — O lenço seco** · Quando: `nara`

> Nara torce o lenço vermelho e o pendura num galho. "Eu gosto de achar que quem sumiu volta se a gente deixar um sinal."
> Bram, sem olhar: "Eu deixei três anos."

Efeito: laço de Nara +, laço de Bram +.

**P3 — O primeiro nó** · Quando: `fita-sapo`

> Gloin olha o nó da fita no seu pulso. "Nó bonito. Quem fez?" Você diz que foi o sapo. Ele pensa. "Nó honesto não se faz
> com pressa."

Efeito: nenhum.

### Foco 6: a passarela

**P4 — A tábua sem nome** · Quando: sempre

> Entre as tábuas pintadas, uma está em branco. Gloin a testa com o pé. "Ninguém prometeu aqui. Ou prometeu e esqueceu."
> Brasa dorme em cima dela, e as pessoas desviam.

Efeito: nenhum.

**P5 — O reflexo** · Quando: sem fitas no pulso

> Na água escura, você vê o seu reflexo sem fitas, e Bram, ao lado, com a barba molhada. "Você é bom de largar mão", ele
> diz. Não sabe se é elogio.

Efeito: nenhum.

### Foco 7: cobrança alternativa (sem `fita-sapo`)

**P6 — O bilhete errado** · Quando: sem `fita-sapo`

> O sapo Bartô devolve um bilhete que você nunca escreveu. _"Foi você que prometeu isso."_ Você não prometeu. Ele
> insiste, e depois ri: _"Eu só queria ver a sua cara."_

Efeito: nenhum.

**P7 — O colar do sapo** · Quando: sem `fita-sapo`

> O sapo mostra seu colar de bilhetes, um por um. _"Promessa de ladrão. Promessa de rei. Promessa de criança."_ Ele para
> no último. _"Esta eu não consigo ler."_

Efeito: nenhum. O bilhete ilegível é a promessa de um nome que Pip consegue ler mais tarde.

### Foco 9: pausa

**P8 — A sopa de junco** · Quando: sempre

> Gloin ferve junco numa panela. Ninguém gosta. Todos comem. "Eu cozinharia melhor se me deixassem refazer", ele diz.
> Todos olham para ele ao mesmo tempo.

Efeito: laço de Gloin +.

**P9 — Os vaga-lumes** · Quando: `chama-seguida`

> Pequenas luzes azuis dançam acima da água, e uma delas se afasta das outras, voltando sempre ao mesmo galho. Brasa a
> acompanha, com os olhos arregalados.

Efeito: nenhum.

### Foco 11: o pequeno encapuzado

**P10 — A pena que parou** · Quando: sempre

> Pip anota o seu nome no caderno, e depois o risca. "Desculpe. Hábito." Ele escreve de novo, mais devagar, com letra
> mais firme.

Efeito: laço de Pip +.

**P11 — A coluna do cumpriu** · Quando: sempre

> Pip mostra a coluna de _"cumpriu"_ para Korga, sem uma palavra. Korga conta com os dedos: três. Ele fica um tempo
> parado, olhando as mãos.

Efeito: laço de Korga +.

### Foco 13: pausa

**P12 — A goteira** · Quando: sempre

> Uma goteira cai no meio da cabana, no mesmo ponto, de dois em dois segundos. Pip acompanha o ritmo com a pena. Korga, de
> repente, começa a bater a lança no chão no mesmo compasso.

Efeito: nenhum.

**P13 — O que Korga guarda** · Quando: sempre

> Korga tira de um buraco na parede uma pedra lisa e redonda, que guarda desde o dia em que perdeu Pip. "Para lembrar de
> não correr", ele diz. Pip finge não ouvir.

Efeito: laço de Korga +, laço de Pip +.

### Foco 15: o jantar na cabana

**P14 — O que Pip pede** · Quando: sempre

> "Se eu tiver de escolher uma coisa", diz Pip, "é que alguém leia o meu caderno quando eu não estiver aqui." Korga: "Eu
> leio." Pip: "Você nem sabe ler." Korga: "Aprendo."

Efeito: laço de Korga +, laço de Pip +.

**P15 — A lança de Korga** · Quando: sempre

> Korga entrega a lança a Pip. "Segure. Eu ainda não consigo largá-la." Pip a segura com as duas mãos, e quase cai para
> trás. Ele a devolve, e os dois riem pela primeira vez.

Efeito: laço de Korga +, laço de Pip +.

### Foco 18: pausa

**P16 — A distância de Nara** · Quando: `nara`

> Nara se senta um pouco afastada. "Eu prometi esperar", ela diz. "Mas ninguém me disse até quando." Bram: "Eu esperei
> você. Três anos." Nara: "Eu sei. Pip me contou."

Efeito: laço de Nara +, laço de Bram +.

**P17 — O mapa da meia** · Quando: sem `nara-resgatada` e sem `nara`

> Brasa deixa um rastro de lama no mapa, bem no lugar onde Nara estaria. Bram o limpa com a manga, devagar. "Vamos achá-la",
> ele diz, e ninguém discorda.

Efeito: laço de Bram +.

### Foco 21: pausa antes da ilha

**P18 — A corda** · Quando: sempre

> Gloin prova a corda da ponte com o martelo pequeno, e ela canta. "Boa. Quem a fez sabia terminar."
> Pip, baixo: "Foi Morga."

Efeito: laço de Gloin +.

**P19 — Três fitas** · Quando: 3 fitas ativas

> Pip olha o seu pulso, cheio. "Você leva três." Ele não diz mais nada, e muda o assunto para o tempo. Quando você dorme,
> ele acende a lamparina para o seu lado.

Efeito: laço de Pip +.

### Foco 23: a beira da ilha

O vislumbre continua valendo em qualquer uma das duas.

**P20 — A cabana** · Quando: sempre

> A cabana de Morga tem um pote de mel na janela, uma xícara lascada, uma poltrona gasta. Brasa entra pela porta e deita
> na poltrona.
> Korga, baixo: "Ela mora aqui."

Efeito: nenhum.

**P21 — A árvore das fitas** · Quando: com fitas cumpridas

> Entre as fitas penduradas na árvore, há um galho vazio, com um nó solto. Pip toca o nó. "Aqui estaria a que você cumpriu."
> Ele abre o caderno e escreve: _"cumpriu"_.

Efeito: laço de Pip +.

### Foco 25: a fita de Pip

**P22 — O aviso de Korga** · Quando: sem `promessa`

> Korga desvia o olhar. "Eu devia ter prometido." Pip: "Não." Korga: "Devia." Pip: "Ninguém devia nada. Você só teve medo
> de segurar o que prometeu." Ele sorri, sem humor. "Eu entendo."

Efeito: laço de Pip +.

## Mapa de Destinos do Pântano

O caminho que você fez fica aceso; os outros aparecem como silhuetas com uma pista:

- _"Um caminho em que o sapo anotava uma promessa grande."_
- _"Um caminho em que a chama chegava ao céu."_
- _"Um caminho em que os sapos baixavam as lanças."_
- _"Um caminho em que Korga dizia que todo mundo corre."_
- _"Um caminho em que a batedora de lenço vermelho se levantava sozinha."_
- _"Um caminho em que Pip esperava na balsa."_
- _"Um caminho em que Korga prometia de novo."_
- _"Um caminho em que as fitas voavam todas de uma vez."_
- _"Algo que só a luz encontrava, entre as fitas."_ (se a Fita de Lio não foi achada)
- _"Um barqueiro que levava uma carta há três anos."_ (se o Barqueiro não foi achado)

## Monstros da região

Os combates comuns usam os monstros já aprovados no plano do PixelLab: **Sapo Lanceiro** e **Fogo-fátuo**. O sapo Bartô é um
Sapo Lanceiro, mas pacífico no portão. O fogo-fátuo do foco 5 é o mesmo desenho, sem hostilidade. O chefe é Morga, com o
chapéu de raízes e o cajado cheio de fitas do plano. O cenário do chefe é a ilha da bruxa: caldeirão, cabana e fitas
penduradas.

## Falas

A cena é contada como conversa, uma fala por vez, com retrato. Personagens com retrato já existente: **Korga** e **Pip**.
Personagens novos de fala: **Morga** (só a voz até o foco 24), **Bartô, o sapo**, **o Barqueiro** (só no Achado) e **Tomé**,
que já existe desde a Floresta. Cada fala tem no máximo 2 frases, e cada decisão cabe em cerca de 60 palavras.

## Regras do roteiro

- Pular nunca tira nada e não conta como escolha sua. Quem decide é Brasa, Bram, Nara (se presente), Gloin, e, a partir do
  foco 16, Korga ou Pip.
- Prometer é sempre opcional. Quebrar uma promessa nunca tira marca, laço, recurso nem companheiro. O pior que acontece é
  uma fala mais fria, e a região continua inteira.
- O pulso leva 3 fitas, no máximo. Soltar uma é sempre grátis.
- A Palavra nunca desce.
- Metade das pausas não tem decisão.
- Korga e Pip não são perdidos em nenhuma rota. A única variação é o quanto Pip se aproxima e quem decide por quem.
- Nenhum aviso "vai se lembrar" sem cena futura que o cumpra (ver planilha de estado).
- O dado é um d20 rolado no servidor; a tela mostra o número. Com a lamparina, mostra também a dificuldade.

## O que muda no código

| Hoje (Floresta v2 e Minas)                  | Para o Pântano                                                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Recursos: ervas e minério                   | **Junco**, com limite de 8                                                                                                                |
| Sem compromissos no estado                  | **Fitas**: lista de até 3 promessas ativas, cada uma com a cena de cumprimento e o estado (ativa, cumprida, solta)                        |
| Qualidades: Vigília e Bastante              | Acrescenta **Palavra** (0 a 4, nunca desce)                                                                                               |
| `bonds: { bram, nara, gloin }`              | Acrescenta `korga` e `pip`                                                                                                                |
| `skip.decider` com brasa, bram, nara, gloin | Acrescenta `korga` e `pip`                                                                                                                |
| Marcas das regiões anteriores               | Novas: `fita-sapo`, `chama-seguida`, `emboscada-negociada`, `nara-resgatada`, `promessa`, `fitas-soltas`, `carta-entregue`, `fita-de-lio` |
| Decisões fixas por região                   | Uma decisão cuja opção depende do limite de fitas (Pip desata uma antes de prometer a quarta)                                             |
| `bossOutcome` de Dorn                       | `bossOutcome` de Morga: cede ou derrotada, calculado pela Palavra e por `promessa`                                                        |
| Região abre pelo nível 5                    | Abre pelo nível 10 **ou** ao terminar as Minas                                                                                            |
| Relíquia por região                         | **A Fita de Pip**                                                                                                                         |

## Em aberto

- Calibrar junco, dados, custos e o ganho de cada fita por simulação, como foi feito com as ervas.
- Escrever o texto das cenas de cumprimento mais longas (a fita grande do sapo tem 2 focos de coleta no brejo).
- Conferir no plano do PixelLab a arte nova que o Pântano pede: o sapo Bartô com colar, o Barqueiro, a caixinha de
  madeira, a fita azul de Lio, a árvore das fitas, a cabana de Morga por dentro e o ícone de junco. Korga, Pip, Morga, o
  sapo, o fogo-fátuo e a ilha já existem.
- Revisar o tom do foco 14 e do foco 24 com você: são as cenas em que a região fala sobre culpa e sobre prender alguém a um
  trato.

## Implementação (19/12/2026)

Está em `Backend/src/adventure/content/swamp.content.ts`. O que ficou diferente deste rascunho:

- **Falas:** encurtadas para caber em 2 frases cada.
- **Limite de 3 fitas:** só existem três fitas do herói (sapo, chama e Nara), então o limite nunca estoura e Pip não precisa
  desatar nenhuma.
- **Barqueiro:** os contratos de Orvalho não existem; o rumor virou uma decisão no foco 13, e o achado vem depois do 18.
- **Contratos do sapo:** a fita grande abre 2 focos extras e a pequena 1; a Palavra sobe quando eles terminam.
- **Sem "um foco a menos"** ao seguir o fogo-fátuo, e desviar com Tomé não tira saque.
- **Cena P17** fora: depois do foco 17 Nara está sempre com você.
- **Abertura:** só ao terminar as Minas (o "ou nível 10" não entrou).
- **Ainda não feito:** o Mapa de Destinos do Pântano, o Eco de Aldren, o preço de quebrar o trato no laço de Pip (teto em
  "Próximo") e os contratos do mural depois das fitas.
- **Números:** junco, dados e custos são os deste rascunho, sem simulação.
