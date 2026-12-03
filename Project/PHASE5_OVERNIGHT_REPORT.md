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

## Onda D — Lembrar e rever (`feat/phase5-wave-d`, a partir da C) ✅ implementada

Ao fechar: Frontend **93 arquivos, 1.031 testes**, `nuxt build` ok; Backend **139 suítes, 1.238 testes**, `tsc` ok.

| Item                  | Situação | Observação                                                                                  |
| --------------------- | -------- | ------------------------------------------------------------------------------------------- |
| 15 Lembretes de prazo | ✅ feito | por dia, a partir de uma hora configurável, no dia ou na véspera; uma vez por tarefa (D-15) |
| 16 Inatividade        | ✅ feito | desligado por padrão (D-15)                                                                 |
| 17 Revisão semanal    | ✅ feito | tecla R; lembrete depois de 7 dias (D-16)                                                   |

## Resumo da noite

- **Itens da Fase 5 implementados: 21 de 22** (os itens 1 a 3 já existiam). **Falta o item 18** (celular e desktop): as telas novas **não foram vistas nem testadas em largura de celular**; os testes são de componente e de regra.
- **Parciais:** item 6 (modelos só dentro do Quick Add), item 20 (o sprint de 2 minutos não cria o passo no checklist) e a etapa 4 do Quick Add (não feita, como combinado).
- **Chamadas reais ao Gemini: zero.** O endpoint de IA do Quick Add só foi exercitado com o executor simulado, então **o prompt nunca foi visto com uma resposta de verdade**.
- **QA em ⬜** em todos os itens novos: ninguém olhou a interface.

### Branches (empilhadas; nada foi enviado ao GitHub)

`feat/phase5-wave-0` → `feat/phase5-wave-a` → `feat/phase5-wave-b` → `feat/phase5-wave-c` → `feat/phase5-wave-d`

Para enviar e abrir os PRs em cadeia (cada um contra o anterior; o primeiro contra a `main`):

```
git push -u origin feat/phase5-wave-0 feat/phase5-wave-a feat/phase5-wave-b feat/phase5-wave-c feat/phase5-wave-d
gh pr create --base main --head feat/phase5-wave-0 --title "feat: phase 5 wave 0 (settings and notifications)"
gh pr create --base feat/phase5-wave-0 --head feat/phase5-wave-a --title "feat: phase 5 wave A (capture and find)"
gh pr create --base feat/phase5-wave-a --head feat/phase5-wave-b --title "feat: phase 5 wave B (execute)"
gh pr create --base feat/phase5-wave-b --head feat/phase5-wave-c --title "feat: phase 5 wave C (decide)"
gh pr create --base feat/phase5-wave-c --head feat/phase5-wave-d --title "feat: phase 5 wave D (remind and review)"
```

Observação: a `feat/phase5-wave-0` já foi enviada ao GitHub antes desta noite (`faf6aea`), mas ela tem um commit local a mais (o roteiro da noite). O pre-push roda a suíte e o build inteiros (leva alguns minutos por branch).

### O que testar à mão (a interface não foi vista por olhos)

1. **Quick Add (tecla N):** frase simples ("comprar pão amanhã !alta 2p"), ver as etiquetas, Enter. Depois "ligar para o banco semana que vem" (chama a IA), conferir o rascunho com os campos dourados e criar. Com o servidor **sem chave do Gemini**, deve cair em "IA indisponível; usei as regras". **Teste a IA real com poucas frases** e olhe se o JSON vem bom.
2. **Busca (tecla / ou Ctrl+K)** e o botão "Buscar" no mural.
3. **Filtros e visões** no painel de filtros do mural: filtrar por prazo/status, ordenar, salvar uma visão e voltar a ela.
4. **Botões novos do mural** (Buscar, Rápida, Hoje): conferir se **não ficam sobrepostos** a nada na cena (posições `top: 7.6cqh`, `13.2cqh` e `18.8cqh`, sem ver a tela).
5. **Pomodoro (botão ⏳ no canto inferior esquerdo):** iniciar um foco, deixar a aba em segundo plano por alguns minutos e voltar (o relógio deve estar certo), recarregar a página no meio, trocar de tarefa com a razão, "Começar em 2 minutos", **modo foco** (Esc sai).
6. **Limite de andamento:** arrastar uma 4ª missão para Em Andamento (limite padrão 3) e ver a pergunta; conferir o "3/3" na coluna.
7. **Plano do dia (tecla H):** Top, em risco (Replanejar), blocos e a lista "Hoje" com "mais N".
8. **Lembretes:** nas configurações, permitir as notificações do navegador, ajustar a hora do aviso e ver um prazo avisar; ligar a inatividade e esperar.
9. **Revisão semanal (tecla R):** replanejar, datar, concluir e ver a data da última revisão.
10. **Celular:** abrir tudo em largura estreita (item 18).

### Decisões e o que precisa de você

As 16 decisões estão em `Project/PHASE5_DECISIONS.md`, cada uma com como reverter. As que mais valem uma olhada:

- **D-03:** os filtros novos não valem no calendário.
- **D-08 e D-09:** como a IA do Quick Add é chamada (limite diário de 30, modo automático) e a interface em diálogo global.
- **D-12 e D-13:** o pomodoro como painel flutuante (sem a ampulheta e sem o botão no cartão).
- **D-14:** o plano do dia no cliente (sem endpoint no Backend e sem alertas em `/alerts`).

Itens **bloqueados**: nenhum precisou parar a noite. Nada exigiu dependência nova, mudança de CI, gasto de crédito ou arte.

### Um defeito antigo corrigido pelo caminho

O quadro do mural encolhia o contador de cartões visíveis junto com o filtro e não voltava ao limpar o filtro (D-04); e `isTaskLate` marcava como atrasada, no próprio dia, uma tarefa com prazo em meia-noite UTC (D-02).
