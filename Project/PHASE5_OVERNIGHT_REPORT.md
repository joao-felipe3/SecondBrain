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

## Onda B — Executar (`feat/phase5-wave-b`, a partir da A) ✅ implementada

Ao fechar: Frontend **89 arquivos, 953 testes**, `nuxt build` ok; Backend **139 suítes, 1.237 testes**, `tsc` ok.

| Item                    | Situação   | Observação                                                              |
| ----------------------- | ---------- | ----------------------------------------------------------------------- |
| 12 Limite de WIP        | ✅ feito   | aviso suave ao arrastar; contador "2/3"; hábitos não contam (D-11)      |
| 13 Pomodoro e sessões   | ✅ feito   | Backend `/pomodoro/sessions`; relógio pela hora; fila de reenvio (D-12) |
| 14 Modo foco            | ✅ feito   | tela escura só com a tarefa e o relógio; Esc sai (D-13)                 |
| 19 Razão de troca       | ✅ feito   | gravada na sessão (D-12)                                                |
| 20 Começar em 2 minutos | 🟡 parcial | cronometra 2:00 na tarefa; **não cria o passo no checklist** (D-12)     |

Um defeito real foi achado e corrigido durante o teste: o `syncTimer` testava o id do timer por "verdadeiro/falso" (poderia criar intervalos duplicados); agora compara com `null`.

## Onda C — Decidir (`feat/phase5-wave-c`, a partir da B) ✅ implementada

Ao fechar: Frontend **91 arquivos, 992 testes**, `nuxt build` ok (Backend sem mudanças nesta onda: 139 suítes, 1.237 testes).

| Item                | Situação | Observação                                                              |
| ------------------- | -------- | ----------------------------------------------------------------------- |
| 10 Top do dia       | ✅ feito | regras, com a razão de cada tarefa; **no cliente**, sem endpoint (D-14) |
| 11 Tarefas em risco | ✅ feito | dia sugerido por capacidade; sem alertas em `/alerts` (D-14)            |
| 21 Hoje minimalista | ✅ feito | limite de 7; sem opção de desligar                                      |
| 22 Blocos sugeridos | ✅ feito | em pomodoros por dia, sem horário; "Iniciar" começa o foco              |

Tudo no diálogo **Plano do dia** (tecla **H** ou botão "Hoje" no mural). Controle da capacidade diária na tela de configurações.

## Próximas ondas

(ver abaixo conforme forem sendo feitas)
