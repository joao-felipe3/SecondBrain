# ADR-051: Fase 19 — Cozinha da Casa, Mercado e Campo de Treino (Logística, Nutrição e Ciclos)

- **Status**: ✅ Aceito
- **Data**: 2026-12-30
- **Domínio**: Backend e Frontend

## 1. Contexto

A Fase 19 (**Treino e Alimentação**) traz 36 requisitos distribuídos em três lugares da cidade de Athenodora:

- **Casa do Herói — Cozinha** (`/home`): perfil alimentar/treino, receitas, cardápio semanal sobre a Rotina Invisível, Plano B em 1 toque, dia de cozinhar, registro e revisão.
- **Mercado** (`/market`): despensa simples e lista de compras gerada do cardápio por setor.
- **Campo de Treino** (`/training`): macro/meso/microciclos de treino, catálogo de exercícios, sessão offline, progressão, cardio e registro seguro de dor/desconforto.

A decisão de produto (registrada em `Project/REQUISITOS.md`) prioriza **começar pela logística alimentar — em especial planejar o cardápio da semana encaixado na Rotina Invisível** — garantindo desde o primeiro commit os cuidados de segurança emocional e privacidade (itens 32, 33 e 36).

## 2. Decisão

### 2.1 Separação de módulos e entregas em 6 fatias verticais

- **`Backend/src/nutrition/`**: dono do perfil de saúde/rotina (`health_profiles`), receitas (`nutrition_recipes`), cardápios semanais e templates (`nutrition_meal_plans`), e nas fatias seguintes despensa, lista de compras, dia de cozinhar e registros nutricionais.
- **`Backend/src/training/`** (Fatias 3–4): dono dos ciclos de treino (macro/meso/micro), catálogo de exercícios, sessões offline e cardio — reaproveitando as regras puras de periodização (`ADR-046`) sem acoplar ao plano de trabalho mental (`cycle_plans`).
- **6 fatias verticais:**
  1. **Fatia 1 (Parte 1A — Casa do Herói / Cozinha):** abre `/home` na Cidade; perfil alimentar e de treino (Item 1), receitas com ingredientes estruturados por setor, porções, tempo, custo, validade, congelamento e marmita (Item 7), cardápio semanal montado sobre a Rotina Invisível (Item 5), Plano B por refeição com troca em 1 toque (Item 6), repetir semana anterior ou cardápio salvo (Item 12) e base de privacidade/sem culpa (Itens 32, 33 e 36).
  2. **Fatia 2 (Parte 1B — Mercado e Preparo):** abre `/market`; despensa simples com vencimento e receitas sugeridas (Item 9), lista de compras automática por setor já descontando a despensa (Item 8), Dia de Cozinhar com reserva de bloco na rotina (Item 10) e lembretes de logística na véspera (Item 11).
  3. **Fatia 3 (Parte 2A — Campo de Treino: Ciclos e Catálogo):** abre `/training`; macro/meso/microciclos encaixados na rotina e catálogo de exercícios (Itens 20–23).
  4. **Fatia 4 (Parte 2B — Campo de Treino: Sessão Offline e Evolução):** tela de sessão offline, progressão com regra visível, volume/recordes, cardio (com Fit3) e registro seguro de dor (Itens 24–28).
  5. **Fatia 5 (Parte 3 — Registro e Nutrição):** metas em faixas, modo sem números completo, registro em 1 toque, base brasileira (licença verificada antes de importar), código de barras Open Food Facts, texto livre via IA sempre confirmado, painel planejado vs. comido, micronutrientes semanais e "sem dado" (Itens 2–4, 13–19).
  6. **Fatia 6 (Parte 4 — Integração e Revisão):** treino na capacidade/Energia (Fase 14), cardápio acompanhando ciclo, Durabilidade pela regularidade, XP ético, revisão em 5 min, medidas opcionais em tendência e fechamento de privacidade (Itens 29–36).

### 2.2 Cardápio montado sobre a Rotina Invisível (`RoutineModule`)

