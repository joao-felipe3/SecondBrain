# Fase 8: checklist de implementação

Criação estratégica de projetos com agente de IA. Plano completo em `REQUISITOS.md` (seção Fase 8).
Marque `[x]` ao concluir. Regras que valem para tudo: nada de chamada ao Gemini nem ao Atlas nos testes, commits com
assunto em minúsculas, `git add` com caminhos explícitos.

Legenda: ✅ feito · ⬜ a fazer · ⛔ bloqueado

## Decisões

- [x] Conhecimento: materiais do usuário primeiro, web depois
- [x] PDFs: extrair o texto no servidor + embeddings (micro-RAG por projeto)
- [x] Revisão do plano: sob demanda e na revisão semanal, com aceite do usuário
- [x] Primeira entrega: roadmap gerado a partir dos materiais

## Fatia 1: roadmap a partir dos materiais

### 1.1 Base técnica

- [x] Divisão do texto em trechos (~800 tokens, sobreposição) com página de origem (`chunker.util.ts`)
- [x] Busca lexical BM25 sem custo de IA (`lexical-search.util.ts`)
- [x] Testes de trechos e busca
- [x] Instalar `pdf-parse@1.1.1`, `@types/pdf-parse`, `@types/multer`
- [x] Extrator de texto de PDF/`.txt`/`.md` (`pdf-extract.util.ts`), com aviso para PDF escaneado sem texto
- [x] Teste do extrator com PDF real de fixture (achado: `pdf-parse` falha com `Buffer` no Node 24; o extrator copia para `Uint8Array`)

### 1.2 Materiais do projeto (Backend)

- [x] Schema `ProjectMaterial` (nome, tipo aula/prova/outro, mime, tamanho, status, páginas, trechos)
- [x] Schema `project_material_chunks` (texto, página; vetor fica para a etapa de embeddings)
- [x] `POST /projects/:id/materials` (multipart; 15 MB; 10 arquivos por projeto; checa assinatura `%PDF`)
- [x] `GET /projects/:id/materials` e `DELETE /projects/:id/materials/:materialId` (apaga os trechos junto)
- [x] Dono do projeto: decidido deixar como está (o módulo de projetos não tem usuário; as rotas checam que o projeto existe)
- [x] Ligar em `projects.module.ts`
- [x] Testes do serviço: envio válido, arquivo inválido, acima do limite, delete limpa trechos; controller testado (`project-materials.controller.spec.ts`)

### 1.3 Busca e conhecimento

- [~] `retrieve(projectId, query, k)` só com BM25 (funcionou no teste manual); embeddings com `GEMINI_EMBEDDING_MODEL` adiados até a busca falhar em materiais maiores
- [ ] Reaproveitar `cosineSimilarity` e o padrão de `ai-wiki.service.ts`
- [x] Extração dos tópicos cobrados nas provas antigas (prompt `projects.exam-topics`, uma chamada por prova, guardada no material, feita na primeira geração da WBS)
- [x] Testes com IA mockada (soma de tópicos entre provas, gravação, falha de IA sem derrubar, nenhuma chamada sem prova pendente)

### 1.4 Geração do roadmap

- [x] Materiais direcionam as perguntas do Catchball (contexto no `plan-with-ai`, guardado para sugestões e SMART; servidor monta o texto, cliente não envia)

- [x] Injetar o contexto dos materiais (trechos por BM25; tópicos das provas ainda não) no `generate-wbs`
- [x] Passagem em duas etapas: mapa de temas com peso por frequência, depois ordem e carga semanal
- [x] Texto do material delimitado no prompt e tratado como dado (`buildPromptContext`)
- [~] Em vez de um prompt novo, o `projects.wbs-generation` pede `sources` (arquivo e página) em cada pacote quando há materiais; o esquema aceita o campo. Prompt dedicado só se isso não bastar
- [x] Teste do prompt com materiais (Zod valida a saída, `sources` preenchido)

### 1.4b Prova de que os materiais influenciam

