# Fase 6 — pendências que precisam de decisão

> O que ainda não foi implementado porque depende de uma escolha do usuário, e os valores provisórios para revisar.
> Em cada pendência: o que falta, a pergunta, as opções, a recomendação e o que já está pronto.
> Gerado durante a execução noturna de 04/12/2026 (`Project/OVERNIGHT_FASE6.md`).

## Resumo

| #    | Onda · item  | Pendência (curta)                                | Bloqueia o quê                      | Esforço para terminar |
| ---- | ------------ | ------------------------------------------------ | ----------------------------------- | :-------------------: |
| P-01 | B · 7        | Onde fica a entrada da loja no saguão            | Comprar recompensas pela tela       |           P           |
| P-02 | A · 2        | Check-in também fora do saguão?                  | Check-in no mural e na tela de foco |           P           |
| P-03 | 0 · migração | Trazer o XP das tarefas já concluídas?           | Histórico antigo na ficha           |           P           |
| P-04 | C · 10       | Folha do balcão × missões do jogo                | Recompensa na folha do balcão       |           P           |
| P-05 | D · 13       | O que acontece com o projeto ao encerrar o ciclo | Arquivar projeto e tarefas abertas  |           M           |
| P-06 | D · 17       | Onde a biblioteca de loot abre no saguão         | Acesso fora das configurações       |           P           |

## Pendências (não implementado)

### P-01 · Onda B · item 7 — onde fica a loja no saguão

- **O que ficou de fora:** o ponto de entrada da loja no saguão. A loja existe (Backend, composable e componente),
  mas nenhum hotspot ou botão novo do saguão a abre.
- **Pergunta:** em que ponto do saguão a loja abre?
- **Opções:**
  - **Balcão (hotspot do balcão):** junta ficha e loja no mesmo lugar; o balcão fica mais cheio.
  - **Caneca (hotspot da caneca):** um lugar próprio, "a taverna"; mais um hotspot para descobrir.
  - **Botão dentro da Ficha do Aventureiro:** sem hotspot novo; a loja vira uma aba da ficha.
- **Recomendação:** um botão "Loja da Guilda" dentro da Ficha do Aventureiro, ao lado das moedas. Não pede hotspot
  novo nem arte, e quem olha o saldo já está ali; se um dia houver arte da taverna, a caneca vira o atalho.
- **O que já está pronto:**
  - Backend: `RewardsService` e `RewardsController` (`/rewards/:userId`, `.../:id/redeem`), com saldo e limite da
    semana conferidos na fila do usuário (duas compras ao mesmo tempo não passam do saldo).
  - Frontend: `useRewards` (`Frontend/composables/useRewards.ts`) e o componente `RewardShop.vue`
    (`Frontend/components/shared/`), testados, com saldo, "faltam N moedas" e "limite da semana" nos botões.
  - O cadastro (item 6) já abre em Configurações → Jogo → Minhas recompensas.
- **Para terminar:** montar `<RewardShop />` no lugar escolhido (por exemplo, num `ScrollPanel` aberto por um botão em
  `GuildReceptionDesk.vue`, ou no hotspot em `GuildDiegeticHotspots.vue`). Estimativa P.

### P-02 · Onda A · item 2 — check-in fora do saguão

- **O que ficou de fora:** o check-in no mural de tarefas e na tela de foco. Ele existe no saguão e no painel do
  pomodoro, como o plano manda.
- **Pergunta:** o check-in também aparece no mural e na tela de foco?
- **Opções:**
  - **Só saguão e pomodoro (como está):** menos interrupção; quem não passa no saguão marca menos.
  - **Também na tela de foco, ao terminar um foco:** pergunta no momento natural; pode cansar.
  - **Também no mural:** sempre à mão; mais um controle numa tela já cheia.
- **Recomendação:** também na tela de foco, no fim de cada foco completo (é quando a pergunta "como está o dia?" faz
  sentido e não interrompe nada); o mural fica como está.
- **O que já está pronto:** `CheckInPicker.vue` (`Frontend/components/shared/`), com a opção `compact`, já usado na
  Ficha do Aventureiro (`GuildReceptionDesk.vue`) e no painel do pomodoro (`PomodoroWidget.vue`). O limite de um por
  hora é do servidor, então vale em qualquer lugar.