- `NutritionModule` importa `RoutineModule` (somente leitura de `RoutineService.inForce` e `RoutineService.commitmentsBetween`, zero ciclos em `dependency-cruiser`).
- Para cada dia da semana (`weekStart` sempre alinhado à segunda-feira `YYYY-MM-DD`) e cada refeição configurada no perfil, `deriveWeekMealSlotsFromRoutine` calcula automaticamente:
  - `location` (`home`, `work`, `street`, `transit`, `gym`, `other`) a partir dos blocos fixos adjacentes (`work`/`class` → `work`, `commute` → `transit`, `workout` → `gym`, padrão → `home`);
  - `canReheat` (`true` em `home`/`work`, `false` em `street`/`transit`/`gym`);
  - `availableMinutes` (duração do bloco `meal` correspondente ou tempo até o próximo compromisso fixo);
  - `routineHint` (explicação curta do encaixe na rotina).
- A sincronização com a rotina (`POST /nutrition/meal-plans/week/sync-routine`) atualiza apenas contexto logístico e nunca sobrescreve receitas, Planos B ou status já escolhidos pela pessoa.

### 2.3 Privacidade e ausência de culpa desde a Fatia 1 (Itens 32, 33 e 36)

- `health_profiles.privacy.allowHealthAi` nasce **`false`** por padrão: nenhum dado de alimentação ou treino sai para prompts de IA sem opt-in explícito.
- Todas as coleções da fase (`health_profiles`, `nutrition_recipes`, `nutrition_meal_plans`) entram imediatamente em `EXPORTED` de `Backend/src/data-export/data-export.catalog.ts`, além de endpoints dedicados `GET /nutrition/export` e `DELETE /nutrition/data` para portabilidade e exclusão imediata.
- Pular uma refeição ou acionar o Plano B nunca reduz HP, nunca quebra sequência e nunca exibe mensagem de culpa. O app alerta conflitos logísticos (ex.: receita que precisa esquentar em horário sem micro-ondas ou ingrediente marcado como alergia) de forma informativa e editável, sem bloquear a pessoa.

### 2.4 Abertura da Casa do Herói na Cidade de Athenodora

- Em `Frontend/composables/ui/useRoomNav.ts`, `home` passa de `construction` para `open` apontando para `/home`, com animação de destaque em `cityMapLife.ts`.
- A tela `/home` abre diretamente na **Cozinha** (prioridade da Fase 19) e sinaliza discretamente o **Quarto / Diário trancado** como espaço futuro da Fase 20, sem botões mortos.

### 2.5 Fatia 2: Mercado, Despensa, Dia de Cozinhar e Lembretes na Véspera (Itens 8–11)

- **Coleções dedicadas registradas em `EXPORTED` (`data-export.catalog.ts`):** `pantry_items`, `shopping_lists` e `kitchen_prep_plans` (incluídas também em `GET /nutrition/export` e `DELETE /nutrition/data`).
- **Despensa e compras (`market-prep.rules.ts`):** classifica vencimentos (alerta com até 3 dias), sugere receitas que aproveitam itens vencendo/acabando e soma os ingredientes do cardápio por nome normalizado + unidade, separados por setor e descontando o estoque disponível na despensa. Marcar um item comprado pode adicioná-lo direto à despensa.
- **Dia de cozinhar e lembretes na véspera:** ordena o lote em 4 fases (`mise_en_place` → `cook` → `portion` → `store`), divide porções entre geladeira (`shelfLifeDays`) e congelador (`canFreeze`), reserva o bloco como compromisso real na Rotina Invisível via `CommitmentsService` e gera lembretes na véspera (comprar o que falta, descongelar marmita e separar marmita fora de casa).
- **Mercado na Cidade:** `market` passa de `construction` para `open` apontando para `/market`.

### 2.6 Fatia 3: Campo de Treino — Macro/Meso/Microciclos e Catálogo (Itens 20–23)

- **Módulo dedicado `Backend/src/training/`** (zero ciclos; importa apenas `RoutineModule`), com 3 coleções registradas em `EXPORTED` (`data-export.catalog.ts`) e no grupo `treino` de `data-reset.catalog.ts`: `training_exercises`, `training_macrocycles` e `training_microcycles`.
- **Periodização (`training.rules.ts`):** `buildMesocycleWeeks` gera ondas de volume/intensidade com semana leve (deload, `60%` volume, RPE `6`) automática; `findBestTrainingSlotInRoutine` encaixa sessões no bloco `workout` da Rotina Invisível ou na melhor janela livre; `evaluateRescheduleRecovery` verifica o descanso mínimo de 48h por grupo muscular principal ao remarcar e sugere um dia alternativo na semana sem bloquear nem punir.
- **Campo de Treino na Cidade:** `training` passa para `open` apontando para `/training`, completando a abertura de todos os 6 marcos da cidade de Athenodora.

