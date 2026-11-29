# 🌙 Melhorias para rodar durante a noite (livro do projeto)

> Criado em 29/11/2026. Checklist para um agente autônomo executar sem supervisão via `/goal`.
> Ao terminar cada item, marque `[x]`, escreva uma nota curta logo abaixo dele (o que foi feito, o que
> ficou de fora e por quê) e siga para o próximo. No fim, escreva o relatório pedido no item 7.

## Contexto rápido

- O livro do projeto (`Frontend/components/features/projects/GrimoireBookViewer.vue`) tem uma página
  por etapa (`useGrimoireBook.ts`). As páginas ficam em `Frontend/components/features/projects/pages/`.
- O usuário é **uma pessoa só**, executando projetos pessoais longos (ex.: aprender chinês até o HSK 4
  em ~1.200 h, 4–7 h por semana), planejados em **Rolling Wave**: a WBS é fatiada em ondas, e só a onda
  atual e a seguinte têm micro-tarefas. Ferramentas de equipe (folga por tarefa, caminho crítico,
  matrizes de correlação) agregam pouco. O que agrega: saber o que fazer agora, se o prazo fecha e se o
  plano está equilibrado.
- Já foram repensadas nesse espírito, e servem de referência de estilo e de código:
  - **Ritmo & Prazo** (`CriticalPathPage.vue`, `usePace.ts`, `Backend/.../strategy/pace.service.ts`,
    `utils/pace.util.ts`, `GET /projects/:id/pace`);
  - **Mapa de Dependências** (`DependencyMapPage.vue`, `useDependencyMap.ts`,
    `utils/dependency-map.util.ts`, `GET /projects/:id/dependency-map`).
    Padrão adotado: a regra de negócio fica em funções puras no backend, testadas com Jest; o frontend
    cuida da apresentação e tem testes no Vitest. Página em folha dupla: container
    `position: absolute; inset: 0`, coluna flex, `flex-shrink: 0` nos filhos, `overflow-y: auto`,
    `::before` (linha da lombada) escondido e `text-align: left` (o livro justifica o texto por padrão).

## Regras (valem para todos os itens)

1. **Não mexer no servidor da porta 3000** (não matar, não reiniciar). Para ver a interface, suba o
   Nuxt em outra porta (`npx nuxi dev --port 3005`) e simule a API (Chrome headless com interceptação
   via CDP `Fetch.requestPaused`, ou só testes). Encerre o que você subir.
2. **Não chamar a IA real (Gemini).** Os créditos são finitos. Testes usam mocks. Se algo responder
   HTTP 402, pare aquela parte e registre no relatório; nunca contorne.
3. **Não commitar:** `.env`, `Frontend/public/Frontend - Atalho.lnk`,
   `Frontend/public/imagens/Projects-expandido.png`,
   `Backend/src/projects/interfaces/wbs-conversion.interface.ts` e
   `Backend/src/tasks/schemas/requirement.schema.ts` (esses dois só têm reformatação de um formatador).
4. **Commits locais, um por item**, mensagem em inglês no padrão do repositório
   (`feat(projects): ...`), terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
   **Não fazer push**: o usuário revisa de manhã.
