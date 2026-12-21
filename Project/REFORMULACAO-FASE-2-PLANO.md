# Reformulação da Fase 2 — Criação Unificada no Formulário, IA sob demanda e Ficha da Tarefa

> **Escopo:** Reformular o fluxo de criação/edição de tarefas e todas as abas/modais da Fase 2, mantendo o **Kanban** (`KanbanBoard.vue`) intacto.
> **Base:** Decisões fechadas em `19/12/2026`.

## Decisões tomadas

1. **Fluxo único de criação (sem Quick Add):** o usuário decidiu remover a UI do Quick Add (`QuickAddDialog` global e o botão `Rápida n` do Mural), pois o formulário completo na ficha (`ZoomedContent` + `TaskForm`) já é mais claro e evita duplicação.
   - Os utilitários compartilhados (`quickAddParser.ts` para `todayKey` e `quickAddAiMaxPerDay` nas configurações) permanecem para não quebrar `/day`, `WeeklyReviewDialog` e `SettingsDialog`.
2. **Geração com LLM completa e sob demanda:** botão **✨** dentro de cada aba relevante (Descrição / Critério de Sucesso, Checklist, PERT e Sub-passos), aproveitando `PromptRegistry` + Zod + fallback determinístico local.
3. **Revisão visual completa da Fase 2 (exceto Kanban):** padronização estética (pergaminho/madeira/alto contraste) de todas as abas e componentes da ficha da tarefa.
4. **Estrutura da ficha da tarefa (`ZoomedContent.vue`) consolidada em 5 abas focadas:**
   1. **Geral** (`Editar` + Descrição + Critério de Sucesso / Definição de Pronto + botão ✨ IA)
   2. **Checklist** (+ geração/expansão de checklist com ✨ IA)
   3. **Tempo & PERT** (+ sugestão PERT com ✨ IA e cálculo claro de TE/deadline)
   4. **Contexto** (`Valor` + `Lineage` unificados)
   5. **Histórico & Foco** (`Histórico` + `Feedback` + `WOOP` unificados)
5. **Modal de Feedback Pós-Conclusão (`CompletionFeedbackModal.vue`):** resiliente com fallback determinístico local caso a IA falhe ou devolva formato inválido (eliminando `"Resposta de feedback em formato inválido."`), visual pergaminho limpo e botão **"Pular agora"**.
6. **Replanejamento de `Task Type` (`microTaskType`) + `Kind` (`kind`) — fim da redundância:**
   - O problema atual: `microTaskType` mistura **recorrência** (`habit`) com **dica técnica de tamanho para IA** (`subtask`, `quick`, `complex`), enquanto `kind` (`quest` | `upkeep`) já define a **natureza de jogo** da tarefa.
   - Nova separação clara na UI e na lógica:
     1. **Natureza (`kind`) — único seletor principal:** `Quest` (avanço de projeto/objetivo) ou `Upkeep` (manutenção da vida/casa, com `pillar`: `sleep` | `food` | `order`).
     2. **Recorrência (`Hábito recorrente`):** toggle separado e ortogonal a `kind` (um `Upkeep` pode ser hábito ou pontual; uma `Quest` pode ser hábito ou pontual). Internamente continua gravando `microTaskType: 'habit'` quando ativo para manter compatibilidade total com `HabitPreview`, `habitTabs`, lembretes, `calendarDays.ts`, `kanbanRules.ts` e queries do `TaskRepository`.
     3. **Granularidade para IA (`subtask` / `quick` / `complex`) — derivada automaticamente:** sai do formulário principal (sem jargão técnico para o usuário). Quando não for hábito, o backend/serviço deriva automaticamente a granularidade a partir de `pomodorosPlanned`, `difficult` e `pertExpectedMinutes` (`<= 1` pomodoro → `quick`, `>= 4` pomodoros ou `difficult >= 3` → `complex`, senão `subtask`).
   - O campo `microTaskType` permanece aceito no DTO/schema para retrocompatibilidade com tarefas antigas e serviços de planejamento.

---

## Fatias de Execução

### Fatia A — Remoção da UI do Quick Add ✅
- Removido `<QuickAddDialog />` de `Frontend/app.vue`.
- Removidos os botões `Rápida n` (desktop) e `Rápida` (mobile) e o watcher `setQuickAddDefaultProject` de `Frontend/features/tasks/components/page/TasksMural.vue`.
- Removidos `QuickAddInlineBar.vue`, `QuickAddInlineBar.css` e `quick-add-inline-bar.spec.ts`.

### Fatia B — Endpoints & Prompts de IA sob demanda (Backend) ✅
- Reutilizar `ChecklistAiService` (`tasks.checklist` / `tasks.checklist-with-history`) e `SplitStepsAiService` (`tasks.split-steps`), mais o novo prompt `tasks.enrich` com schema Zod.
- Incluir helper determinístico para derivar a granularidade efetiva (`habit` | `quick` | `complex` | `subtask`) a partir de `kind`, `pomodorosPlanned`, `difficult` e `microTaskType` legado.
- Adicionar endpoints limpos em `tasks`:
  - `POST /tasks/:id/ai/checklist`: gera ou complementa itens de checklist padrão ouro (com Zod + fallback local determinístico). Aceita `hint`, `apply`, `mode: 'replace' | 'append'`.
  - `POST /tasks/:id/ai/enrich`: gera/refina **descrição**, **critério observável (`successCriteria`) / definição de pronto (`definitionOfDone`)** e **sub-passos** (com Zod + fallback local determinístico). Aceita `hint` e `apply`.

### Fatia C — Consolidação das 5 Abas e Revisão Visual (`ZoomedContent.vue`) ✅
- Consolidar `taskTabs` em 5 abas focadas (`Geral`, `Checklist`, `Tempo & PERT`, `Contexto`, `Histórico & Foco`), mantendo suporte a hábitos (`habitTabs`).
- Substituir o select `Task Type` em `TaskForm.vue` pelo toggle limpo **Hábito recorrente** ao lado/abaixo de `Quest / Upkeep` (+ `Pilar da Durabilidade` quando `Upkeep`).
- Padronizar visual em pergaminho quente/tinta escura de alto contraste:
  - **`Geral` (`EditarTab.vue` + `TaskForm.vue`):** incluir `successCriteria` e botão **✨ Refinar com IA**.
  - **`Checklist` (`ChecklistTab.vue`):** barra de progresso refinada, adição rápida por `Enter`, botão **✨ Gerar com IA** e preview para aceitar/adicionar itens.
  - **`Tempo & PERT` (`PertTab.vue`):** layout em pergaminho limpo, fórmula TE/σ/deadline mais legível e botão **✨ Sugerir com IA**.
  - **`Contexto` (`ContextTab.vue`):** unir `ValueTab.vue` e `LineageTab.vue`.
  - **`Histórico & Foco` (`HistoryFocusTab.vue`):** unir `HistoryTab.vue`, `FeedbackTab.vue` e `WoopTab.vue`.

### Fatia D — `CompletionFeedbackModal.vue` Resiliente ✅
- Backend: garantir em `FeedbackService` que `generateCompletionFeedback` nunca retorne JSON vazio/inválido; em erro ou resposta malformada da IA, devolver fallback determinístico local estruturado.
- Frontend: redesenhar `CompletionFeedbackModal.vue` no tema pergaminho/madeira com botão **"Pular agora"** sempre visível e fallback local caso o servidor falhe.