- **Para terminar:** pôr `<CheckInPicker compact />` no lugar escolhido (na tela de foco, dentro do bloco
  `.focus-screen` do `PomodoroWidget.vue`). Estimativa P.

### P-03 · Onda 0 · migração — trazer o XP das tarefas já concluídas?

- **O que ficou de fora:** a execução da migração retroativa e qualquer botão na tela para ela. Hoje o personagem
  começa no nível 1, com 0 XP, e só ganha pelo que for concluído daqui em diante.
- **Pergunta:** as tarefas concluídas antes da Fase 6 devem virar XP e moedas?
- **Opções:**
  - **Rodar uma vez agora** (`POST /character/default-user/backfill`): todo o histórico conta; o nível inicial já
    sai alto, e a primeira subida de nível perde a graça.
  - **Não rodar:** todo mundo começa do zero; o esforço antigo não aparece na ficha.
  - **Botão nas configurações** ("Trazer o XP das tarefas antigas"): você decide quando, uma vez só; mais um
    controle na seção Jogo.
- **Recomendação:** o botão nas configurações. A escolha fica com você e é opt-in (item 1); como a chave é a mesma do
  evento ao vivo, apertar duas vezes ou depois de concluir mais tarefas nunca duplica.
- **O que já está pronto:** `GameBackfillService` (`Backend/src/gamification/services/backfill.service.ts`) e a rota
  `POST /character/:userId/backfill`, testados em banco em memória: idempotente, ignora hábitos pulados e tarefas
  abertas, sem retorno decrescente para tarefas antigas e recusado com o jogo pausado.
- **Para terminar:** chamar a rota uma vez (ou ligar um botão a ela em `SettingsDialog.vue`). Estimativa P.

### P-04 · Onda C · item 10 — a folha "Missões do Dia" do balcão e as missões do jogo

- **O que ficou de fora:** recompensa nas 3 tarefas da folha pintada no balcão. A folha continua igual (as 3 tarefas
  pendentes, marcáveis ali); as missões do jogo (do dia e da semana, com XP e moedas) estão na Ficha do Aventureiro,
  que é o que a folha abre ao clicar.
- **Pergunta:** a folha do balcão deve mostrar as missões do jogo, ou as 3 tarefas dela devem render como missão?
- **Opções:**
  - **Como está:** a folha lista tarefas; as missões de jogo ficam na ficha. Dois "tipos" de missão, cada um no seu
    lugar.
  - **A folha mostra as missões do jogo:** some a lista de tarefas do balcão; a folha vira o resumo das missões com
    progresso (cabe pouco texto na folha pintada).
  - **As 3 tarefas da folha viram uma missão:** "concluir as missões do balcão" rende XP; precisa fixar quais 3
    tarefas valem no dia (hoje a lista muda conforme as tarefas mudam).
- **Recomendação:** a folha mostrar as missões do jogo (título curto e ✓), já que a ficha é aberta por ela; as tarefas
  urgentes já aparecem no plano do dia e no mural.
- **O que já está pronto:** as missões no snapshot (`missions.daily` e `missions.weekly`, com progresso) e a seção
  da ficha (`GuildReceptionDesk.vue`). A folha é `GuildCounterLedger.vue` com `useDailyMissions.ts`.
- **Para terminar:** trocar a lista de `useDailyMissions` pelas missões do snapshot (ou acrescentar a missão das 3
  tarefas no catálogo do servidor). Estimativa P.

### P-05 · Onda D · item 13 — o que acontece com o projeto ao encerrar o ciclo

- **O que ficou de fora:** qualquer mudança no projeto e nas tarefas abertas quando o ciclo é encerrado. Hoje o
  encerramento só registra o ciclo (com número, relatório de legado e a escolha sobre o XP); o projeto continua com a
  mesma situação e as tarefas abertas continuam no mural.
