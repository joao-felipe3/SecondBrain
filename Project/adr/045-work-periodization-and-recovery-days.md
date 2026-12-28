# ADR-045: Periodização de semanas e dias de recuperação no plano de ciclo (Fase 15B)

- **Status**: ✅ Aceito (28/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

O item 22 da Fase 15B pede periodização do trabalho mental — semanas pesadas, médias e leves (deload) e dias de recuperação
deliberada — integrada aos tipos de trabalho ([ADR-026](026-work-types-from-projects.md)), aos Blocos Maker (Fases 9 e 12) e
às Quests de Recuperação (Fase 14). Até aqui existiam a semana leve sugerida por fadiga
([ADR-028](028-light-week-suggestion.md)) e o plano de 4 a 8 semanas com metas fixas ([ADR-031](031-cycle-plan.md)).

## Decisão

- **Tudo mora no mesmo plano de ciclo (`cycle_plans`).** Não há um segundo planejamento separado: quem já usa o plano de 4, 6
  ou 8 semanas pode escolher entre ritmo **Constante** (todas médias, padrão retrocompatível) ou **Ondas com deload**, e
  ajustar qualquer semana individualmente.
- **Três intensidades de semana:**
  - **Média (`medium`):** 100% da meta, 100% da capacidade no Plano do dia e Bloco Maker sugerido de 90 min.
  - **Pesada (`heavy`):** 120% da meta semanal (respeitando o teto), 100% da capacidade (o app não inventa horas que a rotina
    não tem) e Bloco Maker sugerido de 120 min.
  - **Leve / deload (`light`):** 70% da meta, 70% da capacidade no Plano do dia e no ajuste da semana, e Bloco Maker sugerido
    de 60 min.
- **Proteção contra fadiga sempre vence.** Se a pessoa aceitar uma semana leve sugerida pela carga (ADR-028) no meio de uma
  semana pesada planejada, vale o menor fator (70%). Reduções de capacidade (Survival, semana leve e dia de recuperação)
  nunca se somam: vale o menor multiplicador.
- **Dias de recuperação deliberada.** A pessoa pode escolher até 3 dias fixos na semana (`recoveryWeekdays`) e marcar ou
  desmarcar qualquer dia pontualmente (`POST /mirror/plan/recovery-day`). Num dia de recuperação:
  - a capacidade do Plano do dia e do ajuste da semana cai para 50% (mostrada no Orçamento como `Recuperação: 50%`);
  - missões pesadas saem das sugestões (`lightDay.reason = 'recovery'`), sem bloquear nenhuma tarefa;
  - o Bloco Maker abre sugerindo 60 min com lembrete gentil e botão de 1 toque para abrir as **Quests de Recuperação** da
    Fase 14 (`RecoveryDialog`), também disponíveis no Gabinete do Dia, Agenda e Evolução → Ritmo.
- **Sem punição nem cobrança.** Não cumprir uma semana pesada ou desmarcar um dia de recuperação não gera perda de XP, HP ou
  sequência.

## Onde no código

- `Backend/src/mirror/rules/cycle-plan.util.ts`: intensidades, presets de ondas, `cycleDayOn`, `isRecoveryDay`, `weekGoal` e
  `combineCapacityFactor`.
- `Backend/src/mirror/schemas/cycle-plan.schema.ts`, `cycle-plan.service.ts` e `mirror.controller.ts`: campos
  `weekKinds`, `recoveryWeekdays`, `recoveryDates`, `skipRecoveryDates`, contagem de `makerBlocks` e rota
  `POST /mirror/plan/recovery-day`.
- `Backend/src/gamification/services/effort.service.ts`, `Backend/src/projects/services/planning/day-plan.*` e
  `week-fit.service.ts`: capacidade reduzida em semanas leves/dias de recuperação e `lightDay.reason = 'recovery'`.
- `Frontend/features/mirror/components/CyclePlanForm.vue`, `CyclePlanPanel.vue`, `CyclePlanLine.vue` e `RecoveryDayLine.vue`:
  configuração das ondas, dias de recuperação e atalho para Quests de Recuperação.
- `Frontend/features/day/components/DayRoom.vue`, `DayBudgetSheet.vue`, `DayNow.vue`, `PhoneDay.vue`,
  `Frontend/features/pomodoro/composables/useMakerBlock.ts` e `MakerBlockDialog.vue`: sugestão de duração do Bloco Maker e
  lembrete de recuperação.

## Consequências

- Planos antigos sem `weekKinds` ou `recoveryWeekdays` continuam valendo exatamente como antes (ritmo constante).
- O mesmo motor de ciclos (semanas pesadas/médias/leves e dias de recuperação) serve de referência para o treino físico da
  Fase 19, mantendo telas e nomes separados.

## ADRs Relacionadas

- [ADR-026](026-work-types-from-projects.md) · [ADR-028](028-light-week-suggestion.md) ·
  [ADR-031](031-cycle-plan.md) · [ADR-032](032-week-adjustments.md)