### 2.7 Fatia 4: Sessão Offline, Progressão Visível, Evolução, Cardio Fit3 e Cuidado com Dor (Itens 24–28)

- **Coleções dedicadas registradas em `EXPORTED` (`data-export.catalog.ts`) e no grupo `treino` de `data-reset.catalog.ts`:** `training_workout_logs` (com índice único parcial em `{ userId, clientId }` para idempotência na fila offline) e `training_pain_logs` (também incluídas em `GET /training/export` e `DELETE /training/data`).
- **Sessão offline (`useTrainingSession` + `outbox` `'training-session'`):** rascunho ativo gravado em `localStorage` a cada série marcada, cronômetro de descanso integrado e envio via `sendOrKeep` do `outbox` existente para que sessões concluídas sem internet na academia sejam sincronizadas automaticamente ao reconectar.
- **Progressão com regra visível (`training-workout.rules.ts`):** dupla progressão transparente (ex.: bater o topo da faixa em todas as séries com RPE ≤ 8.5 → +2,5 kg superior / +5 kg inferior), respeitando semana leve (`deload`) e bloqueando aumento automático quando há dor recente registrada — sempre opcional para a pessoa aceitar ou manter.
- **Cardio + Fit3 (ADR-049):** leitura explícita sob demanda via `phoneHealth().between()` no Android para resumir FC média/máxima, passos e zona (Z1–Z5) sem envio silencioso de batimentos brutos.
- **Registro seguro de dor (`evaluatePainSafety`):** nunca diagnostica; oferece substitutos do catálogo em dor moderada e orienta parar e procurar profissional de saúde em dor aguda ou recorrência (≥ 2 registros em 14 dias na mesma região).

### 2.8 Fatia 5: Metas em Faixas, Modo sem Números, Base TACO, Código de Barras e Registro Alimentar (Itens 2–4 e 13–19)

- **Conferência de licença das bases brasileiras (Item 14):**
  - **TACO (4ª ed. revisada e ampliada, NEPA/UNICAMP):** permite reprodução total ou parcial com citação obrigatória da fonte. Adotada como catálogo curado (`taco-brazil-foods.data.ts`) com medidas caseiras brasileiras e atribuição explícita (`Tabela TACO (4ª ed., NEPA/UNICAMP)`).
  - **TBCA (FoRC/USP):** consulta livre na interface oficial, mas exige licenciamento comercial formal para importação em sistemas de terceiros — **não importada**.
  - **Open Food Facts (ODbL):** usado sob demanda para código de barras (`GET /nutrition/foods/barcode/:barcode`), com correção manual salva em `nutrition_foods` e indicação clara de origem (`open_food_facts` vs. `open_food_facts_edited`).
- **Coleções dedicadas registradas em `EXPORTED` (`data-export.catalog.ts`) e no grupo `cozinha` de `data-reset.catalog.ts`:** `nutrition_foods` e `nutrition_meal_logs` (também incluídas em `GET /nutrition/export` e `DELETE /nutrition/data`).
- **Metas em faixas e Modo sem números (Itens 2–4):** `health_profiles.nutritionTargets` guarda faixas mín–máx com `effectiveFrom`, autor e opção de faixas diferentes para dia de treino vs. descanso; o app nunca cria nem reduz metas sozinho. Com `numberlessMode`, calorias, macros, gramas e micronutrientes numéricos ficam ocultos em toda a Cozinha.
- **Texto livre com privacidade e confirmação obrigatória (Item 16):** `POST /nutrition/logs/parse-text` nunca persiste nada antes da confirmação explícita da pessoa e respeita `health_profiles.privacy.allowHealthAi` (quando desligado, usa parser determinístico local sobre a TACO).
- **Planejado vs. Comido, micronutrientes semanais e "sem dado" (Itens 17–19):** dias sem registro aparecem como `status: 'no_data'` (**"Sem dado"**), nunca como zero nem falha; a média semanal de micronutrientes considera apenas dias registrados, informa `% de dado confiável` e nunca aponta deficiências.

