# ADR-047: Nivelamento dinâmico para Flow e correção "foi fácil / foi difícil" (Fase 16)

- **Status**: ✅ Aceito (28/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

Os itens 18 e 21 da Fase 16 pedem nivelamento dinâmico para Flow (evitar tédio e sobrecarga calibrando desafio e meta pelo
histórico) e auditoria transparente: o painel "Por que o app sugeriu isso?" já explicava as heurísticas com toggles por
módulo, mas faltava o nivelamento em si e o botão rápido de correção **"isso foi fácil / isso foi difícil"**.

## Decisão

- **Regras puras e auditáveis, sem IA nem caixa-preta.** O índice de Flow (`-1` fácil demais a `+1` puxado demais) cruza
  três sinais dos últimos 28 dias, com meia-vida de 14 dias:
  1. **Correções explícitas da pessoa (`flow_feedback`, peso 1,5):** `"Foi fácil"` (`-1`), `"Na medida"` (`0`) e
     `"Foi difícil"` (`+1`). Funciona mesmo com a gamificação desligada.
  2. **Esforço percebido respondido (`effort_logs`, RPE 1–10, peso 1,0):** `RPE ≤ 3` alivia (`-0,8`), `RPE ≥ 8` puxa
     (`+0,8`), `4–7` indica equilíbrio (`0`).
  3. **Fricção observada em tarefas concluídas (peso 0,6):** 2+ adiamentos ou tempo real ≥ 1,8× do planejado (`+0,7`).
- **Só sugere depois de base mínima.** Com menos de 5 sinais recentes, o estado fica em `learning` e nada muda. A partir
  de 5 sinais, classifica em `bored` (≤ −0,35: sugere +10% de meta e um degrau acima de dificuldade), `flow` (equilíbrio) ou
  `anxious` (≥ +0,35: sugere −15% de meta e tarefas mais acessíveis).
- **Empurrão leve e desligável no Plano do dia.** Quando `flow-leveling` está ligado em `mutedSuggestions` e o estado está
  em `bored` ou `anxious`, tarefas que combinam com a faixa sugerida ganham `+6` pontos (menos que qualquer prazo e menos que
  o plano de ciclo), com razão legível (`"Desafio na medida"` ou `"Mais leve para o ritmo atual"`) e link direto para
  "Por que o app sugeriu isso?" levando os sinais exatos (`whyDetail`).
- **Correção com 1 toque e reset seguro.** Ao concluir uma tarefa (`CompletionFeedbackModal`), `FlowFeedbackBar` oferece
  `"Foi fácil"`, `"Na medida"` e `"Foi difícil"`. Na Evolução → Tarefas (`FlowLevelingPanel`), a pessoa vê cada sinal que
  pesou, pode corrigir vereditos recentes ou zerar a calibração (`DELETE /mirror/flow/feedback`, marcando `forgotten: true`
  sem apagar histórico bruto).

## Onde no código

- `Backend/src/mirror/rules/flow-leveling.util.ts`: regras puras, decaimento, zonas e `matchesFlowTarget`.
- `Backend/src/mirror/schemas/flow-feedback.schema.ts`, `flow-leveling.service.ts` e `flow-leveling.module.ts`.
- Rotas `GET /mirror/flow`, `POST /mirror/flow/feedback` e `DELETE /mirror/flow/feedback` em `mirror.controller.ts`.
- `Backend/src/projects/services/planning/day-plan.util.ts` e `day-plan.service.ts`: peso `flowMatch` e `flowHint`.
- `Backend/src/settings/muted-suggestions.ts` e `Backend/src/data-export/data-export.catalog.ts` (`calibracaoDeFlow`).
- `Frontend/features/mirror/components/FlowFeedbackBar.vue`, `FlowLevelingPanel.vue` e `utils/flowLeveling.ts`.
- `Frontend/composables/utils/suggestions.ts` (`flow-leveling`), `CompletionFeedbackModal.vue`, `EvolutionRoom.vue` e
  `AgendaPlan.vue`.

## Consequências

- Nada é alterado automaticamente no prazo, dificuldade ou meta de uma tarefa sem a pessoa decidir.
- A coleção `flow_feedback` entra no "Exportar tudo" (`calibracaoDeFlow`) e respeita o isolamento por sessão (`ADR-025`).

## ADRs Relacionadas

- [ADR-034](034-learning-what-helps-to-start.md) · [ADR-046](046-work-periodization-and-recovery-days.md)
