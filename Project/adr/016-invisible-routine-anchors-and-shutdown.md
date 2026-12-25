# ADR-016: Rotina Invisível, âncoras, Durabilidade e ritual de encerramento

## Contexto

O plano do dia partia de um dia em branco ("falácia da tábula rasa"): a capacidade era um número fixo, manutenção
(sono, comida, ordem) não aparecia em lugar nenhum e o que sobrava no fim do dia continuava cobrando atenção. A Fase 9
precisava de um orçamento real, de gatilhos por evento da rotina e de um jeito de fechar o dia sem punir.

## Decisão

1. **A Rotina Invisível é entidade própria** (`RoutineBlock`, repetição semanal com exceções), não tarefa recorrente:
   não gera XP, instâncias nem ruído nas listas. Horários são minutos do relógio de parede; o dia chega do cliente
   como chave `AAAA-MM-DD`.
2. **Âncora é um bloco da rotina marcado como tal.** Concluir é um toque manual; sem toque, fica "não registrada" e
   nada é bloqueado nem punido. O Combo X2 é um `RewardModifier` (ADR-011), com pilha de até 3 tarefas. Marcada mais
   de 30 min depois do fim do horário, a âncora vale como feita, mas não dá Combo. Uma refeição também aceita "Pulei".
3. **Durabilidade é média de sinais diários** por pilar (7 dias, dia sem dado não conta), não saldo acumulado. A
   Alimentação do dia é a média das refeições respondidas (feita 100, pulada 30). A exceção é a Ordem: um dia fechado
   sem nenhum Upkeep vale 30, porque só ela não tem pergunta própria e, sem isso, a barra nunca chegaria à avaria.
   Hoje, ausência, dias sem abrir o app e jogo em pausa não contam, e ligar ou voltar recomeça a contagem. A
   penalidade é única no pipeline (só a pior vale, piso ×0,5) e o interruptor nasce desligado.
4. **Bloco Maker é um `kind` do pomodoro**, sem tabela nova de sessão.
5. **Guardar é um atributo da tarefa** (`shelf: 'parked' | 'archived'`), não uma lista à parte: o plano do dia e os
   lembretes filtram por ele e a revisão semanal devolve. O encerramento é idempotente por `(userId, dia)`.
6. **IA só sob pedido e com saída de emergência.** "Quebrar com IA" usa o contexto da tarefa e uma dica digitada,
   com limite diário e queda para o preenchimento manual (ADR-014).
7. **A tela `/day` segue o padrão de cena** (arte 3840×2161, retângulos em fração). As engrenagens são WebGL próprio,
   com geometria pura separada do desenho; sem WebGL a parede fica lisa e o editor da rotina abre por botões.
8. **A dívida de manutenção só mexe nas sugestões.** Enquanto ela durar, as missões pesadas saem do plano do dia pela
   mesma regra do dia leve (Survival e Sanidade crítica) e dão lugar à manutenção. As que vencem hoje, estão atrasadas
   ou já têm janela ficam. "Mostrar mesmo assim" vale até amanhã, e abrir ou começar uma missão nunca é bloqueado.

## Drivers

- Esquecer de registrar não pode derrubar o usuário (média sem os dias vazios, âncora sem punição).
- Créditos de IA são finitos: nada é gerado sem clique.
- Reaproveitar o que já existia (eventos de domínio, pipeline de recompensa, pomodoro, cena das outras salas).

## Onde no código

- Backend: `src/routine/` (orçamento, âncoras, `closing/`), `src/gamification/services/durability.service.ts`,
  `src/ai/services/tasks/split-steps-ai.service.ts`, `src/shared/events/routine.events.ts`.
- Frontend: `features/day/` (cena, editor, encerramento, `useGears.ts`), `features/durability/`,
  `features/pomodoro/` (Bloco Maker), `composables/utils/dayAllocation.ts`.

## Consequências

- Positivas: o orçamento do dia é real; pendências saem da vista sem se perder; os cálculos são funções puras.
- Trade-offs: a alocação das missões nas janelas é rascunho do navegador (`localStorage`); a janela do Combo (30 min)
  é constante em `ANCHOR_TUNING`, não configuração do usuário; os lembretes só disparam com o app aberto (push fica
  para a Fase 10); os limites diários de IA são em memória e zeram se o servidor reiniciar.
- `/day` tem duas visões no desktop: "agora" (padrão, uma Quest de cada vez, calculada por `nowState`) e o dia
  inteiro (linha do tempo). A última usada fica no aparelho. Isso separa a tela do calendário: ele planeja, ela
  executa. No celular continua a lista.
- Mover e reordenar (`dayMoves`): arrastar com SortableJS (dependência nova) ou, sem arrastar, com ↑ ↓ ✕ e "toque na
  missão, toque na janela" (WCAG 2.2, 2.5.7). Janela cheia empurra o excedente para a seguinte, com "Desfazer".
- "Atrasei, reorganizar" e "Distribuir dia" de hoje gravam a hora a partir da qual o dia vale; antes dela não se
  planeja. Como a alocação, essa hora fica só no aparelho. "Mandar para amanhã" só muda o prazo de quem vence hoje
  ou não tem prazo.
- O "planejado × feito" usa as sessões de foco já registradas (`GET /pomodoro/sessions`), sem mudança no Backend. No
  "agora", o relógio do dia fica no lugar do orçamento.
- O bloqueio das tarefas ancoradas vale na tela `/day` (bandeja, distribuição e painel da âncora). O mural de
  missões não mostra o cadeado.
- Em telas ultralargas (2560×1080) a roda de cima fica em parte atrás da barra de navegação.

## Validação

Backend: 223 suítes, 2116 testes. Frontend: 150 arquivos, 1680 testes. `vue-tsc`, lint sem erros e build dos dois.
Telas conferidas em 1920×940, 2560×1080 e celular (390×844).

## ADRs Relacionadas

[ADR-011](011-domain-events-bus.md),
[ADR-014](014-prompt-registry-and-ai-guardrails.md), [ADR-015](015-hero-actor-and-stage.md)