- **Pergunta:** ao encerrar o ciclo, o projeto e as tarefas abertas mudam?
- **Opções:**
  - **Nada muda (como está):** o encerramento é só um marco do jogo; o mural continua com as tarefas do projeto que
    falhou, e cabe a você arquivar.
  - **O projeto vai para "Arquivado" e as tarefas abertas saem do mural:** o "encerrar a instância" do requisito;
    reabrir o ciclo devolve tudo. Mexe em dados de projetos e tarefas (reversível, mas fora da gamificação).
  - **Perguntar no formulário:** um item "arquivar o projeto e as tarefas abertas" no encerramento, desmarcado por
    padrão.
- **Recomendação:** perguntar no formulário (desmarcado). A decisão continua sua e o caminho do requisito fica a um
  clique.
- **O que já está pronto:** `CyclesService` (`Backend/src/gamification/services/cycles.service.ts`), as rotas
  `/cycles/:userId/projects/:projectId/close` e `/cycles/:userId/:cycleId/reopen`, e o `ProjectCyclePanel.vue` na capa
  do projeto (`GeneralInfoPage.vue`).
- **Para terminar:** emitir um evento `cycle.closed` (e `cycle.reopened`) que o módulo de projetos escute para
  arquivar e desarquivar (a gamificação não chama projetos); mais o campo no formulário. Estimativa M.

### P-06 · Onda D · item 17 — onde a biblioteca de loot abre no saguão

- **O que ficou de fora:** um ponto de entrada no saguão para a biblioteca de loot. Ela abre em Configurações → Jogo →
  Biblioteca de loot (junto do cadastro de recompensas), que é o caminho mais discreto possível.
- **Pergunta:** de onde a biblioteca de loot abre?
- **Opções:**
  - **Configurações (como está):** fácil de achar para quem sabe; esquecida pelos demais.
  - **Ficha do Aventureiro:** um botão "Baú de loot" na ficha do balcão; tudo do personagem num lugar.
  - **Portal da biblioteca do saguão:** combina com "biblioteca", mas o portal hoje leva aos projetos.
- **Recomendação:** um botão na Ficha do Aventureiro (junto da loja, se a P-01 seguir a recomendação).
- **O que já está pronto:** `LootLibrary.vue` (`Frontend/components/shared/`), com busca, etiquetas, "usar numa tarefa
  nova" e apagar; `useLoot`; rotas `/loot/:userId`.
- **Para terminar:** montar `<LootLibrary v-model="..." />` no lugar escolhido e tirar o link das configurações, se
  quiser. Estimativa P.

## Valores provisórios (implementados, revise os números)

