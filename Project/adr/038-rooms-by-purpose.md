# ADR-038: Cada sala responde a uma pergunta

- **Status**: 📝 Proposto (24/12/2026). As três etapas, a Torre de Vigília e a ficha do herói programadas
- **Domínio**: Frontend

## Contexto

O Gabinete do Dia está sobrecarregado, e a Taverna e o Salão de Crônicas são pouco usados. O código mostra o motivo: o Gabinete
juntou dois momentos, **decidir o agora** e **olhar para trás**.

- **Gabinete:** além do dia, da rotina e do encerramento, tem a gaveta "Diário, Flow & Viés", com 6 abas: Sessões, Plano, Padrões,
  Carga, Progresso & Diário e Flow & Viés. A bancada leva ainda ao Recomeço e à Torre de Vigília.
- **Crônicas:** diário de vitórias, memórias, Bardo e Mestre. O histórico do trabalho não está ali, e sim na gaveta.
- **Taverna:** loja, passes e baús. Só há motivo para ir quando se quer gastar moedas.
- **Evolução:** sala pronta, com gráficos de tempo, foco e tarefas. No computador só se chega a ela por um link dentro da gaveta.
- **Descanso:** o suspiro de 2 minutos e a caminhada de 10 existem, mas só abrem pela ficha do herói ou por um alerta.

## Decisão proposta

Cada sala responde a uma pergunta. **A gaveta inteira vira uma tela só dela**, escolha da pessoa em 24/12/2026. Essa tela é a
Evolução, que já existe e já olha para trás: criar outra ao lado deixaria duas salas com o mesmo assunto.

| Sala                  | Pergunta                        | Muda                                                                                |
| --------------------- | ------------------------------- | ----------------------------------------------------------------------------------- |
| **Gabinete do Dia**   | O que faço agora?               | A gaveta sai. Ficam o dia, a rotina, a sugestão da noite, o foco e "Encerrar o dia" |
| **Evolução**          | Como estou indo?                | Entra na barra de salas e recebe o que era da gaveta                                |
| **Salão de Crônicas** | O que aconteceu?                | Recebe a linha do tempo, junto do Diário de Aventuras                               |
| **Sala de Campanhas** | O que vem nas próximas semanas? | A Revisão da semana continua abrindo o plano, agora na Evolução                     |
| **Taverna**           | Como descanso?                  | Mostra o suspiro e a caminhada ao lado da loja e dos passes                         |

Mural, Biblioteca e Saguão não mudam.

### Para onde vai cada aba da gaveta

A Evolução passa de 3 para 6 visões. As três novas são **Ritmo**, **Sobre mim** e **Sessões**.

| Aba da gaveta      | Destino                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| Sessões            | Visão "Sessões"                                                                                           |
| Plano              | Visão "Ritmo", aberta também pela linha do Gabinete e pela Revisão da semana                              |
| Carga              | Visão "Ritmo", com a semana leve. O tempo por tipo sai, porque a visão "Tempo" já mostra                  |
| Padrões            | Visão "Sobre mim", com as técnicas, o que ajuda a destravar e o que o app já sabe                         |
| Flow & Viés        | Visão "Tarefas", junto de "Estou prevendo melhor?"                                                        |
| Progresso & Diário | A linha do tempo vai para Crônicas. O resto já existe: projetos na Evolução e sequência na ficha do herói |

O período (4 semanas, 12 semanas, 1 ano) só aparece nas visões que o usam: Tempo, Foco e Tarefas.

### Recomeço

A placa da bancada só aparece quando há um marco, como uma segunda-feira ou o começo do mês, e some depois de aplicado. O aviso que
já existe continua, mas ele some da tela: sem a placa, não haveria como voltar ao ritual no mesmo dia.

### A sala

A Evolução era a única tela sem uma sala pintada. Ganhou a **Oficina do Alquimista**: o título na placa, as visões na viga da
moldura e o conteúdo escrito na lousa, em páginas de duas colunas, sem rolagem: o período e os botões de virar ficam na viga
de baixo. No celular fica a mesa da oficina no topo, e os painéis continuam de pedra e ferro.

A arte foi gerada pela pessoa e teve as cores acertadas por material (pedra, madeira, tecido, lousa) para combinar com as outras
salas, sem um filtro por cima de tudo. `Frontend/scripts/evolution-scene/build_evolution.py` prepara os arquivos.

### O Salão de Crônicas