- [x] `plan-with-ai` e `generate-wbs` devolvem `materialsUsed` (arquivos, páginas, tópicos das provas)
- [x] Selo "Baseado em: aula.pdf p.3 · N tópicos de prova" nas perguntas e na WBS (e aviso quando nenhum material entrou)
- [x] Tópicos extraídos de cada prova listados no painel de materiais
- [x] Log no servidor: quantos trechos, arquivos e tópicos entraram em cada prompt
- [x] Teste manual com PDF real (feito pelo usuário em 06/12/2026): funcionou

### 1.5 Frontend

- [x] Tipos da API regenerados (`types/api/schema.d.ts`) e métodos em `useProjectsApi.ts`
- [x] Composable `useProjectMaterials` (enviar, listar, apagar, estado de cada arquivo)
- [x] Passo opcional "Materiais" no `ProjectPlannerDialog.vue`, antes das perguntas do Catchball (seletor de arquivos, arrastar e soltar, tipo)
- [x] Painel "Validação Total" (`WbsReviewPanel.vue`): fonte de cada item, renomear, recusar e desfazer antes de salvar (as horas passaram a ser editáveis em 07/12/2026; ver "Itens pequenos")
- [x] Aba "Materiais" no livro do projeto (décima página, no fim para não deslocar os índices)
- [x] Fluxo antigo sem materiais continua igual (teste)
- [x] Testes de envio, erro e remoção (`project-materials.spec.ts`) e da revisão (`wbs-review.spec.ts`)

### 1.6 Fechamento da fatia