| Valor                                                                     | Usado                                                                   | Onde (arquivo:linha)                                                              | Efeito de aumentar ou diminuir                                  |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| XP base de uma tarefa                                                     | 10                                                                      | `Backend/src/gamification/rules/reward-rules.util.ts:11`                          | Mais: toda conclusão vale mais, inclusive as triviais.          |
| XP por ponto de dificuldade (0 a 5)                                       | 8                                                                       | `Backend/src/gamification/rules/reward-rules.util.ts:13`                          | Mais: tarefas difíceis se destacam ainda mais.                  |
| XP por ponto de prioridade (1 a 4)                                        | 3                                                                       | `Backend/src/gamification/rules/reward-rules.util.ts:15`                          | Mais: prioridade pesa mais que dificuldade.                     |
| XP por pomodoro feito na tarefa                                           | 5 (até 8 pomodoros)                                                     | `Backend/src/gamification/rules/reward-rules.util.ts:17` e `:19`                  | Mais: o esforço real pesa mais.                                 |
| Bônus de tarefa-chave (marco ou onda)                                     | +20%                                                                    | `Backend/src/gamification/rules/reward-rules.util.ts:21`                          | Mais: tarefas de projeto valem mais que as soltas.              |
| Moedas por XP                                                             | 0,2 (1 moeda a cada 5 XP)                                               | `Backend/src/gamification/rules/reward-rules.util.ts:23`                          | Mais: as recompensas da loja ficam mais baratas.                |
| Triviais por dia com valor cheio                                          | 3                                                                       | `Backend/src/gamification/rules/reward-rules.util.ts:26`                          | Menos: o retorno decrescente começa mais cedo.                  |
| Perda por trivial a mais / piso                                           | 25% / 20%                                                               | `Backend/src/gamification/rules/reward-rules.util.ts:28` e `:30`                  | Mais perda: rajadas de triviais rendem bem menos.               |
| XP e moedas por minuto de foco                                            | 0,6 XP e 0,1 moeda                                                      | `Backend/src/gamification/rules/reward-rules.util.ts:33` e `:35`                  | Mais: o pomodoro vira a principal fonte de XP.                  |
| Foco interrompido / mínimo                                                | metade, se durou 5 min                                                  | `Backend/src/gamification/rules/reward-rules.util.ts:37` e `:38`                  | Menos: interromper custa mais.                                  |
| XP do sprint de 2 minutos                                                 | 2                                                                       | `Backend/src/gamification/rules/reward-rules.util.ts:40`                          | Mais: começar vale mais que terminar.                           |
| Curva de nível                                                            | nível n → n+1 pede 100 × n (2 em 100, 3 em 300, 10 em 4.500)            | `Backend/src/gamification/rules/reward-rules.util.ts:43`                          | Mais: os níveis demoram mais.                                   |
| HP máximo e inicial                                                       | 100                                                                     | `Backend/src/gamification/rules/reward-rules.util.ts:46`                          | Mais: cada perda pesa menos.                                    |
| HP recuperado por tarefa / por foco completo                              | 3 / 1                                                                   | `Backend/src/gamification/rules/reward-rules.util.ts:48` e `:49`                  | Mais: a vida volta mais rápido com ação.                        |
| Intervalo entre check-ins                                                 | 60 min                                                                  | `Backend/src/gamification/rules/check-in.util.ts:14`                              | Menos: dá para marcar mais vezes por dia.                       |
| Vida baixa ("Cansado" na ficha e fala do NPC)                             | abaixo de 40%                                                           | `Frontend/composables/utils/character.ts` (`characterState`, `npcLines`)          | Mais: o aviso aparece antes.                                    |
| Faixas do bônus surpresa (chance / bônus)                                 | leve 10% / +25%; média 15% / +50%; alta 20% / +100%                     | `Backend/src/gamification/rules/bonus-rules.util.ts:9` a `:11`                    | Mais chance: a surpresa vira rotina e perde a graça.            |
| Trabalho profundo                                                         | tarefa com 3+ pomodoros feitos, ou foco completo de 45+ min             | `Backend/src/gamification/rules/bonus-rules.util.ts:17` e `:18`                   | Menos: mais coisas contam como profundas.                       |
| Bônus do foco profundo                                                    | +50% (0 a 200%, nas configurações)                                      | `Backend/src/settings/settings.defaults.ts:95`                                    | Mais: o trabalho profundo domina o XP.                          |
| Limite de recompensas por usuário / preço                                 | 50 / 1 a 100.000 moedas                                                 | `Backend/src/gamification/schemas/game-reward.schema.ts:5`                        | Só limites de cadastro.                                         |
| Catálogo de missões (alvos e recompensas)                                 | 5 do dia, 5 da semana (ex.: 3 tarefas = +15 XP; 5 dias ativos = +60 XP) | `Backend/src/gamification/rules/consistency-rules.util.ts:33` e `:62`             | Mais recompensa: as missões passam a pesar mais que o trabalho. |
| Missões por dia / por semana                                              | 3 / 3                                                                   | `Backend/src/gamification/rules/consistency-rules.util.ts:119`                    | Mais: mais objetivos (e mais ruído na ficha).                   |
| Conquistas (critérios e XP)                                               | 12, de 1 tarefa a 30 dias de streak                                     | `Backend/src/gamification/rules/consistency-rules.util.ts:141`                    | Só o ritmo de desbloqueio.                                      |
| Vitórias pequenas: dias, limite de dia baixo, pausa após recusar, reforço | 3 dias com 0 conclusões; 3 dias; ×2                                     | `Backend/src/gamification/rules/consistency-rules.util.ts:280` a `:288`           | Mais dias: a oferta demora mais a aparecer.                     |
| Missões fáceis do modo vitórias pequenas                                  | 1 tarefa (+20), 1 foco (+20), check-in (+10)                            | `Backend/src/gamification/rules/consistency-rules.util.ts:99`                     | Mais recompensa: o modo vira atalho de XP.                      |
| Tarefa que oferece loot                                                   | dificuldade 3+ ou de um marco                                           | `Frontend/composables/useLoot.ts:34`                                              | Menos: a oferta aparece em mais conclusões (pode cansar).       |
| Loots por usuário / texto do ciclo                                        | 200 / 1.000 caracteres por campo                                        | `Backend/src/gamification/schemas/game-loot.schema.ts:5` e `game-cycle.schema.ts` | Só limites de cadastro.                                         |
| Graça antes de perder HP                                                  | 48 h (12 a 168)                                                         | `Backend/src/settings/settings.defaults.ts:89`                                    | Mais: a penalidade demora mais a chegar.                        |
| HP perdido por dia depois da graça                                        | 5 (1 a 25)                                                              | `Backend/src/settings/settings.defaults.ts:90`                                    | Mais: o HP cai mais rápido.                                     |
| Congelamentos de streak por mês                                           | 2 (0 a 2)                                                               | `Backend/src/settings/settings.defaults.ts:92`                                    | Menos: a sequência quebra com mais facilidade.                  |

