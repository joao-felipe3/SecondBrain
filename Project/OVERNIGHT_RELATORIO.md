# ☀️ Relatório da noite (29/11/2026)

O checklist de `OVERNIGHT_MELHORIAS.md` está completo, com uma nota em cada item. São 8 commits locais em
`feat/tasks-mural`, **sem push**. A IA real não foi chamada: tudo foi testado com mocks e com capturas
de tela usando a API simulada.

## Por item

| #   | Item                              | Situação                     | Commit              |
| --- | --------------------------------- | ---------------------------- | ------------------- |
| 0   | Commitar o que ficou pronto ontem | ✅ feito                     | `e0ee98d` `4d4913c` |
| 1   | Riscos: bug do contexto + ações   | ✅ feito                     | `4064967`           |
| 2   | EVM × Ritmo & Prazo               | ✅ feito                     | `838db79`           |
| 3   | Gantt vazio → Cronograma de Ondas | ✅ feito                     | `51352fe`           |
| 4   | RTM → Equilíbrio da Jornada       | ✅ feito (sem o opcional)    | `afad1ff`           |
| 5   | X-Matrix → Metas por Ano          | ✅ feito (sem o botão de IA) | `554d4ff`           |
| 6   | Documentação                      | ✅ feito                     | `dd59fa0`           |
| 7   | Este relatório                    | ✅ feito                     | (este commit)       |

### O que testar à mão (reinicie o backend antes)

1. **Riscos:** abra o projeto de chinês → Riscos → "Reavaliar riscos". Os riscos devem falar do seu
   projeto (abandono, horas, conversação…), cada um com sinal de alerta e ação. Clique em "Virar tarefa"
   num deles e confira a tarefa nova no mural, na onda atual.
2. **Curva S:** Ritmo & Prazo → role a folha direita até "📈 Curva S" e abra. A frase deve bater com o
   ritmo real mostrado acima. A página de Riscos não tem mais o painel EVM.
3. **Cronograma de Ondas** (antigo Gantt): o eixo deve mostrar todas as ondas, com hoje, prazo e término
   previsto; "Perto de agora" mostra a onda atual e as 3 seguintes; embaixo, as fatias da onda atual.
4. **Equilíbrio da Jornada** (antiga RTM): no seu projeto devem aparecer os alertas de "conversação só
   começa na Onda 30" e "monitoramento na Onda 77". "✏️ Editar vínculos" abre a tabela antiga, com os
   botões de IA.
5. **Metas por Ano** (antiga X-Matrix): clique em "Escrever a meta deste ano" num ano, digite e tecle
   Enter. Feche e reabra o livro para ver a meta salva.

## Decisões tomadas sem perguntar

- **Gantt:** a causa do vazio estava no frontend (o id do projeto vinha da rota, que não existe em
  `/projects`). Em vez de corrigir e manter o Gantt por tarefa, ele foi substituído, como o checklist
  recomendava.
- **Severidade dos riscos:** passou a ser sempre calculada pela regra P×I do backend; o valor da IA é
  ignorado.
- **Reavaliar riscos:** apaga só os riscos sugeridos pela IA (ou antigos sem marcação) que ainda estão em
  "identificado" e sem tarefa. Os que você está mitigando, resolveu ou aceitou ficam. Os riscos
  "corporativos" que você tem hoje são antigos, sem marcação, e serão trocados na primeira reavaliação.
- **EVM:**
  - **Saíram da interface:** "Esforço equilibrado" e "Marcos concluídos", que contavam tarefas do
    horizonte; PV/EV em horas soltas; e "Valor percebido", "Consistência", "Aderência" e "Tendência".
  - **O que ficou:** a aderência e o ritmo recente estão na frase da Curva S.
  - **Backend:** os endpoints `evm/*` continuam, porque o registro de progresso e o "next best action"
    usam.
- **Equilíbrio:** o alerta de buraco longo não vale para o objetivo (ele soma tudo); os buracos aparecem
  nos itens filhos.
- **Metas por Ano:** as horas feitas vêm dos registros de progresso, na mesma base de Ritmo & Prazo. Uma
  onda que atravessa a virada do ano tem as horas divididas pelos dias em cada ano.
- **Código removido** (sem uso depois das trocas, conferido com grep):
  - X-Matrix inteira no backend (serviço, helpers, schema de snapshot, endpoints) e no frontend;
  - Gantt do frontend;
  - painel EVM;
  - tabelas antigas de riscos.

  O `GanttService` do backend ficou, porque o `projects.service` ainda o usa.

- **Livro:** os `id`s das etapas (`rtm`, `gantt`, `x-matrix`) foram mantidos; só títulos e ícones
  mudaram.

### Opcionais não feitos

- **"Trazer para as próximas ondas"** (item 4): redistribuir fatias mexe no plano real e nas datas, e
  sem alguém validando o risco é alto. O alerta já aponta o problema; o replanejamento continua manual.
- **"Sugerir metas" com IA** (item 5): o checklist o trata como opcional e a regra 2 proíbe chamar a IA
  à noite. A meta escrita à mão já funciona.

## Precisa reiniciar o backend

Endpoints novos ou alterados:

- `POST /projects/:id/assess-risks` (contexto real)
- `POST /projects/:id/risks/:riskId/task`
- `GET /projects/:id/pace` (agora com `curve`)
- `GET /projects/:id/schedule`
- `GET /projects/:id/rtm-matrix` (agora com `balance`)
- `GET /projects/:id/yearly-plan` e `PATCH /projects/:id/yearly-goals/:year`

Removidos: `POST /projects/:id/create-x-matrix` e `GET /projects/:id/x-matrix`.

Schemas que ganharam campos (opcionais, sem migração):

- `Risk`: `trigger`, `source`, `taskId`
- `Project`: `yearlyGoals`

## Pendências e riscos conhecidos

- **Sem validação de ponta a ponta:** nada foi testado contra o banco real; só testes com mocks e
  capturas com a API simulada. Vale seguir os passos acima.
- **Qualidade dos riscos depende da IA real:** o prompt novo só vai ser posto à prova quando você
  reavaliar os riscos.
- **Cronograma com muitas ondas:** projetos com 70+ ondas deixam as barras finas no eixo. Elas
  continuam legíveis pela janela "Perto de agora" e pelo título ao passar o mouse.
- **Formatadores em conflito:** `wbs-conversion.interface.ts` e `requirement.schema.ts` seguem
  modificados, só com reformatação; não foram commitados (regra 3). Um `eslint --fix` amplo também
  mexeu no `risk.interface.ts`, mas essa mudança foi desfeita.

## Suítes (no fim da noite)

- **Backend:**
  - **Jest:** 130 suítes, **1153 testes passando**.
  - **Tipos e lint:** `tsc --noEmit` limpo; ESLint limpo nos arquivos alterados.
  - **Dependency-cruiser:** 0 erros, os mesmos 7 avisos antigos de ciclo em `recurring*.utils`.
- **Frontend:** Vitest, 32 arquivos, **232 testes passando**.
