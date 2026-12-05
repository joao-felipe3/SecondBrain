# Plano de implementação — Fase 6 (Gamificação Essencial)

> **Criado em:** 04/12/2026
> **Requisitos:** `REQUISITOS.md`, seção "Fase 6" (24 itens; o 12, login, saiu da fase junto com o release)
> **Estado:** Ondas 0, A, B, C e D implementadas (execução noturna de 04/12/2026); as demais em andamento. Este documento é o checklist; cada onda fecha com branch, testes, PR e a atualização do
> `REQUISITOS.md`.

## 1. Decisões já tomadas

| Tema            | Decisão                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login (item 12) | **Sai da fase**, com o release. Tudo o que é novo já nasce por `userId` (como configurações, modelos e sessões de pomodoro), então o login entra depois sem migrar dados. |
| Personagem      | **Ficha do Aventureiro no balcão do saguão, sem arte nova.** Reaproveita selos, medalhas e pergaminhos; nenhuma imagem do Gemini nesta fase.                              |
| Loot e ciclos   | **Versão enxuta agora** (itens 13 a 17); a Fase 10 amplia sem refazer.                                                                                                    |
| Penalidades     | **Leves e ligadas por padrão**: o HP só cai depois do período de graça, devagar; dá para desligar as penalidades ou ligar o modo Gentil.                                  |
| Inteligência    | **Regras, nunca IA**, na economia (XP, moedas, HP, conquistas). Os testes nunca chamam o Gemini.                                                                          |
| Motivação       | **White Hat primeiro** (significado, progresso, criatividade). Escassez e perda são limitadas, explicadas e desligáveis (item 22).                                        |
| Recompensa      | **Impacto acima de volume** (itens 23 a 25): dificuldade, esforço e foco profundo valem mais que muitas tarefas triviais.                                                 |
| Controle        | **Opt-in e pausa a qualquer momento** (item 1): pausado, nada é ganho nem perdido; os dados ficam.                                                                        |

## 2. O que já existe e será reaproveitado

| Necessidade            | O que há hoje                                                                                                                                                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XP e moedas por tarefa | `prize` e `experience` calculados em `Backend/src/tasks/services/workflow/write.service.ts` (`applyDerivedFields`) e somados por projeto em `project-stats.service.ts`. **Não há total do usuário nem nível.**                                                   |
| Eventos de domínio     | `task.completed`, `task.progress_updated`, `task.created`... (`tasks/events/task.events.ts`), escutados por `@OnEvent` assíncronos (`projects/listeners/task-events.listener.ts`). `EventEmitterModule` no `app.module.ts`.                                      |
| Lacunas de eventos     | O pomodoro (`pomodoro/pomodoro.service.ts`) e "pular ocorrência" de hábito (`completion.service.ts` `handleTaskSkipped`) **não emitem evento**. `task.status_moved` existe mas nunca é emitido.                                                                  |
| Streaks                | `tasks/services/monitoring/habits.service.ts`: streak por ocorrência; pular mantém a sequência (já é um "congelamento" grátis).                                                                                                                                  |
| Saguão                 | "Missões do Dia" no balcão (`features/hall/composables/useDailyMissions.ts`, hoje só as 3 primeiras tarefas), `GuildReceptionDesk.vue` (Registro do Aventureiro, com **XP falso**: `concluídas × 100`), `GuildNpcSpeechBubble.vue`, `GuildDiegeticHotspots.vue`. |
| Interface              | `ScrollPanel.vue`, `UiRibbonMedal`, `UiWaxSeal`, `UiParchmentCard`, `notify`, som de moedas (`hallSounds.playCoinsSound`), animação de loot já pronta e desligada em `CompletionFeedbackModal.vue`.                                                              |
| Usuário                | Sem login: `getUserId()` (`default-user`). Por usuário: `settings`, `task_templates`, `pomodoro_sessions`. Globais: tarefas e projetos.                                                                                                                          |
| Modelos                | `Backend/src/templates` (tarefa e hábito): o loot da Onda D vira modelo.                                                                                                                                                                                         |

## 3. Fundação pensada para as Fases 7 e 10

O desenho abaixo é o que faz a Fase 6 adiantar as próximas em vez de ser refeita por elas.

### 3.1 Um módulo que só escuta

