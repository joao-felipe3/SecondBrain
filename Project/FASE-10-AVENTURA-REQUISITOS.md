# Fase 10: a Aventura (requisitos)

Fechado em 14/12/2026 e revisado em 19/12/2026 (decisões com peso, a partir da pesquisa sobre jogos de escolha). A fatia 1
está no código com o roteiro v1; o resto não. Os itens também estão no [REQUISITOS](REQUISITOS.md) (seção "Fase 10 (extensão) - Aventura"),
que é onde se marca o andamento; aqui fica a referência de design. O arco inteiro
está em [FASE-10-AVENTURA-CAMPANHA](FASE-10-AVENTURA-CAMPANHA.md).

## Visão

O app passa a ser uma campanha de fantasia medieval, como num RPG de mesa. **O trabalho real faz a aventura andar; no
foco você só assiste, na pausa você decide, e as decisões mudam a história.**

## Base teórica

PALOMINO, P. T. _Gamification of Virtual Learning Environments: A Narrative and User Experience Approach_. Tese de
doutorado, ICMC-USP, 2022. A tese trata de educação; aqui o mesmo desenho é aplicado a produtividade.

| Conceito da tese                                                                                              | Como entra na aventura                                                                |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Narrativa embutida (escrita antes) e emergente (criada pelas ações do jogador), que devem se equilibrar (3.1) | Cada região tem um enredo escrito; as suas escolhas decidem como ele acontece         |
| Narrativa como escolha livre, mas com objetivo claro                                                          | Os caminhos mudam; o objetivo (terminar o seu trabalho) nunca muda                    |
| Jornada em 4 atos: Chamado, Crise, Transformação, Resultados (4.2)                                            | Estrutura de cada região                                                              |
| Escolha explícita (_Imposed Choice_) e decisões implícitas (_Narrative / karma_)                              | Decisões no acampamento, mais o que o seu comportamento diz (constância, interrupção) |
| Sorte (_Chance_) e segunda chance (_Renovation_)                                                              | Rolagem de dado, e sempre um jeito de se recuperar                                    |
| Engajamento demais pode atrapalhar o objetivo principal                                                       | Decisões só nas pausas e em menos de um minuto                                        |

**Uma diferença de propósito:** na tese, a escolha explícita pode travar o avanço até ser feita. Aqui não: a pausa
continua sendo pausa.

## A campanha: a Guilda Caída

A sua guilda se desfez quando um dos membros a traiu e se tornou o **Cavaleiro Vazio**. Ele levantou uma névoa sobre o
reino, e os companheiros se perderam nela. Cada região vencida traz um deles de volta ao Saguão, que vai se enchendo de
vida. O Cavaleiro é o chefe final.

### A névoa

- O mapa começa coberto. As sessões de foco abrem caminho; o que foi revelado continua revelado.
- As ervas de mana alimentam a **lamparina**. É o dilema básico do acampamento: a mesma erva vira poção ou luz.
- Sem luz, você escolhe o caminho sem saber o que há nele. Com a lamparina, vê o risco antes de rolar o dado.
- Há coisas que só a luz encontra: um atalho, um baú, um companheiro ferido.
- A névoa nunca avança como castigo por dias parados.

### O motivo da traição

Aldren era o membro mais dedicado da guilda. Numa missão que ficou pela metade, alguém não voltou, e ele nunca se
perdoou. Virou o Cavaleiro Vazio e levantou a névoa para que ninguém precise lembrar do que deixou por fazer. Dentro
dela nada dói, mas também nada anda.

### Quem volta, e quando

Usa as vinhetas que já existem no Saguão (`Frontend/features/hall/data/hall-life.json`). O fundo não tem ninguém
pintado, então esconder um personagem é não desenhar a camada dele.

| Momento         | Vinheta           | Quem                                     | O que traz                   |
| --------------- | ----------------- | ---------------------------------------- | ---------------------------- |
| Começo          | `receptionist`    | Mestra Agda, a única que ficou           | Poções e a primeira quest    |
| Começo          | `hearth-cat`      | Brasa, o gato, guia na névoa             | A lamparina                  |
| Floresta        | `planners-table`  | Nara (batedora) e Bram (guerreiro)       | O mapa                       |
| Minas           | `dwarf-crate`     | Gloin                                    | Equipamento                  |
| Pântano         | `board-readers`   | Korga (orc) e Pip (o pequeno encapuzado) | O mural de contratos         |
| Ruínas          | `library-reader`  | O arquivista                             | As crônicas                  |
| Ruínas          | `stair-bard`      | Ivo, o bardo                             | A música e o relato da pausa |
| Entre atos      | `mezzanine-crowd` | Mago, músico e encapuzado                | Vida no mezanino             |
| Depois de todos | `drinkers-hearth` | A mesa completa, junto da lareira        | A comemoração antes do final |

