# ADR-048: Função de recompensa configurável com feature flags no aprendizado (Fase 16, item 16)

- **Status**: ✅ Aceito (28/12/2026); implementado, falta QA com uso real
- **Domínio**: Backend e Frontend

## Contexto

Na [ADR-034](034-learning-what-helps-to-start.md), o bandit contextual de "O que ajuda quando você trava?" (Thompson sampling em `Beta(a, b)`) aprendia apenas a partir da resposta explícita `"Ajudou a começar?"`. O item 16 da Fase 16 pede uma **função de recompensa configurável** que permita combinar outros sinais comportamentais — como concluir a tarefa no mesmo dia, adiar de novo ou ignorar/dispensar uma sugestão — controlados por **feature flags** individuais.

Ao mesmo tempo, ligar sinais implícitos sem controle poderia poluir o aprendizado com ruído (ex.: dispensar uma sugestão por falta de tempo num dia corrido). Era preciso manter o comportamento conservador da ADR-034 como padrão e dar à pessoa controle fino, reversível e auditável sobre o que ensina o sistema.

## Decisão

### 1. Quatro sinais independentes com feature flag e peso (`0%` a `200%`)

A configuração mora em `settings.learningReward` (`Backend/src/settings/learning-reward.ts`), com cada sinal podendo ser ligado/desligado e ponderado individualmente (`100%` equivale ao peso `1.0` de uma resposta padrão):

| Chave               | Sinal                           | Polaridade | Padrão (flag / peso) | Janela / regra                                                              |
| ------------------- | ------------------------------- | :--------: | :------------------: | --------------------------------------------------------------------------- |
| `explicitFeedback`  | Resposta "Ajudou / Não ajudou"  |     ±      |   Ligada · `100%`    | Resposta direta na aba "Começar"                                            |
| `completedSameDay`  | Concluir a tarefa no mesmo dia  |     +      |  Desligada · `80%`   | Evento `task.completed` em até 24 h após escolher um jeito                  |
| `postponedAgain`    | Adiar a tarefa de novo          |     −      |  Desligada · `60%`   | Evento `task.postponed` em até 48 h após escolher um jeito                  |
| `ignoredSuggestion` | Ignorar ou dispensar a sugestão |     −      |  Desligada · `30%`   | Clique em "Agora não" (atribuído ao destaque) ou escolha sem ação após 24 h |

### 2. Padrão conservador e teto de contribuição

- Por padrão, apenas `explicitFeedback` começa ligado: o cálculo em `Beta(a, b)` é idêntico ao da ADR-034 até que a pessoa ative algum sinal extra.
- Cada observação tem sua soma limitada a no máximo `2.0` em sucesso (`a`) e `2.0` em falha (`b`) antes do decaimento temporal (meia-vida de 60 dias), evitando que um único evento domine o bandit.
- Se todas as flags forem desligadas (ou tiverem peso `0%`), `hasActiveRewardSignal` retorna `false`, o status do placar passa a `off` e a lista volta imediatamente à ordem fixa.

### 3. Captura passiva, auditoria e controle na UI

- `StartHelpOutcomeListener` ouve `task.completed` e `task.postponed` no barramento de domínio e marca `completedSameDay` ou `postponedAgain` no último registro `StartHelp` dentro da janela — sem bloquear nenhuma requisição de tarefa.
- Cada nova escolha grava `rewardFlags` (quais flags estavam ativas no momento do destaque) para auditoria.
- `GET /mirror/start-help/score` e `PATCH /mirror/start-help/reward` (autenticados via `@CurrentUser()`) devolvem a configuração ativa e as contagens de sinais registrados nos últimos 6 meses (`reward.config` e `reward.signals`).
- No Frontend, `LearningRewardControls.vue` expõe os interruptores, sliders de peso e botão `"Restaurar padrão"` tanto no placar da Evolução (`StartScoreSection.vue`, em bloco recolhível) quanto em **Configurações → Cognitivo** (`CognitiveSettingsSection.vue`), e `WhySuggestedDialog` reflete dinamicamente quais sinais estão ativos.

## Onde no código

- **Regras puras e defaults**: `Backend/src/settings/learning-reward.ts`, `Backend/src/mirror/rules/start-learning.util.ts`.
- **Persistência, eventos e API**: `Backend/src/settings/settings.schema.ts`, `Backend/src/settings/settings.service.ts`, `Backend/src/mirror/schemas/start-help.schema.ts`, `Backend/src/mirror/listeners/start-help-outcome.listener.ts`, `Backend/src/mirror/services/start-help.service.ts`, `Backend/src/mirror/mirror.controller.ts` (`PATCH /mirror/start-help/reward`).
- **Frontend**: `Frontend/composables/useSettings.ts`, `Frontend/features/mirror/utils/startHelp.ts`, `Frontend/features/mirror/components/LearningRewardControls.vue`, `Frontend/features/mirror/components/StartScoreSection.vue`, `Frontend/features/settings/components/CognitiveSettingsSection.vue`, `Frontend/composables/utils/suggestions.ts`.

## Consequências

- **Positivas**: fecha o item 16 da Fase 16 (levando a Fase 16 a 27/27 no código) sem quebrar o conservadorismo da ADR-034, sem criar novas coleções no banco (usa `settings` e campos opcionais em `start_helps`) e com fallback seguro para a ordem fixa.
- **Trade-offs**: o sinal `ignoredSuggestion` depende de a tarefa ter tido um destaque ativo no momento do `"Agora não"` ou de ficar sem resposta/ação por 24 h; a calibragem fina dos pesos padrão (`80%`, `60%`, `30%`) será avaliada no QA com uso real.

## Validação

- Unitários Backend: `Backend/tests/unit/settings/learning-reward.spec.ts` e `Backend/tests/unit/mirror/start-learning.util.spec.ts`.
- Integração Backend: `Backend/tests/integration/mirror-start-help.integration.spec.ts` e `Backend/tests/integration/auth-everywhere.integration.spec.ts`.
- Unitários Frontend: `Frontend/tests/unit/start-help.spec.ts`.

## ADRs Relacionadas

- [ADR-029](029-start-help-on-stuck-tasks.md) — Ajuda para começar a tarefa adiada.
- [ADR-034](034-learning-what-helps-to-start.md) — Aprender o que ajuda quando você trava (bandit Thompson sampling).
- [ADR-047](047-dynamic-flow-leveling-and-audit.md) — Nivelamento dinâmico para Flow e auditoria.