### 2.9 Fatia 6: Integração com Energia/Capacidade, Cardápio × Ciclo, Gamificação Ética, Revisão 5 min e Medidas em Tendência (Itens 29–36)

- **Eventos de domínio sem acoplamento circular (`Backend/src/shared/events/health.events.ts`):** `health.meal_completed` e `health.plan_action` permitem que `NutritionModule` e `TrainingModule` falem com `GamificationModule` (`GameEventsListener`) mantendo `lint:deps` em zero ciclos:
  - **Durabilidade pela regularidade (Item 31):** concluir uma refeição planejada grava sinal no pilar `food` via `DurabilityService.recordSignal(..., 'upkeep')` (`$max`, independente de calorias).
  - **XP ético sem culpa (Itens 32–33):** XP fixo e idempotente apenas por planejar cardápio (`meal_plan`), concluir Dia de Cozinhar (`batch_prep`), fazer revisão semanal (`weekly_review`), treinar conforme o plano (`planned_workout`) e cumprir descanso planejado (`planned_rest_day`). Nunca concede XP por comer menos, treinar além ou perder peso, e jamais tira HP nem quebra sequência.
- **Treino na capacidade e Energia do dia (Item 29):** `training-integration.rules.ts` (`GET /training/day-impact`) calcula tempo reservado + 30 min de transição, custo estimado de Energia (descontado via `EnergyReaderService.spend` ao concluir treino do dia), fator de trabalho mental (`0.75` em treino pesado, `0.90` moderado, `1.0` leve/descanso) integrado ao `DayPlanService`, e janela de 90 min pós-treino pesado desaconselhando foco profundo.
- **Cardápio acompanhando o ciclo de treino (Item 30):** `GET /nutrition/cycle-sync` (`NutritionReviewService`, importando `TrainingModule` sem ciclos) avisa quando a próxima semana é pesada para adiantar porções no Dia de Cozinhar e verifica refeições previstas perto de cada sessão (pré e pós-treino).
- **Revisão semanal em 5 minutos e medidas opcionais em tendência (Itens 34–36):** coleções `nutrition_weekly_reviews` (`cozinhaRevisoes`) e `body_measurements` (`saudeMedidas`) registradas em `data-export.catalog.ts`, `data-reset.catalog.ts`, `GET /nutrition/export` e `DELETE /nutrition/data`. Lembretes de medidas ficam desligados por padrão (`health_profiles.measurementRemindersEnabled: false`), tendências usam média móvel neutra e ficam ocultas no modo sem números.

### 2.10 Ajustes antes do QA: avisos, treino do dia e treino sem internet

- Os lembretes da véspera (item 11) saem no celular na hora de cada um (`closed-app-notices/kitchen-notices.service.ts`), com o interruptor `notifyKitchen`. Riscada a lista toda, o de compra não sai.
- O lembrete de medidas (item 35), só para quem o liga, sai a partir das 9h quando não há registro há 14 dias, e não se repete antes de outros 14.
- O plano do dia manda `trainingDay` (item 29): o Gabinete passa a aplicar a redução do treino, diz o motivo, e a tela do foco avisa dentro da janela após treino pesado.
- As leituras do Campo de Treino ficam no aparelho (item 24), como as das salas da Fase 17.

## 3. Onde no código

- `Backend/src/nutrition/` (`nutrition.module.ts`, `nutrition.controller.ts`, `nutrition.service.ts`, `nutrition.rules.ts`, `nutrition.dto.ts`, `schemas/`)
- `Backend/src/data-export/data-export.catalog.ts` (`saudePerfil`, `cozinhaReceitas`, `cozinhaCardapios`)
- `Frontend/pages/home/index.vue`, `Frontend/features/home/`
- `Frontend/composables/ui/useRoomNav.ts`, `Frontend/features/city/cityMapLandmarks.ts`, `Frontend/features/city/cityMapLife.ts`, `Frontend/features/city/components/CityMap.vue`

## 4. ADRs Relacionadas

- [ADR-002](002-module-separation.md) · [ADR-024](024-progress-suggestions-and-city-places.md) · [ADR-046](046-work-periodization-and-recovery-days.md) · [ADR-049](049-sleep-and-steps-from-health-connect.md) · [ADR-050](050-academy-study-tracks-and-tutors.md)