- O anão e o mago aparecem também na mesa da lareira, por isso ela só volta depois deles.
- O alaúde só toca quando o bardo volta. O começo do jogo é um saguão em silêncio.
- A fala do Gloin no Saguão some junto com ele.

## Os quatro atos de uma região

| Ato           | Na aventura                                        | Na sua vida                  |
| ------------- | -------------------------------------------------- | ---------------------------- |
| Chamado       | Alguém pede ajuda; você aceita a quest             | Começar o projeto ou a etapa |
| Crise         | Coleta, mobs fracos, primeiros dilemas             | Sessões de foco              |
| Transformação | Chefe da região, moldado pelas escolhas anteriores | Marco ou entrega difícil     |
| Resultados    | Epílogo, relíquia, gancho da próxima região        | Projeto ou etapa concluída   |

## Como uma decisão muda a história

Toda decisão tem de aparecer de novo depois. São três alcances:

1. **Agora:** o dado e a escolha definem o saque ou o custo em Sanidade.
2. **Capítulo:** a escolha vira uma marca da campanha, que troca um encontro, um cenário ou a reação de um personagem.
3. **Final:** as marcas acumuladas decidem a forma do chefe, o epílogo e a relíquia, registrados nas crônicas.

Exemplo, na floresta: um batedor ferido pede ervas de mana. **Ajudar** gasta as ervas que virariam poção; dois
encontros depois, o batedor mostra um atalho e o chefe é pego desprevenido. **Guardar** garante a poção; a trilha vira
emboscada, e no epílogo a vila conta outra história.

## Requisitos

### Fatia 1: a floresta, jogável de ponta a ponta

| #    | Requisito                                                                                                 |
| ---- | --------------------------------------------------------------------------------------------------------- |
| AV1  | Antes do foco, escolher uma quest (colher ervas de mana ou caçar) ligada a uma tarefa                     |
| AV2  | Durante o foco, o herói colhe ou luta sozinho; nada pede atenção                                          |
| AV3  | Na pausa, o acampamento mostra o saque e um relato curto do que houve                                     |
| AV4  | Inventário com ervas de mana e poção; a poção recupera Sanidade                                           |
| AV5  | Uma ou duas decisões por pausa, resolvidas em menos de um minuto, com rolagem de dado quando houver risco |
| AV6  | Pular a decisão segue o caminho seguro, sem punição, sem acumular e sem contar como escolha sua           |
| AV7  | Marcas da campanha guardadas no servidor, lidas pelos encontros seguintes                                 |
| AV8  | Uma região com os 4 atos, pelo menos 3 decisões com efeito posterior e 2 finais diferentes                |
| AV9  | Crônica da região contando o caminho escolhido, com a relíquia do final alcançado                         |
| AV19 | Névoa sobre o mapa da região, que o foco dissipa; o revelado não volta a se cobrir                        |
| AV20 | Lamparina abastecida com ervas de mana, que mostra o risco de um caminho antes da escolha                 |
| AV21 | O primeiro companheiro pode ser encontrado, e a escolha decide se e como ele volta ao Saguão              |
| AV23 | O Saguão começa só com Mestra Agda e Brasa; os demais, com suas falas e sons, ficam ocultos até voltarem  |

### Fatia 2: progressão

| #    | Requisito                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------- |
| AV10 | Mobs e regiões liberados pelo nível do herói, do slime ao mais difícil                         |
| AV11 | Mapa da campanha: onde você está, por onde passou e os caminhos abertos                        |
| AV12 | Equipamento conquistado aparece no herói (inclui o item 51: tiers, capa e espada curta)        |
| AV13 | Decisões implícitas: constância e interrupções influenciam eventos, sem tirar o que foi ganho  |
| AV14 | Uma escolha de uma região volta a ter efeito em outra (personagem que reaparece, porta aberta) |
| AV22 | Cada região traz um companheiro ao Saguão, que reflete quem voltou e quem ficou para trás      |

### Fatia 2: mural de contratos