O quadro tem duas folhas com a linha do tempo, um dia depois do outro, em páginas e sem rolagem. Os filtros (Tudo, Tarefas, Notas e
Memórias) e os botões de virar ficam na prateleira. O Bardo e o Mestre abrem a folha deles no lugar da segunda, e o diário continua
à esquerda. Com o jogo desligado (`gamificationEnabled`), os dois não aparecem, e o texto não fala de nível, missão nem epílogo.

- **Uma linha por tarefa.** Concluir uma tarefa também grava uma "Vitória": enquanto a tarefa existir, só ela aparece.
- **Dias inteiros.** Cada página do servidor termina no começo de um dia da pessoa, então nada se repete, nada falta e "3 feitas"
  conta o dia todo. `GET /chronicles/:userId/timeline?kind=&before=` devolve `timeline` e `nextBefore`.
- **Sem as notas.** Desde 25/12/2026 elas têm lugar próprio, na Biblioteca ([ADR-039](039-notes.md)), e o filtro "Notas" saiu.

### A Taverna

Um cavalete de lousa, ao lado da lareira, começa o suspiro ou a caminhada com um clique. O suspiro abre a cena de respiração que já
existia; a caminhada mostra o tempo na própria lousa e continua se a pessoa sair da sala. Parar no meio volta à sala, sem passar pela
lista de quests. A lousa não fala de prêmio: ele continua valendo e só aparece no fim. No celular é um cartão antes da loja.

O cavalete foi pintado dentro de um recorte da sala, para ter a luz e a sombra dela, e recortado depois
(`Frontend/scripts/shop-scene/generate_easel.py` e `extract_easel.py`). A primeira versão, montada com a lousa da Oficina, parecia
colagem.

No quadro da loja, os passes viraram uma linha: o aviso deles tomava o pergaminho e escondia as recompensas. A lista completa abre no
lugar da loja, e as recompensas passam em páginas, sem rolagem.

### A Torre de Vigília

A Torre tinha 6 abas e misturava duas perguntas. Ficou com a dela, **como quero me proteger?**, em 3 abas: Guardião, Regras
Se-Então e Contrato. A pessoa aprovou em 25/12/2026.

| Aba da Torre      | Destino                                                                             |
| ----------------- | ----------------------------------------------------------------------------------- |
| Sinais & IA       | Dentro de Guardião, como "O que o Guardião viu", fechado até a pessoa abrir         |
| Semana            | Visão "Foco" da Evolução: "Quanto as distrações levaram?" e "O que o Guardião fez?" |
| EMA & Correlações | Visão "Sobre mim" da Evolução: "Como tenho me sentido?"                             |

- Com a Vigília desligada, os três painéis não aparecem na Evolução.
- No Gabinete ficou uma entrada só, a placa. A gaveta pintada na mesa só mostrava o que era ao passar o mouse.
- "Fazer check-in", no aviso de uma regra, abria as médias, sem ter onde responder. Agora abre a pergunta da Vigília.

Em 27/12/2026 a pessoa achou a Torre sobrecarregada: a aba do Guardião juntava cinco assuntos numa gaveta estreita, com 86
controles e mais de 1.100 px escondidos pela rolagem. A gaveta virou uma folha como a ficha do herói. À esquerda ficam o estado
do Guardião, com a pausa, e seis assuntos, cada um dizendo como está; à direita, um assunto por vez.

| Assunto              | O que se faz nele                                                              |
| -------------------- | ------------------------------------------------------------------------------ |
| **Distrações**       | As cinco listas, a cota do dia e "Nunca é distração"; uma linha aberta por vez |
| **Quando ele age**   | O horário e o que o Guardião cobre com o cronômetro rodando                    |
| **Trava das fontes** | A trava das fontes das recompensas                                             |
| **Contrato de foco** | Fazer, acompanhar e encerrar um contrato                                       |
| **Regras Se-Então**  | As regras que existem, e depois uma nova: por frase, por modelo ou à mão       |
| **O que ele viu**    | As visitas e anotações, para corrigir, e se o nome do site de cada visita fica |

No computador o que não cabe vira página; no celular a lista vem primeiro, o assunto abre no lugar dela e a folha rola.

### A ficha do herói

A ficha tinha 9 abas em duas fileiras, três delas com rolagem longa, e mudava de altura a cada aba. A pessoa pediu a mudança em
26/12/2026. Ficou com 5 abas e um tamanho só.

| Aba         | Pergunta                  | Recebe                                            |
| ----------- | ------------------------- | ------------------------------------------------- |
| **Hoje**    | Como estou hoje?          | Energia do dia, check-ins, avisos do dia, Missões |
| **Vitais**  | Por que mudou?            | Os quatro vitais, a Durabilidade e o Corpo        |
| **Jornada** | O que já fiz?             | Conquistas e Histórico                            |
| **Herói**   | O que ele usa?            | Classe, Itens e Habilidades                       |
| **Alertas** | O que pede minha atenção? | Os alertas, uma linha cada                        |