5. Antes de cada commit, rodar e deixar passando:
   - Backend: `npx jest` (suíte inteira), `npx eslint` nos arquivos alterados e `npx tsc --noEmit`.
   - Frontend: `npx vitest run`, **executado de um caminho com `C:\` maiúsculo** (com `c:\` minúsculo
     todos os specs falham).
6. Textos de interface em **português**. Comentários de código em português, como no resto do projeto.
7. Não pare para perguntar: quando houver uma escolha, siga a recomendação escrita aqui; se não houver,
   escolha a opção mais simples e reversível e registre a decisão na nota do item.
8. Se um item travar (teste que não fecha, causa não encontrada), registre o que descobriu, desfaça o
   que ficou pela metade e siga para o próximo.

---

## Checklist

### [x] 0. Commitar o que ficou pronto ontem

Mudanças já prontas e verificadas, ainda não commitadas:

- **Animação de abertura do livro:** `GrimoireBookViewer.vue`.
- **Documentos:** `Project/REQUISITOS.md` e `Project/FRONTEND_REFACTORING_PLAN.md`.

Faça dois commits:

- `feat(projects): 3D book opening animation in the project viewer`
- `docs: update requirements and frontend plan`

Respeite a regra 3.

> **Nota:** feito. Commits `e0ee98d` (animação do livro) e `4d4913c` (documentos + este checklist).

---

### [x] 1. Riscos: a avaliação ignora o projeto (bug) e a página não leva a ações

**Problema (verificado no código):**

- `RiskPage.vue` envia como descrição do projeto o texto fixo `'Analisar riscos do projeto utilizando
LLM'`. A IA recebe só isso e inventa riscos sobre um software de IA ("vazamento de dados
  confidenciais da empresa", "instabilidade da API do provedor"), nada a ver com o projeto pessoal.
- O prompt (`Backend/src/ai/prompts/tasks/risk.prompts.ts`) é genérico, de projeto corporativo.
- A página tem um grande espaço vazio no topo das duas folhas: os títulos são esticados pela grade
  global `.page`.

**Fazer:**

1. **Contexto montado no backend.** O backend monta o contexto a partir do projeto, sem depender do
   corpo da requisição: nome, descrição, objetivo SMART (resumo, prazo, horas semanais), esforço
   estimado, nº de ondas e onda atual, pacotes da WBS (nomes e horas) e o resultado de
   `buildPaceForecast` (status do prazo). O endpoint `POST /projects/:projectId/assess-risks` continua
   aceitando `projectDescription`, mas só como complemento.
2. **Prompt para projeto pessoal de uma pessoa.** Riscos de adesão e abandono, capacidade (horas
   reais × planejadas), platô de aprendizado, desequilíbrio entre partes da meta (ex.: só teoria, sem
   prática de fala), dependência de material ou ferramenta, saúde e rotina. Cada risco traz:
   - um **gatilho observável** ("2 semanas abaixo de 50% das horas planejadas");
   - uma **ação de mitigação concreta e pequena**.

   Proibido: riscos corporativos (equipe, orçamento, fornecedor, dados da empresa) quando o projeto
   for pessoal. Siga o formato e os utilitários de prompt existentes (`extractJsonObject`,
   `visibleResponseText`, `maxOutputTokens` generoso, porque o modelo "pensa").

3. **Reavaliar substitui** os riscos anteriores gerados por IA (não duplica). Riscos editados pelo
   usuário, se houver marcação para isso, ficam.