- [x] `vue-tsc`, ESLint, Prettier, dependency-cruiser e testes das duas pontas (vitest com `C:\` maiúsculo) (`vue-tsc` só acusa os `.jsx` do Photoshop, fora do app)
- [x] Teste manual: enviar materiais, gerar perguntas e roadmap, conferir o selo (feito pelo usuário)
- [x] Nota de estado da Fase 8 no `REQUISITOS.md` (a contagem dos 9 itens não muda: eles dependem das fatias 3 e 4)

## Fatia 2: revisão do plano

### 2.1 Backend (feito)

- [x] Resultados informados pelo usuário (nota de simulado, prova, exercícios; aproveitamento geral e por tópico): `POST/GET/DELETE /projects/:id/results`
- [x] `POST /projects/:id/plan-review`: compara a WBS com o feito (horas por pacote, sessões), o ritmo e os resultados, e propõe mudanças (`add`, `remove`, `resize`, `reorder`) com motivo e evidência; nada é aplicado
- [x] Prompt `projects.plan-review` com saída validada por Zod; mudanças inválidas descartadas (pacote inexistente, fora da regra 8/80, último pacote da entrega, repetidas)
- [x] `POST /projects/:id/plan-review/:reviewId/decide`: aplica o aceito na WBS (conferido de novo contra o plano atual, o que não cabe é pulado) e guarda as recusas
- [x] Recusas lembradas: não voltam na revisão seguinte
- [x] Teto de 3 revisões por projeto por dia (cada uma é uma chamada de IA)
- [x] Testes com IA mockada (util, serviço, resultados, controller, prompt)

### 2.2 Frontend (feito)

- [x] Registrar resultado (tela simples: tipo, título, nota, tópicos em que foi mal)
- [x] Botão "Revisar plano" no projeto, com o painel de aceitar/recusar cada mudança (motivo e evidência visíveis)
- [x] Retomar a revisão pendente ao reabrir
- [x] Passo opcional na revisão semanal (`weekly-review`)
- [x] Testes, `vue-tsc`, lint

### 2.3 Fechamento

- [x] Teste manual: informar um simulado ruim num tópico e revisar o plano
- [x] REQUISITOS e checklist

## Fatia 3: pesquisa na web

- [x] `@google/genai` só para a pesquisa (`GeminiExecutorService.searchGrounded`, com `googleSearch`); o SDK atual segue nas outras chamadas
- [x] Pesquisa em duas etapas: busca com o modelo forte (texto livre) e depois o flash-lite converte em mudanças no formato da fatia 2
- [x] Teto: 1 pesquisa por projeto por dia; cache de 30 dias (dentro do prazo só refaz as mudanças contra o plano de hoje)
- [x] Fontes são as que a busca registrou (não as que o modelo escreve); só links http(s) viram link; texto da web entra no prompt como dado
- [x] Botão "Pesquisar o melhor método" na revisão do plano; nada é aplicado sem aceite
- [x] Pesquisa também na criação: painel na página da WBS (antes de gerar), opcional (saiu do diálogo do SMART em 07/12/2026); o texto entra no prompt da WBS delimitado como dado, só o servidor monta o bloco (`useResearch` liga), selo "Baseado em: pesquisa na web" na WBS
- [x] Teto e cache valem para os dois usos (`MethodResearchService`: 1 busca real por projeto por dia; reaproveitar o texto de até 30 dias não conta)
- [x] Testes com IA mockada, lint
- [x] Teste manual com uma chamada real (gasta crédito do modelo forte)
- [x] REQUISITOS

## Fatia 4: pré-mortem e checklists normativos

- [x] Pré-mortem com pesquisa real (item 6): painel "Riscos reais" na página de Riscos; a busca na web traz os motivos mais comuns de desistência e falha, e a avaliação de riscos que já existe parte deles quando o usuário marca "usar" (`useResearch`)
- [x] Mitigação em tarefa (item 7): reaproveita as respostas dos riscos que já criam tarefa ou hábito ("uma vez" e "hábito")
- [x] Checklist normativo (item 8): botão "Requisitos legais" na tela do projeto; a busca na web levanta documentos, vistos, órgãos, prazos e custos, a IA propõe itens, o usuário marca os que quer e vira uma tarefa com checklist e as fontes na descrição
- [x] `MethodResearchService` por tipo (`method`, `premortem`, `norms`): 1 busca real por projeto por dia por tipo, cache de 30 dias
- [x] Prompts no registro (`projects.method-research`, `premortem-research`, `norms-research`, `norms-checklist`)
- [x] Testes com IA mockada, lint
- [x] Teste manual com chamada real (gasta crédito do modelo forte)
- [x] REQUISITOS

## Fatia 5: calibração PERT por dados (item 3 do REQUISITOS)

- [x] Pesquisa na web de quanto tempo executores reais levam (horas totais: otimista, provável, pessimista): `MethodResearchService` com o tipo `calibration` (1 busca por projeto por dia, cache de 30 dias)
- [x] A faixa é extraída do texto pelo modelo barato (`projects.calibration-estimate`, sem inventar números) e guardada junto da pesquisa; no cache não há nova chamada de IA
- [x] `POST /projects/:id/calibration`: compara a faixa com as horas que o plano soma (PERT: esperado (O+4L+P)/6, desvio (P-O)/6) e devolve o veredito (abaixo do otimista, apertado, folga, acima do pessimista); não muda o plano
- [x] A revisão do plano recebe a calibração no prompt e propõe os ajustes de horas, que o usuário aceita ou recusa
- [x] Botão "Calibrar horas" na tela do projeto, com a barra da faixa, o seu plano e a pesquisa recolhida
- [x] Prompts no registro (`projects.calibration-research`, `projects.calibration-estimate`), testes com IA mockada, lint
- [x] Teste manual com chamada real (gasta crédito do modelo forte)

## Itens pequenos (07/12/2026, sem chamada de IA)

- [x] Editar as horas de um pacote no painel de validação (item 9); o aviso 8/80 e o orçamento são recalculados no cliente a cada ajuste ou recusa
- [x] Butim de prevenção (item 7): a tarefa de mitigação é marcada pelo servidor (`prevention`) e concluí-la rende butim, no mínimo incomum
- [x] Hábitos de mitigação não rendem butim (cada repetição renderia de novo); tarefas de mitigação criadas antes não têm a marca
- [x] Tabelas e nota de estado da Fase 8 no `REQUISITOS.md`
- [x] Teste manual: ajustar horas antes de salvar um plano e concluir uma tarefa de mitigação

## Separação do SMART e da WBS (07/12/2026, branch `refactor/split-smart-and-wbs`)

- [x] O diálogo "Planejamento com IA" termina no SMART: sem a fase 3, sem "Gerar WBS", sem painel de pesquisa
- [x] A página da WBS gera um rascunho (`WbsDraftReview`) com a Validação Total: fontes, renomear, ajustar horas, recusar, selo de materiais e de pesquisa, alerta de orçamento (normalizar ou rejeitar); nada é gravado até **Salvar WBS**
- [x] O botão Salvar do livro também grava a WBS editada, e a página avisa quando há alterações não salvas
- [x] Sem horas por semana no SMART, a WBS não é gerada (aviso na página da WBS)
- [x] Teste manual: gerar o SMART, ir à página da WBS, gerar, ajustar horas, salvar e planejar as ondas

## Fatia 6: agente orquestrador (passos 1 a 7 e jornada prontos em 08/12/2026)

Ideia original da fase: a tela de projetos funcionar como um NotebookLM (fontes, pesquisa de fontes extras) e as etapas
seguintes (SMART, WBS, ondas, ritmo e prazo, dependências, cronograma, riscos) virarem uma cadeia que o agente conduz,
em vez de um passo a passo em que o usuário é o orquestrador. Os serviços de cada etapa já existem; falta a camada que
escolhe a ordem, repete uma etapa quando um verificador reprova e leva o usuário só aos pontos de decisão.

### Decisões já tomadas

- [x] Autonomia: o agente roda a cadeia inteira e entrega um rascunho completo com **uma aprovação no fim**; nada é
      gravado no projeto antes do "Aprovar plano" (a tela de revisão da WBS é o modelo desse ponto de aprovação)
- [x] Entrada estilo NotebookLM: aba "Fontes" no livro do projeto (materiais, fontes extras sugeridas da web com citação,
      perguntas ao material); o diálogo de criação continua como porta de entrada rápida
- [x] Perguntas do SMART: o agente pergunta só o que os materiais e a pesquisa não respondem, com a resposta sugerida e
      a fonte para o usuário confirmar
- [x] Onde roda: no backend, como tarefa assíncrona com progresso por etapa, que repete uma etapa reprovada pelo
      verificador e não perde o trabalho se a aba fechar
- [x] Custo: teto fixo de chamadas de IA por execução; esgotado o orçamento, o
      agente para, mostra o que conseguiu e deixa o usuário continuar manualmente

### Decididas em 07/12/2026

- [x] Contagem das chamadas da cadeia atual (lida do código, sem rodar a IA): perguntas 1; SMART 2 (esforço e objetivo);
      tópicos de prova 1 por prova nova; WBS 1 (até 2 se o JSON vier quebrado); ondas 1 por grupo de 12 pacotes mais 1
      por fatia detalhada; riscos 1 (até 2 se a saída for inválida); correção de monotonia 0 a vários lotes (até 2
      rodadas de lotes de 5). Opcionais: sugestão de resposta 1 por pergunta, pesquisa forte 1 por tipo, calibração 2,
      revisão do plano 1. Cadeia central típica: 8 a 12 chamadas; no pior caso com repetições, cerca do dobro.
      **Teto inicial fixado em 20 chamadas e 1 pesquisa forte por execução** (15 ficaria justo para a cadeia com pesquisa)
- [x] Etapas na ordem: fontes, pesquisa opcional, SMART, WBS, ondas, ritmo e prazo, dependências, riscos, calibração;
      verificador de cada etapa em código determinístico, sem IA (WBS: regra 8/80 e cobertura do orçamento; ondas e
      ritmo: cabe no prazo, via funções puras de viabilidade; dependências ficam fora do rascunho, porque ligam tarefas que só existem depois do detalhamento, e entram no observador com `cycleEdges`); riscos e calibração só informam
- [x] Tentativas: no máximo 2 repetições por etapa (3 execuções), com a violação devolvida ao modelo; depois disso o
      agente para e mostra o problema; cada repetição conta no teto
- [x] Rascunho: um documento só, guardado no servidor, com uma seção por etapa; aprovar tudo ou descartar uma seção;
      gravação no projeto só na aprovação; a seção da WBS reaproveita o `WbsDraftReview`
- [x] Dependências ficam no observador (decidido em 08/12/2026): o rascunho não gera tarefas, então não há dependências a
      checar nele; o spike está em `FASE-8-AGENTE-DESENHO.md`, seção 3.1
- [x] Depois da aprovação o agente só observa e propõe (revisão semanal, fluxo de aceitar e recusar); toda escrita no
      projeto exige clique
- [x] Testes: etapas injetadas e falsas, verificadores como funções puras, teste fixo do teto de chamadas; sem Gemini
      e sem Atlas

### Implementação (passos em `FASE-8-AGENTE-DESENHO.md`)

- [x] 1. Teto de chamadas por execução no `GeminiExecutorService`
- [x] 2. Execução guardada no servidor e orquestrador com repetição, parada e retomada
- [x] 3. Etapas SMART e WBS, com verificadores
- [x] 4. Etapas de ondas (prévia sem gravar) e de ritmo e prazo
- [x] 5. Etapas de riscos e calibração, que só informam
- [x] 6. Rotas, tipos da API e aprovação que grava só o que foi marcado
- [x] 7. Diálogo do agente na página da WBS, com progresso, revisão e aprovação
- [x] Jornada e equilíbrio (acrescentadas após o primeiro uso real): vínculos pacote-item e alertas do equilíbrio
- [x] Visual: constelação 3D por etapa, orbe de runas e botão para pausar a animação (anima mesmo com "reduzir
      movimento" no sistema, por escolha do usuário)
- [x] Correções do uso real: prazo do SMART salvo derrubava os riscos; o agente repetia riscos já registrados
- [x] Teste manual com a IA real da jornada e dos riscos sem repetição (a aprovação de um plano já foi usada)
- [x] 8. Aba "Fontes" no livro (a antiga "Materiais"): arquivos enviados, pesquisas da web guardadas com os links e
      perguntas ao material (BM25 + `projects.material-question`, 20 por dia, fontes vindas dos trechos enviados)
- [x] Conversa sobre o projeto (capítulo próprio, substitui as perguntas ao material): estado do projeto, trechos dos
      materiais e histórico; 30 mensagens por dia, 5 delas com busca na web; só conversa, não altera o projeto
- [x] Nome de arquivo com acento aparecia trocado
- [x] Teste manual da "Conversa" com a IA real, com e sem web (feito pelo usuário e confirmado nesta sessão)
- [x] 9. Perguntas dirigidas do SMART: botão "Ver o que falta saber" no diálogo (uma chamada,
      `projects.agent-questions`); horas e prazo ausentes viram pergunta por código; a fonte é montada pelo servidor
- [x] 10. Observador depois da aprovação, na revisão semanal: risco, ritmo e ciclos de dependência; só propõe
      (`GET /projects/:id/observer`, sem IA e sem gravar; aparece em cada projeto do passo "Metas e ritmo")
- [x] Teste manual das perguntas do SMART (IA real) e do observador na revisão semanal
- [x] Etapas que só informam podem ser refeitas na página própria; não é necessário refazer o agente inteiro

## Fatia 7: Pesquisa Autônoma, Curriculum Builder e Starter Pack (08/12/2026)

- [x] A Pesquisa Autônoma inicia ligada no diálogo do agente; o currículo usa até 15 buscas focadas por projeto/dia e
      por execução, com cache de 30 dias; os outros tipos mantêm o limite de uma pesquisa por dia
- [x] Curriculum Builder pesquisa e resume fontes da web para propor pilares, marcos e trilha junto da WBS;
      até cinquenta fontes registradas são apresentadas com link e prévia
- [x] Starter Pack: até cinquenta guias/metodologias sugeridos são baixados em grupos de até três e extraídos com limites de segurança;
      o usuário escolhe URLs registradas antes de indexar o texto na busca BM25 do projeto
- [x] Limite do agente ampliado para 35 chamadas totais e 16 buscas por execução (15 do currículo e uma da calibração);
      progresso mostra os dois contadores
- [x] Limite de fontes web indexadas ampliado de 20 para 50 por projeto; limite de uploads permanece 10
- [x] Texto externo é delimitado no prompt e tratado como dado; URLs apresentadas vêm do registro da busca,
      nunca de texto gerado pelo modelo
- [x] Busca de páginas remotas protege contra SSRF: valida DNS/IP, cada redirecionamento, protocolo e porta;
      limita timeout, bytes e páginas de PDF
- [x] Aprovação de fontes é explícita; a pesquisa, trilha e guias ficam no rascunho e só materiais escolhidos
      são persistidos no projeto
- [x] Testes da WBS em duas etapas aprovados sem Gemini, Atlas ou rede externa. Execução completa em 09/12/2026:
      Backend 211/211 suítes (1.983 testes) e Frontend 137/137 arquivos (1.567 testes). A falha intermitente do
      Backend era `task-lifecycle.characterization.spec.ts` ("a falha de um ouvinte não desfaz a conclusão"): o
      `beforeEach` apagava o banco com os ouvintes do teste anterior ainda rodando, e um deles gravava uma falha
      "Task not found" que o teste seguinte lia como sua. Corrigido esperando os ouvintes antes de limpar e filtrando
      a falha pela tarefa do teste; 3 execuções seguidas passaram sob carga. A falha do Frontend não voltou em 5
      execuções completas (3 + 2 sob carga), então a causa não foi achada; reabrir se reaparecer.
- [x] Build do Backend aprovado; `lint:deps` com 0 erros e os 3 avisos conhecidos.
- [x] Build do Frontend concluído em 09/12/2026 (`nuxt build`, 52 s, sem `EPERM`; o erro anterior foi do ambiente).
- [x] Typecheck: `vue-tsc` instalado (`npm run typecheck` no Frontend) e com 0 erros, no app e nos testes. Os 222 erros
      antigos (`noUncheckedIndexedAccess` do Nuxt 4) foram corrigidos: `!` onde a lógica garante o índice, guardas onde
      não garante, e tipos alinhados. Os aliases de status (`completed`, `in_progress`, `pending`) continuam contando
      como antes, via `isStatus`.
- [ ] Pendências do typecheck (dependem de decisão ou de conferência): `Task.deadline` está tipado como `Date`, mas a
      API devolve ISO (string); o cast em `useCalendar.ts` esconde isso. No `use-calendar.spec.ts`, `{ _id: 't2', ...task() }`
      ficou com `_id` 't1' (o spread sobrescreve), então o teste de "reschedule('t2')" pode não testar o que diz.
      Os `as any` nos testes (SettingsDialog, recurring, kanban) ficaram por praticidade.
- [x] Pesquisa real do Gemini e indexação de fontes foram exercitadas e confirmadas pelo usuário, inclusive nesta entrega
- [x] Requisitos 1, 2 e 4 atualizados; requisito 5 (embeddings) permanece fora desta entrega

### Pendências herdadas das fatias 1 a 5

- [x] WBS em duas etapas: mapa de temas e marcos, com frequências e pesos calculados no servidor a partir das provas;
      a etapa seguinte usa o mapa para ordenar os pacotes e distribuir as horas. No agente, cada etapa pode ser refeita
      pela página própria; referências por pacote são preservadas e filtradas contra fontes registradas; a aprovação
      continua controlando o que é gravado
- [ ] Embeddings (`GEMINI_EMBEDDING_MODEL`) com `cosineSimilarity` e o padrão de `ai-wiki.service.ts`, quando o BM25
      falhar em materiais maiores; base do tutor do projeto
- [x] REQUISITOS itens 1, 2 e 4: Pesquisa Autônoma integrada ao agente, geração de trilha e curadoria/indexação
      aprovada de fontes web; ver Fatia 7
- [ ] REQUISITOS item 5: embeddings e tutor do projeto
- [~] Prompt dedicado para gerar a WBS com materiais: julgado desnecessário (o `projects.wbs-generation` já pede
  `sources`); reavaliar só se o volume de materiais estourar o contexto

## Segurança e custo (revisar a cada fatia)

- [x] Nenhuma chamada nova de IA sem entrada no registro de prompts e `budget`
- [x] Modelo forte só com teto diário (a busca na web também respeita o teto; esgotado, cai no modelo de reserva)
- [x] Limite de tamanho e quantidade de uploads
- [x] Testes sem Gemini e sem Atlas; app nunca iniciado com `.env` de produção
