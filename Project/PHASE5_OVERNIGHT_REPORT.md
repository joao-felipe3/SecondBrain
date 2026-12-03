# ☀️ Relatório da noite — Fase 5 (ondas A a D)

> Atualizado durante a execução. Veja `PHASE5_DECISIONS.md` para as decisões e o que foi escolhido em cada uma.

## Base de partida

- Frontend: 73 arquivos, 645 testes. Backend: 135 suítes, 1.167 testes. Ambos verdes na `feat/phase5-wave-0`.

## Onda A — Capturar e achar (`feat/phase5-wave-a`) ✅ implementada

Ao fechar: Frontend **86 arquivos, 881 testes**, `nuxt build` ok; Backend **138 suítes, 1.221 testes**, `tsc` ok. Todos os trechos de regra foram validados por quebras propositais (os poucos mutantes que sobreviveram são equivalentes e estão anotados nas decisões).

| Item                           | Situação          | Observação                                                                                                              |
| ------------------------------ | ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A.0 Datas do prazo             | ✅ feito          | `taskDates.ts`; corrigiu o `isTaskLate` (prazo em meia-noite UTC aparecia atrasado no próprio dia)                      |
| 8 Filtros e ordenação          | ✅ feito no mural | não vale no calendário (D-03); corrigido um defeito da renderização preguiçosa do quadro (D-04)                         |
| 7 Busca                        | ✅ feito          | tecla `/` ou Ctrl+K; só no cliente (D-05)                                                                               |
| 9 Visões salvas                | ✅ feito          | Backend (`savedViews`) e painel de filtros (D-06)                                                                       |
| 4 e 5 Quick Add (etapas 1 a 3) | ✅ feito          | regras locais, endpoint de IA com limite diário e diálogo (tecla N); a **IA real nunca foi chamada** (D-07, D-08, D-09) |
| 6 Modelos                      | 🟡 parcial        | Backend completo; no Frontend só dentro do Quick Add (D-10)                                                             |
| Quick Add etapa 4              | ⏭️ não feita      | como combinado no roteiro                                                                                               |

## Próximas ondas

(ver abaixo conforme forem sendo feitas)
