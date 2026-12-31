# Checklist — Fase 19: Treino e Alimentação

> **Arquitetura:** [ADR-051](adr/051-nutrition-kitchen-market-and-training-cycles.md) · **Requisitos:** [REQUISITOS.md](REQUISITOS.md) (36 itens)
>
> **Decisão inicial (30/12/2026):** começar pela **Parte 1 — Logística alimentar** com foco principal em **planejar o cardápio da semana encaixado na Rotina Invisível** (Casa do Herói — Cozinha → Mercado → Campo de Treino → Registro e Nutrição → Integração e Revisão).

## Fatia 1 — Casa do Herói (Cozinha): Perfil, Receitas, Cardápio na Rotina e Plano B (Itens 1, 5, 6, 7, 12 + base 32, 33, 36)

- [x] Abrir **Casa do Herói (`/home`)** no mapa de Athenodora (`useRoomNav`, `cityMapLandmarks`, `cityMapLife`, `CityMap`)
- [x] Backend `Backend/src/nutrition/`: `HealthProfile`, `NutritionRecipe`, `WeeklyMealPlan` + registro em `data-export.catalog.ts`
- [x] Regras puras (`nutrition.rules.ts`): cardápio semanal derivado da Rotina Invisível (local, tempo livre, aquecimento, dica), verificação logística/alergia sem bloqueio, clonagem de semana/template
- [x] Endpoints REST: perfil (`/nutrition/profile`), receitas CRUD (`/nutrition/recipes`), cardápio semanal + sync rotina + troca Plano B em 1 toque + repetir semana/template (`/nutrition/meal-plans/*`), exportação e exclusão completa (`/nutrition/export`, `DELETE /nutrition/data`)
- [x] Frontend `/home` (`HeroHouseView`): abas **Cardápio da Semana** (destaque), **Receitas** e **Perfil & Privacidade** (modo sem números base, IA desligada por padrão, export/delete)
- [x] Testes unitários backend (`nutrition.rules.spec.ts`, `nutrition.service.spec.ts`) e frontend (`kitchen-planner.spec.ts`, `city-map.spec.ts`, `guild-room-nav.spec.ts`)

## Fatia 2 — Mercado, Despensa, Dia de Cozinhar e Lembretes (Itens 8, 9, 10, 11)

- [x] Abrir **Mercado (`/market`)** no mapa de Athenodora
- [x] Despensa simples (`pantry_items`: tem / acabando / vence logo + receitas sugeridas)
- [x] Lista de compras gerada do cardápio por setor já descontando a despensa
- [x] Dia de cozinhar (sequência do lote, geladeira vs. congelador, reserva de bloco na rotina)
- [x] Lembretes de logística na véspera (descongelar, separar marmita, comprar o que falta)

## Fatia 3 — Campo de Treino: Ciclos e Catálogo (Itens 20, 21, 22, 23)

- [x] Abrir **Campo de Treino (`/training`)** no mapa de Athenodora
- [x] Macrociclo, Mesociclo (semanas com volume/intensidade e semana leve) e Microciclo encaixado na rotina
- [x] Catálogo de exercícios (grupo muscular, equipamento, observações, substitutos)

## Fatia 4 — Campo de Treino: Sessão Offline, Progressão, Cardio e Dor (Itens 24, 25, 26, 27, 28)

- [x] Tela de sessão para academia com fila offline (séries, reps, carga, RPE/RIR, descanso, última marca)
- [x] Sugestão de progressão com regra visível, volume semanal por grupo muscular, recordes e evolução
- [x] Cardio (duração, distância, zona + dados Fit3 quando houver) e registro seguro de dor/desconforto

## Fatia 5 — Registro e Nutrição (Itens 2, 3, 4, 13, 14, 15, 16, 17, 18, 19)

- [x] Metas em faixas (com data de início e opção treino vs. descanso, sem ajuste automático) + Modo sem números completo
- [x] Registro em 1 toque do planejado, ajuste rápido de porção/troca
- [x] Base de alimentos brasileira (licença conferida: TACO 4ª ed., NEPA/UNICAMP com medidas caseiras; TBCA/USP descartada por exigir licença comercial) + código de barras (Open Food Facts) + texto livre via IA sempre confirmado
- [x] Painel planejado vs. comido, micronutrientes pela média semanal com % de dado confiável e dia sem registro como "sem dado"

## Fatia 6 — Integração, Revisão Semanal e Fechamento (Itens 29, 30, 31, 32, 33, 34, 35, 36)

- [x] Treino ocupando capacidade e Energia do dia (Fase 14) + cardápio acompanhando ciclo
- [x] Pilar Alimentação da Durabilidade pela regularidade + XP ético sem culpa/HP/sequência quebrada
- [x] Revisão semanal de 5 minutos + medidas corporais opcionais em tendência (lembrete desligado por padrão)
- [ ] QA manual completo desktop + mobile (`360px`) em Cozinha, Mercado e Campo de Treino