4. **Requisito 22 da Fase 1** ("transformar riscos em ações concretas, com decisão explícita do
   usuário"). Cada risco ganha o botão **"Virar tarefa"**, que cria uma micro-tarefa na onda atual com
   a ação de mitigação (reaproveite o fluxo de criação de tarefas existente). Nada é criado sem o
   clique.
5. **Layout da página:**
   - corrigir o espaço vazio no topo;
   - mostrar probabilidade × impacto de forma legível;
   - mostrar o gatilho e a ação de cada risco.

   Mantenha o tema de guilda das outras páginas.

**Aceite:**

- Teste no backend: o contexto do prompt contém nome, SMART e pacotes do projeto. Um risco gerado
  (mock) é persistido com gatilho e ação. Reavaliar não duplica.
- Teste no frontend: a página **não** envia o texto fixo; "Virar tarefa" chama a API de criação com a
  onda atual.

> **Nota:** feito.
>
> - **Backend:** `RiskProjectService` monta o contexto real (SMART, prazo, horas/semana, esforço, ondas, pacotes folha da WBS e ritmo do `PaceService`). `risk-context.util.ts` transforma o contexto em texto. O prompt foi reescrito para projeto pessoal, com `trigger` e ação em cada risco, JSON via `extractJsonObject` e `maxOutputTokens` 8192.
> - **Schema:** ganhou `trigger`, `source` (`ai`/`manual`) e `taskId`.
> - **Reavaliar:** apaga só os riscos de IA (ou antigos, sem `source`) ainda em "identificado" e sem tarefa. Resposta vazia ou inválida não apaga nada.
> - **Novo endpoint:** `POST /projects/:id/risks/:riskId/task` cria a micro-tarefa na onda atual (`waveId` + `taskIds` da onda) e marca o risco como "mitigando".
> - **Severidade:** passou a ser calculada sempre pela regra P×I do backend, sem confiar na IA.
> - **Frontend:** `RiskPage.vue` usa `useApi` e não envia mais texto fixo. Novo `RiskLedger.vue` em cartões, com severidade, probabilidade e impacto em palavras, sinal de alerta, ação, situação, "Virar tarefa" e excluir. Removidos `RiskRegisterList.vue` e `RiskRegister.vue`, que ficaram sem uso.
> - **EVM:** continua na folha direita até o item 2.

---

### [x] 2. EVM: números que contradizem "Ritmo & Prazo"

**Problema:** o painel "EVM e Performance" (folha direita da página de Riscos) mostra
"Restante 67,0 h", "Marcos concluídos 0/83" e "Esforço equilibrado 0%". Isso vem só das tarefas já
detalhadas (horizonte de 2 ondas), enquanto Ritmo & Prazo mostra o projeto inteiro (~1.100 h
restantes). Dois painéis com números diferentes para a mesma pergunta confundem.

**Fazer** (recomendado: um único lugar para "como estou indo"):

1. Ver onde o EVM é exibido (Riscos e talvez Backlog & Progresso) e o que cada métrica significa.
2. Levar o que for útil para **Ritmo & Prazo**, num bloco recolhível: Curva S planejado × realizado,
   SPI em linguagem simples ("você está fazendo 80% do ritmo planejado"). A base é a mesma de
   `pace.util.ts`: todos os pacotes da WBS e o progresso registrado.
3. Remover o painel EVM da página de Riscos. Riscos passa a ocupar a folha dupla, como RTM e Ritmo &
   Prazo.
4. Remover métricas sem significado claro para uma pessoa só ("Esforço equilibrado"; "Marcos"
   contando tarefas). Registrar na nota o que foi removido e por quê.

**Aceite:** nenhuma página mostra horas restantes diferentes das de Ritmo & Prazo; os testes do pace e
os da página cobrem a Curva S (dados simulados).

> **Nota:** feito.
>
> - **Onde aparecia:** o EVM só era exibido no `EVMDashboard.vue`, dentro da página de Riscos. O Backlog & Progresso não tinha EVM.
> - **Backend:** `buildPaceCurve` (em `pace.util.ts`) faz a Curva S semanal: o planejado acumulado vem do ritmo semanal do SMART, limitado ao total da WBS, e o realizado acumulado vem dos registros de progresso. Ela traz também a aderência acumulada e a relação ritmo real/planejado nas últimas 4 semanas. Entra em `GET /projects/:id/pace` como `curve`, com no máximo 26 semanas.
> - **Ritmo & Prazo:** ganhou o bloco recolhível "📈 Curva S", com gráfico SVG e frase ("Nas últimas 4 semanas você fez X% do ritmo planejado. Desde o início: Ah feitas de Bh planejadas.").
> - **Riscos:** a página agora ocupa a folha dupla. `EVMDashboard.vue` foi removido.
> - **Métricas que saíram da interface:**
>   - "Esforço equilibrado" e "Marcos concluídos": contavam tarefas do horizonte, sem significado para uma pessoa só;
>   - PV/EV em horas soltas: substituídos pela curva;
>   - "Valor percebido", "Consistência", "Aderência" e "Tendência": a aderência e o ritmo recente estão na frase da curva.
> - **Backend do EVM:** os endpoints `evm/*` continuam, porque `next-best-action` e o registro de progresso usam.

---

### [x] 3. Cronograma (Gantt): vazio e pensado para equipe

**Problema:**

- No projeto real, a página mostra "0 exibidas / Sem tarefas para exibir no Gantt", mesmo com ~15
  micro-tarefas na onda atual.
- O desenho é de Gantt de equipe, por tarefa, com caminho crítico e chips de "críticas". Micro-tarefas
  não têm datas próprias e só existem para 2 ondas; um Gantt por tarefa nunca mostra o projeto.

**Fazer:**

1. **Investigar o vazio primeiro** e registrar a causa na nota. Hipóteses:
   - filtros do frontend (`GanttPage.vue`: "Nível WBS = Folha", "Agrupar WBS", "Pacote WBS") que
     descartam tarefas sem `wbsPath`/`parentWbsNodeId` no formato esperado;
   - o mapeamento em `Backend/src/projects/services/visualization/utils/gantt-helpers.util.ts`;
   - a consulta em `gantt.service.ts`.

   Escreva um teste que reproduza o caso (tarefas de onda criadas pela Forja, com
   `waveId`/`waveSliceId`) antes de corrigir.

2. **Reformular para "Cronograma de Ondas"** (recomendado):
   - **Eixo do tempo com as ondas como barras:** datas, horas, status e cor por estado (concluída,
     atual, futura). Agrupar por ano quando houver muitas ondas, reaproveitando a ideia de bandas de
     `useWaveTimelineLayout.ts`.
   - **Marcadores:** hoje, prazo do SMART, marco intermediário (data pedida no SMART, quando houver) e
     **término previsto** no ritmo planejado e no real (vem de `GET /projects/:id/pace`).
   - **Onda atual expandida:** mostra as fatias (pacote, objetivo, horas, detalhada ou não) e o
     progresso das micro-tarefas.
   - **Sair:** chips de "críticas", "Somente críticas", seletores de nível e pacote da WBS e o
     cálculo de caminho crítico na página. O serviço do backend pode continuar existindo se outro
     lugar usar.
3. **Tema de guilda** e folha dupla, como as outras páginas.

**Aceite:**

- O teste que reproduz o vazio passa.
- O teste da página renderiza as barras das ondas, os marcadores (hoje, prazo, término previsto) e as
  fatias da onda atual com dados simulados.

> **Nota:** feito.
>
> - **Causa do vazio (frontend, não backend):** `GanttPage.vue` chamava `useGanttData(() => String(projectId.value))`, passando uma **função**. O composable só aceitava texto ou `ref`; recebendo uma função, caía em `route.params.id`, que não existe em `/projects`. O `load()` saía sem buscar nada, e a página mostrava "0 exibidas" mesmo com tarefas no banco. Em `wave-schedule.spec.ts`, o teste "busca pelo id recebido por props" cobre essa classe de erro na página nova.
> - **Backend:** `buildWaveSchedule` (`wave-schedule.util.ts`, puro) monta o cronograma:
>   - ondas com estado (concluída/atual/futura), horas das fatias (ou das tarefas, em ondas antigas), horas feitas e tarefas feitas/total;
>   - marcadores: hoje, prazo, data pedida (só quando o SMART ajustou o prazo) e término nos ritmos planejado e real, vindos do pace;
>   - a onda atual aberta em fatias.
>     O endpoint é `GET /projects/:id/schedule` (`PaceService.getSchedule`).
> - **Frontend:** a página nova `WaveSchedulePage.vue` ("📅 Cronograma de Ondas", em folha dupla) tem três partes:
>   - o eixo do projeto inteiro, com as ondas como barras, viradas de ano e marcadores em faixas para os rótulos não se sobreporem;
>   - "Perto de agora", com a atual e as 3 seguintes como barras numa janela aproximada, a linha de hoje e o progresso;
>   - "Onda N em fatias", com pacote, parte, objetivo, horas e tarefas feitas.
> - **Removidos:** `GanttPage.vue`, `GanttChartVisualization.vue`, `useGanttData.ts` e `fetchGanttData`. O `GanttService` do backend continua, porque `projects.service.ts` e o endpoint `gantt-data` ainda o usam.
> - **Livro:** a etapa virou "Cronograma de Ondas", com o id `gantt` mantido.

---

### [x] 4. Rastreabilidade (RTM) → "Equilíbrio da Jornada"

**Problema:** a página confirma "Escopo coberto pela WBS: 100%" e lista pacotes, mas não leva a
nenhuma decisão. Ela esconde o dado mais valioso. No projeto real:

- "Prática ativa de compreensão auditiva e conversação" (um hábito) está planejada para a **Onda 30**;
- "Monitoramento de progresso" está na **Onda 77**;
- só vocabulário e gramática estão em execução.

O usuário passaria dezenas de ondas sem treinar escuta e fala. A pergunta útil para uma pessoa só é
**"a jornada está equilibrada no tempo?"**

**Fazer:**

1. **Backend (função pura + teste)**, a partir de `rtm-scope.util.ts` e das fatias das ondas:
   - **Linha do tempo por item da jornada:** em quais ondas o item recebe trabalho e quantas horas,
     somando as fatias dos pacotes ligados a ele, próprios ou herdados dos itens filhos.
   - **Progresso em horas por item:** horas concluídas / horas planejadas, no lugar de "0/15 tarefas".
   - **Alertas:**
     - (a) **hábito que começa tarde:** item `habit` cuja primeira onda com trabalho é posterior à
       onda atual + 2;
     - (b) **buraco longo:** mais de N ondas seguidas sem trabalho num item já iniciado (N = 4);
     - (c) **pacote órfão:** pacote folha da WBS que não serve a nenhum item da jornada;
     - (d) **item fora do escopo:** o que já existe.
2. **Frontend:**
   - Título "⚖️ Equilíbrio da Jornada".
   - No topo, alertas em frases que levam a uma ação. Exemplo: "Conversação só começa na Onda 30.
     Hábitos devem estar presentes desde já."
   - No lugar da tabela, uma faixa por item mostrando em quais ondas há trabalho. O início tardio e os
     buracos devem saltar aos olhos.
   - Progresso em horas.
   - A tabela atual, os vínculos manuais e os botões de IA vão para um modo **"Editar vínculos"**
     recolhido.
3. **Opcional, só se sobrar tempo e com testes sólidos:** botão "Trazer para as próximas ondas" num
   alerta de hábito tardio. Ele redistribui as fatias **planejadas** (não detalhadas) do pacote para
   começar na próxima onda, em fatias menores e espalhadas, sem mexer em ondas já detalhadas.
   Reaproveite `wave-slicing.util.ts`. Se não der, deixe o botão de fora e registre.

**Aceite:**

- Testes da função pura cobrem os quatro alertas e a soma de horas por item.
- O teste da página mostra os alertas e as faixas com dados simulados.
- O modo "Editar vínculos" mantém as ações atuais funcionando, e os testes antigos da RTM continuam
  passando ou são adaptados.

> **Nota:** feito, sem o opcional.
>
> - **Backend:** `buildJourneyBalance` (`journey-balance.util.ts`, puro) parte dos pacotes de cada item, próprios e herdados, já calculados por `buildJourneyScope`. Ele gera:
>   - linha do tempo com horas por onda, a partir das fatias;
>   - primeira e última onda, e os buracos entre elas;
>   - horas planejadas (soma dos pacotes) e feitas (tarefas concluídas do pacote, limitadas ao pacote);
>   - os quatro alertas: hábito tarde (> atual + 2), buraco longo (> 4 ondas, em item já iniciado, exceto o objetivo), pacotes órfãos e itens fora do escopo.
> - **Resposta:** o `balance` entra na mesma resposta de `rtm-matrix` que a página já usava. As fatias das ondas passaram a carregar as horas.
> - **Frontend:** a página virou "⚖️ Equilíbrio da Jornada" (`RTMPage.vue` + novo `JourneyBalancePanel.vue` + `useJourneyBalance.ts`):
>   - alertas no topo;
>   - uma faixa por item com uma célula por onda (cor pela intensidade, hachura nos buracos, contorno na onda atual) e as horas feitas/planejadas.
> - **Tabela antiga:** o `RTMMatrix.vue` inteiro (vínculos, IA, gerar/limpar) foi para "✏️ Editar vínculos", recolhido. Ele fica aberto quando não há jornada, porque é ali que está o botão de gerar. O componente emite `loaded`, e a página reaproveita a resposta sem buscar de novo.
> - **Livro:** a etapa virou "Equilíbrio da Jornada", com o id `rtm` mantido.
> - **Opcional "Trazer para as próximas ondas": não feito.** Redistribuir fatias mexe no planejamento das ondas (e nas datas que o Cronograma usa), e sem alguém validando o risco de bagunçar o plano real é alto. O alerta já aponta o problema; o replanejamento continua manual, em "Replanejar ondas".

---

### [x] 5. X-Matrix → "Metas por Ano"

**Problema:**

- **Linhas sem sentido:** as linhas "Norte × Estratégico" são pedaços de frases do SMART cortadas
  ("Além do desenvolvimento pessoal através do interesse em história e consumo…", "recalibrado para a
  capacidade real de execução de 4 horas semanais"). Veja `x-matrix-text-helpers.util.ts`.
- **Correlações sem informação:** quase tudo é "Nenhuma" ou "Fraca".
- **Colunas táticas:** são só 4 pacotes.
- **Para uma pessoa só,** a matriz de correlação do Hoshin Kanri não informa nada. O que vale do
  Hoshin é o desdobramento **objetivo de longo prazo → meta de cada ano → o que fazer neste ano**.

**Fazer** (recomendado):

1. **Backend, determinístico (função pura + teste).** Agrupar as ondas por ano. Para cada ano:
   - horas planejadas (soma das fatias);
   - pacotes da WBS trabalhados;
   - horas concluídas;
   - marco do SMART que cai no ano, se houver.

   Ano atual e anos passados com progresso real; anos futuros como plano.

2. **Meta do ano:** um texto curto e mensurável ("Passar no HSK 2", "Ler um texto graduado de 300
   caracteres"). Guardar no projeto, por ano, e editar à mão na página. Um botão "Sugerir metas" pode
   chamar a IA **só por clique do usuário**; nos testes, mock. Durante a noite, não chame.
3. **Frontend:**
   - Título "🎯 Metas por Ano";
   - uma linha ou cartão por ano: meta, horas planejadas × feitas, pacotes, marco;
   - o ano atual em destaque.
   - Remover a matriz de correlação e o botão "Gerar matriz".
4. **Corrigir ou remover** o corte de frases do SMART em `x-matrix-text-helpers.util.ts`. Se nada mais
   usar a geração antiga da X-Matrix, remover o código morto, conferindo com grep.

**Aceite:** testes da função de agrupamento por ano (horas por ano batem com a soma das ondas; marco
no ano certo); teste da página com dados simulados; nenhuma linha com frase cortada.

> **Nota:** feito, sem o botão de IA.
>
> - **Backend:** `buildYearlyPlan` (`yearly-plan.util.ts`, puro) monta um ano por linha, do primeiro com ondas até o do prazo:
>   - horas planejadas a partir das fatias, com a onda que atravessa a virada do ano dividida pelos dias em cada ano;
>   - horas feitas pelos registros de progresso daquele ano;
>   - ondas e pacotes do ano, por horas;
>   - marcos: o prazo final do objetivo e a data pedida, quando o SMART ajustou o prazo.
>     A meta de cada ano fica no projeto, no campo novo `yearlyGoals: [{year, goal}]`. Endpoints: `GET /projects/:id/yearly-plan` e `PATCH /projects/:id/yearly-goals/:year` (`{goal}`; vazio apaga).
> - **Frontend:** a página nova `YearlyGoalsPage.vue` ("🎯 Metas por Ano") mostra:
>   - um cartão por ano, com a meta editável no lugar (Enter salva, Esc cancela);
>   - horas feitas/planejadas com barra no ano atual e nos passados;
>   - as frentes (pacotes) e os marcos;
>   - o ano atual em destaque e um aviso dos anos sem meta.
> - **Código morto removido, conferido com grep:**
>   - serviço `ProjectsXMatrixService`, helpers `x-matrix-*.util.ts` (incluindo o corte de frases do SMART), DTO, interface, schema `XMatrixSnapshot`, endpoints `create-x-matrix`/`x-matrix` e seus testes;
>   - no frontend, `XMatrix.vue`, `XMatrixPage.vue` e `useVisualizationApi.ts`, que ficou vazio;
>   - o tipo sem uso `TaskXMatrixContext`.
>     A coleção antiga de snapshots no Mongo fica parada, sem uso.
> - **Livro:** a etapa virou "Metas por Ano", com o id `x-matrix` mantido.
> - **Botão "Sugerir metas" com IA: não feito.** O checklist o tratava como opcional, a regra 2 proíbe chamar a IA à noite e a meta escrita à mão já cobre o objetivo. Fica como pendência no relatório.

---

### [x] 6. Atualizar a documentação

- `Project/REQUISITOS.md`: notas de revisão datadas nos requisitos afetados:
  - Fase 1: 18–19 (rastreabilidade), 21–22 (riscos), 23–25 (progresso/EVM), 26 (Gantt) e 28 (X-Matrix);
  - Fase 4: itens novos na seção 5, com QA ⬜.

  Siga o formato das notas já existentes ("> **Revisão 29/11/2026 (requisitos …):** …").

- `Project/FRONTEND_REFACTORING_PLAN.md`: notas datadas na seção 5 e linhas na matriz de arquivos
  (`[NEW]`, `[MODIFY]`, `[DELETE]`).
- Atualizar os títulos e ícones das etapas em `useGrimoireBook.ts`, se as páginas mudarem de nome.
  Mantenha os `id`s, que podem estar salvos ou ser usados em testes.

> **Nota:** feito.
>
> - **`REQUISITOS.md`:** notas "Revisão 29/11/2026" nos requisitos 18–19, 21–22, 23–25 e 26/28 da Fase 1. Na Fase 4, itens 108–112 na seção 5, com QA ⬜. A Fase 4 foi recontada: 98/110 nas colunas de protótipo, frontend e backend; QA 80/110 (72,7%).
> - **`FRONTEND_REFACTORING_PLAN.md`:** notas datadas na seção 5 (Riscos, Curva S, Cronograma de Ondas, Equilíbrio da Jornada, Metas por Ano), a lista de etapas do livro com os nomes novos e linhas `[NEW]`/`[DELETE]` na matriz de arquivos.
> - **`useGrimoireBook.ts`:** os títulos foram trocados junto com cada item (Equilíbrio da Jornada ⚖️, Cronograma de Ondas 📅, Metas por Ano 🎯), mantendo os ids `rtm`, `gantt` e `x-matrix`.

### [x] 7. Relatório da manhã

Criar `Project/OVERNIGHT_RELATORIO.md`, curto e em português, com:

- **Por item:** feito / parcial / não feito, o commit (hash) e o que testar à mão (passo a passo de
  1–3 linhas).
- **Decisões tomadas sem perguntar** e as alternativas descartadas.
- **O que precisa de reinício do backend** (endpoints novos).
- **Pendências e riscos conhecidos.**
- **Resultado final das suítes** (backend e frontend) com os números.

> **Nota:** feito. Ver `Project/OVERNIGHT_RELATORIO.md`.