- `Backend/src/gamification/` (módulo novo) **só reage a eventos** (`@OnEvent`), como o `ProjectsModule` já faz.
  `tasks`, `pomodoro` e `projects` nunca chamam a gamificação. É o que a Fase 7 pede no item 2 ("recálculos de
  gamificação, XP e streaks em listeners desacoplados").
- Imports sempre no topo do arquivo do módulo e um teste que **carrega o módulo** (lição da Fase 5).

### 3.2 Livro-razão (`game_ledger`)

- Coleção **append-only** por `userId`. Cada ganho ou perda é um lançamento:
  `kind` (`xp`, `coins`, `hp`, `streak-freeze`, `reward-redeemed`...), `amount`, `source` (`event`, `refId`),
  `idempotencyKey` (índice único), `rulesVersion`, `createdAt`, `meta`.
- Reprocessar o mesmo evento **não duplica** (a chave é, por exemplo, `task.completed:<taskId>`).
- Nada é apagado nem editado: correções entram como lançamentos de ajuste.
- Ganho: auditoria, **reexecução determinística** (Fase 10, item 5) e base pronta para a projeção CQRS
  (Fase 7, item 7).

### 3.3 Projeção do personagem (`character_state`) e snapshot

- Um documento por usuário, **recalculável a qualquer hora dobrando o razão** (`rebuild`).
- Campos: `level`, `xp`, `xpToNext`, `coins`, `hp`, `maxHp`, `mood` (do check-in), `streak`, `freezesLeft`,
  `achievements`, `modifiers` ativos, e **reservados** `energy`, `mana`, `sanity` (nulos até a Fase 14).
- `GET /character/:userId` devolve um **snapshot versionado** (`schemaVersion`) sem dados brutos. É o contrato
  que a Fase 10 consome (item 21) e o WebSocket dela repassa.

### 3.4 Motor de regras puro e versionado

- `reward-rules.util.ts`: funções puras com `RULES_VERSION`. XP e moedas por **impacto**: dificuldade,
  pomodoros planejados e feitos, tempo em foco, conclusão de tarefa-chave (marco, onda atual).
- **Retornos decrescentes** para rajadas de tarefas triviais no mesmo dia (item 24).
- Pesos num único objeto, ajustáveis nas configurações, cobertos por testes de tabela (como os pesos do plano
  do dia).
- A curva de nível fica no mesmo arquivo (`levelForXp`, `xpForLevel`).

### 3.5 Modificadores plugáveis (`RewardModifier`)

- Interface única: recebe o lançamento proposto e o contexto, devolve o lançamento ajustado e a explicação.
- Implementações desta fase: **modo Gentil** (zera perdas), **vitórias pequenas** (reforço maior em tarefas
  fáceis por 24 a 72 h), **foco profundo** (multiplicador), **recompensa variável** (bônus surpresa por faixa).
- É a mesma forma que a Fase 10 usa para `CharacterClass` (Strategy, itens 22 a 25 e 39): trocar a classe é
  trocar a lista de modificadores, sem `if/else` espalhado.

### 3.6 Eventos novos

| Evento                    | Quem emite                   | Para quê agora                          | Para quê depois                            |
| ------------------------- | ---------------------------- | --------------------------------------- | ------------------------------------------ |
| `pomodoro.session_logged` | `PomodoroService.create`     | XP por foco, multiplicador de foco      | Entrada do FSM de combate (Fase 10, 7 a 9) |
| `task.recurring_skipped`  | `completion.service` (pular) | Streak e missões sem perder a sequência | Narrativa de constância (Fase 10, 31)      |
| `character.checked_in`    | gamificação (check-in)       | Estado do personagem, missões           | Estados `INTERRUPTED`/`FLOW` (Fase 10)     |
| `game.reward_granted`     | gamificação                  | Aviso e som na tela                     | WebSocket de combate (Fase 10, 7)          |
| `game.level_up`           | gamificação                  | Aviso de nível                          | Desbloqueios de skill tree (Fase 10, 38)   |

### 3.7 Fonte única de streak

- Streak **diário do usuário** (dias com pelo menos uma conclusão ou foco) calculado por um serviço só, que
  reaproveita a lógica de `habits.service.ts` e o dia local do cliente (como no plano do dia).
- A Fase 10 (item 31) **só lê** esse streak.

### 3.8 Conquistas por evidência

- Catálogo como **dado** (`achievements.catalog.ts`): id, nome, descrição, critério sobre o razão, as sessões
  e as tarefas (por exemplo "10 focos completos", "uma tarefa difícil por dia por 5 dias").
- O mesmo avaliador de critérios vira o **desbloqueio das skill trees** da Fase 10 (itens 38 e 41).

### 3.9 Ciclo

- Entidade `cycle` (projeto ou sprint; aberto, concluído ou encerrado; relatório de legado). Base da
  meta-progressão roguelite da Fase 10 (item 40).

### 3.10 Mapa de motivação (Octalysis)

- `motivation-map.ts`: cada mecânica → Core Drive (1 a 8), White ou Black Hat, intensidade e como desligar.
  Fica como dado versionado e aparece numa página "Como o jogo funciona" (itens 21 e 22).

### 3.11 Configurações novas

Padrões espelhados no Front (`useSettings.ts`) e no Back (`settings.defaults.ts`), como na Fase 5:
`gamificationEnabled` (ligado), `gamificationPaused`, `penaltiesEnabled` (ligado), `gentleMode`, `hpGraceHours`,
`hpLossPerDay`, `variableRewardsTier` (`off`/`light`/`medium`/`high`), `streakFreezesPerMonth`, pesos das regras.

## 4. Onda 0 — Fundação (itens 1, 21, 22, 23)

**Entrega:** o razão recebe lançamentos dos eventos reais e o snapshot do personagem substitui o XP falso.

- [x] Módulo `gamification` (listeners, serviço do razão, projeção, controlador), registrado no `app.module.ts`,
      com teste que carrega o módulo.
- [x] `game_ledger` (esquema, índice único em `idempotencyKey`, índice por `userId` e data) e `character_state`.
- [x] `reward-rules.util.ts` com `RULES_VERSION`, XP e moedas por impacto e curva de nível; testes de tabela
      (fácil × difícil, com e sem pomodoros, retornos decrescentes, nível nas viradas).
- [x] Emitir `pomodoro.session_logged` e `task.recurring_skipped`.
- [x] Listeners: `task.completed` e `pomodoro.session_logged` viram lançamentos (idempotentes).
- [x] `GET /character/:userId` (snapshot versionado) e `POST /character/:userId/rebuild` (refaz a projeção).
- [x] Configurações novas (Back e Front) e a seção "Gamificação" no diálogo de configurações: ligar, pausar.
- [x] Pausado ou desligado: nenhum lançamento novo; o snapshot diz `paused`.
- [x] Migração opcional: lançamentos retroativos das tarefas já concluídas (idempotentes, rodam uma vez).
      Escrita e testada (`POST /character/:userId/backfill`), **não executada** (pendente: P-03).
- [x] `motivation-map.ts` (com White/Black Hat e Left/Right Brain) e "Como o jogo funciona" (itens 21 e 22),
      um pergaminho aberto pela seção Jogo das configurações.
- [x] Frontend: `useCharacter` (estado único, como o `useSettings`); o balcão do saguão passa a ler o snapshot.
- [x] Testes: idempotência, rebuild igual à projeção incremental, pausa, eventos sem `userId` (usa o padrão).

## 5. Onda A — Personagem (itens 2, 3, 4, 5, 9)

**Entrega:** marcar como está o dia e ver o personagem reagir; XP, nível, moedas e HP de verdade.

- [x] Check-in manual "produtivo, neutro ou distração" (`POST /character/:userId/check-in`), no saguão e no
      painel do pomodoro; no máximo um por hora; emite `character.checked_in`. Fora do saguão e do pomodoro:
      pendente (P-02).
- [x] Ficha do Aventureiro no balcão (`GuildReceptionDesk.vue`): nível com barra de XP, moedas, HP, estado
      do check-in, streak; estados visuais com selos e medalhas existentes (sem arte nova).
- [x] Curva de nível (item 9) e aviso de subida de nível (`game.level_up`, som e pergaminho).
- [x] HP (item 4): perde por prazo vencido ou dia sem nenhuma ação, só depois do período de graça
      (`hpGraceHours`), em passos pequenos (`hpLossPerDay`); recupera com conclusões e focos; nunca abaixo de 1.
- [x] Modo Gentil e "desligar penalidades" (item 5): zeram as perdas sem apagar o histórico.
- [x] O NPC do saguão comenta o estado (`GuildNpcSpeechBubble.vue`) com frases tiradas do snapshot.
- [x] Testes: graça exata, perda por dia, piso de HP, Gentil, check-in repetido na mesma hora.

## 6. Onda B — Recompensas (itens 6, 7, 11, 18, 24, 25)

**Entrega:** trocar moedas por recompensas que você mesmo define, com bônus surpresa e foco profundo valendo mais.

- [x] CRUD de recompensas (item 6): nome, preço em moedas, limite por semana; por usuário.
- [x] Loja (item 7): comprar gera um lançamento `reward-redeemed`; sem saldo, o botão explica quanto falta.
      Fica na Taverna da Guilda (`/shop`), atrás da porta do fundo do saguão, com atalho na ficha (P-01, 05/12).
- [x] Bônus surpresa (item 11) e faixas leve, média e alta (item 18), com aviso claro de que está ligado;
      sorteio determinístico por semente (`idempotencyKey`), para o rebuild dar o mesmo resultado.
- [x] Multiplicador de foco profundo (item 25): tarefa com pomodoros completos ou bloco longo rende mais que
      várias triviais; regra e pesos visíveis.
- [x] Anti-gaming (item 24): rajada de tarefas triviais tem retorno decrescente, aviso "isso está virando
      ruído" e sugestão de 1 tarefa profunda (opt-in).
- [x] Testes: preço e saldo, limite semanal, sorteio reproduzível, decaimento, multiplicador.

## 7. Onda C — Consistência (itens 8, 10, 19, 20)

**Entrega:** missões do dia e da semana com recompensa, streak que perdoa e conquistas.

- [x] Missões diárias e semanais (item 10): escolhidas pelas regras, nunca obrigatórias, com recompensa ao
      completar; ficam na Ficha do Aventureiro, que a folha "Missões do Dia" do balcão abre. A folha continua com as
      3 tarefas de sempre (ligar recompensa a elas: pendente, P-04).
- [x] Streak diário do usuário (fonte única, seção 3.7).
- [x] Congelar streak (item 19): 1 a 2 por mês, gasto automático num dia sem ação, visível na ficha.
- [x] Modo vitórias pequenas (item 20): depois de 3 dias de baixa conclusão, oferecer (opt-in) 24 a 72 h com
      missões fáceis e reforço maior.
- [x] Conquistas (item 8): catálogo por evidência, medalhas na ficha, aviso ao ganhar.
- [x] Testes: virada de dia local, congelamento no mês, oferta do modo e expiração, critérios de conquista.

## 8. Onda D — Ciclos e loot enxutos (itens 13 a 17)

**Entrega:** encerrar com dignidade o que falhou e guardar o que vale reaproveitar.

- [x] Ciclo (item 13): "encerrar ciclo" de um projeto que falhou, por decisão sua (sem game over automático),
      na capa do projeto. O projeto e as tarefas não mudam (o que fazer com eles: pendente, P-05).
- [x] Relatório de legado (item 14): o que foi feito, decisões, causas e aprendizados, montado pelas regras a
      partir das tarefas, ondas e sessões (a IA fica para a Fase 10).
- [x] Preservar a agência (item 15): XP e conquistas ficam (configurável); só bônus de curto prazo se perdem.
- [x] Loot (item 16): ao concluir uma tarefa difícil ou um marco, oferecer guardar um pacote (nota + passos)
      que vira modelo (reaproveita `templates`); liga a animação de loot já existente.
- [x] Lista de loot (item 17): busca e tags; "usar" cria uma tarefa nova com o pacote. Abre em Configurações →
      Jogo até ter um lugar no saguão (pendente, P-06).
- [x] Testes: encerrar e reabrir ciclo, legado sem dados, loot vira modelo.

## 9. Ganchos para as fases futuras

| Peça da Fase 6                            | Adianta                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Livro-razão e projeção                    | Fase 7: listeners desacoplados (2) e projeções de leitura (7). Fase 10: reexecução determinística (5). |
| Módulo que só escuta                      | Fase 7: barramento de eventos (1) e `TaskGamificationContext` (4).                                     |
| Snapshot versionado com campos reservados | Fase 10: status do personagem para Frontend e WebSocket (21). Fase 14: energia, mana, sanidade.        |
| `pomodoro.session_logged`                 | Fase 10: entrada do FSM de combate (7 a 9).                                                            |
| `RewardModifier`                          | Fase 10: classes por Strategy (22 a 25) e classes metodológicas (39).                                  |
| Conquistas por evidência                  | Fase 10: skill trees (38) e desbloqueios por evidência (41).                                           |
| Ciclo e legado                            | Fase 10: meta-progressão roguelite (40).                                                               |
| Streak único                              | Fase 10: streaks no contexto narrativo sem duplicar lógica (31).                                       |
| Check-in e estado                         | Fase 10: estados `INTERRUPTED` e `FLOW_STATE` (8 a 10). Fase 9: âncoras e rotina.                      |

## 10. Regras de trabalho

- **Testes antes da regra** nos pontos de economia (regras, curva, HP, streak, sorteio): função pura primeiro.
- **Quebras propositais** nos testes de regra; vitest pelo PowerShell com `C:\` maiúsculo.
- **Uma branch e um PR por onda**, com os checks do GitHub antes do merge.
- **Commits** em inglês, Conventional Commits, linhas até 100 caracteres.
- **Módulos Nest**: imports no topo e teste que carrega o módulo.
- **Nunca chamar o Gemini** (nem nos testes nem na economia).
- Pesos, curvas e limiares num único lugar, com testes de tabela.
- Depois de cada onda: atualizar `REQUISITOS.md` e este arquivo.

## 11. Perguntas em aberto

- [ ] Curva de nível: quanto XP por nível (linear, quadrática suave)?
- [ ] Preço sugerido das primeiras recompensas e quantas moedas uma tarefa média rende.
- [ ] Faixas da recompensa variável (chance e tamanho do bônus por faixa).
- [ ] Onde fica a loja no saguão (balcão, caneca ou outro ponto).
- [ ] O check-in também aparece fora do saguão (mural, tela de foco)?

## 12. O herói do notebook e a unificação (05/12/2026)

Em paralelo, no notebook, a "onda 1" ganhou o **herói**: arte por tier (Aprendiz a Lendário), equipamento, corpo vivo
(peso, energia e exercício só no navegador), medalhão no estandarte e a ficha do herói, mais um módulo `player` com
o próprio livro de XP e check-in. As duas linhas foram unidas assim (decisões do usuário):

| Tema            | Decisão                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fonte do XP     | **A gamificação daqui** (`game_ledger`): XP, moedas, HP, check-in, streak, missões e conquistas. O `player` não dá mais XP.                                                           |
| Herói           | `GET /player/:userId` virou a **vista do herói**: nível, XP, humor e últimos ganhos vêm do snapshot; o **equipamento** continua lá.                                                   |
| Curva de nível  | A do herói, **100·nível^1,35**, dentro do motor de regras (`xpToNextLevel`); Backend e Frontend conferem a mesma tabela.                                                              |
| Valor das ações | O **XP por impacto** daqui (dificuldade, foco real, tarefa-chave, retorno decrescente): itens 23 a 25.                                                                                |
| Ficha           | **Uma só, a do herói** (medalhão): ganhou vida, moedas e Loja, streak, missões, conquistas, vitórias pequenas e histórico (`HeroGameSections.vue`). O balcão voltou a ser o Registro. |
| Check-in        | O da gamificação (no máximo um por hora); o herói usa as palavras dele (`produtivo`, `neutro`, `distracao`) e o servidor traduz.                                                      |
| XP antigo       | Importação idempotente do `player_xp` (`POST /character/:userId/import-player-xp`, simula por padrão; `?dryRun=false` grava).                                                         |
| Sessão repetida | A chave do XP de foco é usuário + tipo + início (a fila do pomodoro pode reenviar a mesma sessão), a mesma do livro antigo do herói.                                                  |

## 13. Resumo dos itens

| #   | Item                                       | Onda | Esforço |
| --- | ------------------------------------------ | :--: | :-----: |
| 1   | Opt-in e pausa                             |  0   |    P    |
| 2   | Check-in manual                            |  A   |    P    |
| 3   | Personagem que muda com o check-in         |  A   |    M    |
| 4   | HP com período de graça                    |  A   |    M    |
| 5   | Modo Gentil                                |  A   |    P    |
| 6   | CRUD de recompensas                        |  B   |    P    |
| 7   | Loja                                       |  B   |    M    |
| 8   | Conquistas                                 |  C   |    M    |
| 9   | Avatar que evolui com XP (nível)           |  A   |    P    |
| 10  | Missões e streaks                          |  C   |    M    |
| 11  | Recompensa surpresa                        |  B   |    P    |
| 12  | ~~Login~~ (saiu da fase, com o release)    |  —   |    —    |
| 13  | Encerrar ciclo                             |  D   |    M    |
| 14  | Relatório de legado                        |  D   |    M    |
| 15  | Preservar XP e loot no ciclo               |  D   |    P    |
| 16  | Loot de conhecimento                       |  D   |    M    |
| 17  | Lista de loot                              |  D   |    P    |
| 18  | Recompensa variável por faixa              |  B   |    P    |
| 19  | Congelar streak                            |  C   |    P    |
| 20  | Modo vitórias pequenas                     |  C   |    M    |
| 21  | Mapa Octalysis                             |  0   |    P    |
| 22  | White Hat primeiro, Black Hat com controle |  0   |    P    |
| 23  | Recompensa por impacto                     |  0   |    M    |
| 24  | Anti-gaming                                |  B   |    M    |
| 25  | Multiplicador de foco profundo             |  B   |    P    |

P = pequeno, M = médio, G = grande. A Onda 0 é a maior (fundação); as demais ficam em média ou pequena por
causa dela.