- **O que vale para todas fica à esquerda.** Nível, vitais, moedas, Loja e sequência ficam junto do retrato, e nenhuma aba os repete.
- **Uma pergunta, um lugar.** O sono era perguntado duas vezes, a energia da semana tinha dois gráficos, e "Últimos ganhos" repetia o
  histórico. Quem responde só o sono já o deixa anotado na Durabilidade.
- **Página em vez de rolagem.** Numa janela comum cada aba cabe inteira. Na baixa ela vira página, como na Evolução. No celular, rola.
- **Modo simples.** Continua "Como estou", com Hoje, Corpo e Alertas.

### Regras

- **O Gabinete avisa, não hospeda.** Se algo importa hoje, aparece uma linha com o caminho ("Semana 2 de 4"), uma de cada vez.
- **Nada some.** Cada função muda de lugar inteira.
- **A bancada só tem ações do dia.** A placa "Evolução", que ficou no lugar da gaveta, saiu em 25/12/2026: a sala já está na barra
  e no Mais do celular.
- **Ninguém anda mais.** O que se usa todo dia continua a no máximo 2 toques, no computador e no celular.
- **A Taverna é pausa.** Não recebe tarefa, número nem cobrança. O sucesso dela é ajudar no descanso, não ser muito aberta.
- **O jogo continua secundário.** Mudar de sala não dá XP nem cria obrigação.

## O que isso muda nos requisitos

- **Fase 17B, item 21 (modo simples).** Hoje pede que Crônicas suma com o jogo desligado. Com o histórico do trabalho lá, a sala
  fica e perde só o Bardo, o Mestre e as entradas do jogo. A Taverna continua sumindo, e o descanso segue na ficha e nos alertas.
  A pessoa aprovou em 24/12/2026.
- **Fase 17A, item 9.** O portão da cidade leva às Crônicas. Continua valendo, desde que a sala também fique na barra.
- **[ADR-031](031-cycle-plan.md).** O plano deixa de morar na gaveta. As regras dele não mudam.

## Ordem

1. **A gaveta vira tela.** A Evolução entra na barra com as visões novas, e o Gabinete perde a gaveta e a placa do Recomeço. A linha
   do tempo fica no fim de "Sessões" até a etapa 2.
2. **Linha do tempo em Crônicas**, que passa a continuar visível no modo simples. As três folhas pintadas eram pequenas e deram lugar
   a duas; a linha do tempo saiu de "Sessões".
3. **Descanso na Taverna**, num cavalete ao lado da lareira. O quadro da loja passou a ter páginas.

Cada etapa funciona sozinha, e dá para parar em qualquer uma.

## Consequências

- A barra passa a ter 8 salas. A Evolução entra no fim, com Alt+8, para nenhum atalho atual mudar.
- As cores das abas foram feitas para a gaveta. Cada painel passou a usar as da Evolução, com botões de 44px.
- Em janelas pequenas, os objetos pintados dos lados são cortados: quem não pode encolher é a lousa.
- Seis visões não cabem numa linha no celular: viram duas fileiras de três.
- Os dados e o endereço de cada sala não mudam. Só a rota da linha do tempo mudou, porque agora volta no tempo.
- O Bardo e o Mestre ficam a um clique; antes as folhas deles já estavam abertas.

## Alternativas

- **Só reorganizar a gaveta em menos abas.** Mais barato, mas o Gabinete continua com dois assuntos, e a Evolução, escondida.
- **Espalhar a gaveta por três salas**, a primeira versão desta proposta. Cada parte ficaria mais difícil de achar.
- **Levar tudo para Crônicas.** Uma sala lotada no lugar de outra, e números longe dos gráficos que já existem.
- **Dar mais funções à Taverna** para ela ser usada. Colocaria trabalho no lugar da pausa e o jogo para disputar com o app.

## Decidido no caminho

Em 24/12/2026: "O que me ajuda a destravar?" e o placar da ajuda para começar viraram uma pergunta só, em "Sobre mim".

## Validação

- Teste de cada painel na sala nova, e da barra e dos atalhos de teclado.
- Telas em 1920×940, 1440×900, 1280×1000 e no celular a partir de 360px.
- Uma semana de uso depois da etapa 1, antes de seguir: ficou mais fácil decidir o que fazer ao abrir o Gabinete?