## Ambiguidades resolvidas por padrão técnico (categoria A relevante)

- **De quem é o XP de uma tarefa:** as tarefas não têm dono (não há login), então o `task.completed` lança para
  `default-user` (o mesmo padrão do `getUserId()` do Frontend). O pomodoro já traz o `userId` e usa o dele.
- **Um lançamento por evento:** cada lançamento guarda `deltas` `{xp, coins, hp}` juntos, com `kind` dizendo a origem,
  em vez de um lançamento por tipo de ganho. Mesma idempotência, metade dos documentos.
- **Fuso do dia local:** o cliente manda `tzOffsetMinutes` ao ler o snapshot, e ele fica no estado do personagem (não
  nas configurações). Até a primeira leitura vale 0 (UTC).
- **"Como o jogo funciona":** virou um pergaminho (diálogo) aberto pela seção Jogo das configurações, não uma rota nova.
- **Tarefa-chave:** é a que tem marco (`milestoneId`) ou onda (`waveId`) de projeto.
- **Foco que conta:** foco completo rende cheio; interrompido rende metade se durou 5 minutos ou mais; pausas não
  rendem; o sprint de 2 minutos rende 2 XP fixos.
- **Lado do cérebro (Octalysis):** calculado a partir dos drives de cada mecânica (2, 4 e 6 = Left; 3, 5 e 7 = Right).
- **Check-in não rende XP:** é registro de estado (fica no razão com ganho zero), para não virar algo a "farmar".
- **Segundo check-in na mesma hora:** é recusado com a mensagem de quanto falta (HTTP 429), não substitui o primeiro.
- **O que conta como "ação" para a graça do HP:** concluir uma tarefa ou registrar um foco. O check-in não conta.
- **Uma perda por dia, no máximo:** dia parado e tarefa vencida no mesmo dia custam uma perda só, com os dois motivos
  na explicação. O acerto é feito ao ler o snapshot, para os dias já fechados (até ontem), no máximo 14 dias para trás.
- **Tarefa vencida:** a que estava aberta naquele dia com prazo há mais dias que a graça. Moldes de hábito não contam;
  ocorrências de hábito contam como qualquer tarefa.
- **Voltar da pausa, religar o jogo ou mexer nas penalidades e no modo Gentil:** os dias até ontem passam como acertados,
  sem perda (o Backend avisa `settings.updated` só quando o valor muda de verdade).
- **"Avatar que evolui com XP" (item 9), sem arte nova:** é a medalha de nível da ficha, com as barras de XP e vida e o
  estado do dia num selo de cera (decisão de 04/12/2026: ficha no balcão, sem arte).
- **Aviso de subida de nível:** pergaminho de aviso e o sino do fim de foco, em qualquer sala (o personagem é carregado
  ao abrir o app e atualizado logo depois de cada conclusão e foco).