Missões curtas e repetíveis, ao lado da campanha. Detalhes e exemplo no [arco da campanha](FASE-10-AVENTURA-CAMPANHA.md#mural-de-contratos).

> **AV44 a AV55 descartados em 20/12/2026.** A gamificação é secundária e não disputa com o propósito do aplicativo: as tarefas já são os contratos, no mural. Fica o texto abaixo só como registro. A volta da Nara virou uma visita no acampamento da pausa.

| #    | Requisito                                                                                                                                                                                                                                                                                                                                                                                    |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AV44 | Mural de contratos no Saguão (vinheta `board-readers`): cuidado por Mestra Agda no começo e por Korga e Pip depois que eles voltam, quando ganha tipos novos de contrato                                                                                                                                                                                                                     |
| AV45 | 3 ofertas por dia, renovadas diariamente. Oferta não aceita some sem custo; nada tem prazo, multa ou meta diária                                                                                                                                                                                                                                                                             |
| AV46 | Antes do foco, escolher a quest da campanha ou um contrato, ligado a uma tarefa como no AV1                                                                                                                                                                                                                                                                                                  |
| AV47 | Contrato de 1 a 3 focos; os de 2 ou mais têm uma complicação no meio, com decisão rápida e "a guilda decide" ao pular                                                                                                                                                                                                                                                                        |
| AV48 | Contrato montado por peças escritas à mão (quem pede, o que fazer, onde, complicação, recompensa) e sorteado no Backend, sem IA paga. Só em regiões já liberadas                                                                                                                                                                                                                             |
| AV49 | A mesma complicação não se repete antes de algumas semanas                                                                                                                                                                                                                                                                                                                                   |
| AV50 | O mural reage às marcas e aos laços (ex.: Orvalho salva traz contratos da vila; Grolm livre, contratos de goblins)                                                                                                                                                                                                                                                                           |
| AV51 | O tipo do contrato combina com a tarefa ligada pelo **projeto** dela: cada projeto pode ter uma afinidade opcional (estudo, código, escrita, manutenção…) que puxa os contratos do companheiro certo (estudo → arquivista; código → forja de Gloin; escrita → Ivo). Sem afinidade, o sorteio é livre. A tarefa não tem tags hoje; o classificador da Fase 11 pode sugerir a afinidade depois |
| AV52 | Contrato especial semanal: um companheiro com laço Próximo ou mais traz um pedido pessoal de 4 a 6 focos ligado à ferida dele                                                                                                                                                                                                                                                                |
| AV53 | A recompensa de um contrato nunca supera a da campanha, para ele não virar caminho obrigatório                                                                                                                                                                                                                                                                                               |
| AV54 | Contratos dão XP normalmente; com o AV10, são o jeito de subir de nível enquanto a próxima região espera                                                                                                                                                                                                                                                                                     |
| AV55 | O mural continua depois do final da campanha e entre temporadas                                                                                                                                                                                                                                                                                                                              |

### Fatia 2: Achados da névoa (side quests)

Histórias de lugar, únicas e escritas à mão. Detalhes no [arco da campanha](FASE-10-AVENTURA-CAMPANHA.md#achados-da-névoa-side-quests).

| #    | Requisito                                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| AV56 | Um a dois Achados por região (oito na campanha), de 2 a 4 focos cada, com um dilema pequeno e uma consequência posterior     |
| AV57 | Achados são encontrados, nunca oferecidos: aparecem com a lamparina acesa num ponto certo da região ou por rumor de contrato |
| AV58 | Opcionais: sobem o Eco de Aldren e os laços, mas o melhor final continua possível sem nenhum                                 |
| AV59 | No máximo um Achado ativo por vez; nenhum some ou tem prazo                                                                  |
| AV60 | Achados não encontrados aparecem como silhueta no Mapa de Destinos                                                           |

### Regras que valem para tudo

| #    | Requisito                                                                                  |
| ---- | ------------------------------------------------------------------------------------------ |
| AV15 | Dado, saque, inventário e marcas são calculados no Backend                                 |
| AV16 | Narração com textos escritos, sem IA paga; IA é opcional e posterior                       |
| AV17 | Modo Gentil e "Modo minimalista" continuam valendo                                         |
| AV18 | A aventura só escuta os eventos do app (tarefa, foco, pausa); não muda o fluxo das tarefas |

### Revisão de 19/12/2026: decisões com peso

Princípios tirados de Detroit: Become Human, Until Dawn, Telltale, Reigns, Hades e Fallen London, adaptados para pausas de
menos de um minuto. Detalhes e exemplos no [arco da campanha](FASE-10-AVENTURA-CAMPANHA.md) e no
[roteiro da Floresta v2](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md).

| #    | Requisito                                                                                                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AV24 | Toda escolha explícita grava pelo menos uma marca ou mexe num laço. Nenhuma escolha é só enfeite                                                                                   |
| AV25 | Nenhuma escolha tem resposta certa óbvia sem custo: cada opção tem uma razão legítima dentro da história (dilema entre dois bens)                                                  |
| AV26 | Antes de uma escolha grande, há pelo menos um indício de que as opções levam a lugares diferentes (vislumbre da lamparina, fala de companheiro, presságio)                         |
| AV27 | Laços com cada companheiro, em 5 degraus sem números na tela, mudando falas, reações e o papel dele no final. Laço baixo nunca trava o avanço                                      |
| AV28 | Um companheiro só corre risco depois de pelo menos 2 cenas de convívio com ele                                                                                                     |
| AV29 | Pular a decisão vira "a guilda decide": um companheiro escolhe pela personalidade dele, numa cena curta. Não pune e não conta como escolha sua (substitui o jeito de pular do AV6) |
| AV30 | Cada região tem no máximo 3 gargalos escritos à mão; entre eles, storylets com pré-requisitos, texto curto e efeitos                                                               |
| AV31 | Só cerca de metade das pausas traz decisão; as outras trazem uma cena curta ou só o saque                                                                                          |
| AV32 | Cada região testa pelo menos 2 marcas antigas e planta 1 que só aparece duas regiões depois                                                                                        |
| AV33 | O chefe de cada região tem pelo menos 3 desfechos, decididos pelas marcas, e todos deixam avançar                                                                                  |
| AV34 | O Cavaleiro Vazio tem 3 formas (inteiro, rachado, Aldren desarmado), decididas pelo Eco de Aldren e pelos laços                                                                    |
| AV35 | Mapa de Destinos ao fim de cada região: o caminho tomado aceso, os outros em silhueta com uma pista, as marcas como selos                                                          |
| AV36 | Aviso discreto "X vai se lembrar disso" só em escolhas com retorno garantido, ligadas a uma cena futura na planilha de estado                                                      |
| AV37 | As Crônicas contam a cadeia de causa e efeito ("Você soltou o goblin → ele guiou a guilda nas Minas")                                                                              |
| AV38 | Voltar depois de 2 ou mais dias parado dispara a cena "O Retorno", de reconhecimento, e sobe o Eco de Aldren. Nunca há cobrança                                                    |
| AV39 | Perda de companheiro só por escolha explícita com risco sinalizado, sempre com caminho de volta, e só adiada no Modo Gentil                                                        |
| AV40 | Sem cronômetro de decisão e sem QTE, em qualquer modo                                                                                                                              |
| AV41 | Texto de cada decisão com cerca de 60 palavras no máximo, e cada fala com no máximo 2 frases                                                                                       |
| AV42 | Campanha completa pensada para uma temporada de 8 a 10 semanas (116 focos de campanha e cerca de 20 de Achados), com temporada 2 depois                                            |
| AV43 | Planilha de estado no conteúdo: cada marca, laço e qualidade com onde é definida e onde é testada. Marca nunca testada é bug                                                       |

## Fronteira com a Fase 12

A aventura fica com o combate, o acampamento, a celebração ao concluir e a recompensa variável (itens 6 e 12 da Fase 12,
a confirmar). A Fase 12 fica com tarefas, Dia, projetos e ajustes. A tela do foco é compartilhada: a Fase 12 cuida do
conteúdo da sessão, e a aventura, do palco.

## Em aberto

- Aprovar o [roteiro da Floresta v2](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md) antes de mexer no código.
- Quest ligada a uma tarefa específica ou sorteada entre as do dia.
- Os cenários das próximas regiões: quem produz e com qual ferramenta (a prova do PixelLab responde).

Resolvido em 19/12/2026: a ferida e o dilema de cada companheiro estão no [arco da campanha](FASE-10-AVENTURA-CAMPANHA.md), e
as ervas da Floresta foram calibradas por simulação no [roteiro](FASE-10-AVENTURA-ROTEIRO-FLORESTA.md) (bolsa de 6, busca com luz a 5).