- **Aviso de ruído é opt-in:** o requisito 24 diz "(opt-in)"; o retorno decrescente das triviais vale sempre (é a
  regra de impacto), mas o aviso e a sugestão de tarefa profunda só aparecem com "Avisar quando o dia virar ruído"
  ligado nas configurações (desligado por padrão).
- **Sugestão de tarefa profunda:** a tarefa aberta de maior prioridade que seja difícil (3+) ou de 2+ pomodoros; o
  botão "Encarar agora" da ficha começa um foco nela.
- **Bônus surpresa só em conclusões de tarefa:** foco, check-in e perdas não sorteiam. A ordem dos modificadores é
  mérito (foco profundo), depois sorte (sobre o valor já merecido), depois o modo Gentil.
- **Comprar com o jogo pausado é permitido:** é gasto voluntário; com o jogo desligado, não.
- **Semana do limite de compras:** segunda a domingo, no dia local. Quando o limite e o saldo barram ao mesmo tempo,
  a mensagem é a do limite.
- **Cadastro de recompensas nas configurações:** "Minhas recompensas" fica na seção Jogo (é gestão, não a loja); a loja
  continua sem entrada (P-01).
- **Pesos da recompensa e bônus do foco profundo:** ajustáveis nas configurações (itens 23 e 25: "regra e pesos
  configuráveis e transparentes"); a tabela das regras fica em "Como o jogo funciona".
- **Streak:** dias seguidos com pelo menos uma conclusão ou um foco registrado (o check-in não conta). Hoje entra na
  conta assim que houver ação e ainda não pode quebrar. Pausa e ocorrência de hábito pulada protegem o dia; um dia
  vazio gasta um congelamento do mês (só se houver sequência a proteger); sem congelamento, zera.
- **Missões:** 3 do dia e 3 da semana (segunda a domingo), sorteadas por regra a partir de um catálogo e iguais o dia
  todo; pagas uma vez ao serem cumpridas (as de ontem e da semana passada também, se o app só foi aberto depois).
  Pausado, o progresso aparece mas nada é pago.
- **Conquistas:** catálogo como dado, avaliado na leitura do snapshot sobre o razão (mesmo avaliador das missões);
  cada uma rende um pouco de XP uma vez; pausado, nada desbloqueia.
- **Vitórias pequenas:** oferecido depois de 3 dias fechados sem nenhuma conclusão, só com o jogo existindo há 3 dias
  ou mais; "Agora não" e "Encerrar agora" fazem a oferta sumir por 3 dias. Durante o modo, as missões do dia viram
  as fáceis e tarefas de dificuldade até 2 rendem em dobro.
- **Streak falso do balcão e do NPC:** saiu (era `concluídas > 0 ? 3 : 1`); sem snapshot, aparece o streak dos
  hábitos ou 0.
- **Encerrar ciclo fica na capa do projeto:** o painel "Encerrar o ciclo deste projeto" aparece no modo leitura da capa
  (`GeneralInfoPage.vue`), com o formulário (decisões, causas, aprendizados, manter o XP) e, depois, o legado e o
  reabrir. Reaberto, dá para encerrar de novo (vira o ciclo 2).
- **"Manter o XP" vale só para o XP das tarefas do projeto:** moedas, conquistas e o resto ficam sempre. Sem manter,
  sai num lançamento de ajuste, que volta ao reabrir.
- **Relatório de legado por regras:** feito, aberto, foco, ondas e XP vêm das tarefas, das sessões e do razão; as
  decisões, causas e aprendizados são o que o usuário escreve (a IA fica para a Fase 10).
- **Loot vira modelo:** guardar cria também um modelo de tarefa com o título, a nota e os passos; se o modelo não puder
  ser criado (nome repetido, limite de 50 modelos), o loot fica guardado do mesmo jeito e o aviso diz por quê. Apagar o
  loot não apaga o modelo. "Usar" cria a tarefa direto (título, nota, passos e projeto de origem).
- **Oferta de loot:** aparece depois de concluir pelo store das tarefas (mural, folha do balcão e foco), com o jogo
  ativo; "Agora não" só fecha. A animação de moedas ao guardar é a mesma do "loot drop" da conclusão, e a opção de
  "loot drop" do `CompletionFeedbackModal.vue` voltou a aparecer (estava comentada).
