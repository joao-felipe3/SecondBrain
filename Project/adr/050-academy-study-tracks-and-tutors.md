# ADR-050: Academia dos Sábios — Trilhas de Estudo, Tutores e Pesquisa em Dois Níveis (Fase 18)

- **Status**: ✅ Aceito
- **Data**: 2026-12-29
- **Domínio**: Backend e Frontend

## 1. Contexto

A Fase 18 entrega a **Academia dos Sábios** (`/academy`), primeiro prédio fora da Guilda dedicado ao aprendizado acelerado com agentes tutores, pré-requisitos, roadmaps, pesquisa web, flashcards/SRS, quizzes, modo de estudo minimalista e acompanhamento de proficiência.

O domínio de estudos precisa crescer de forma incremental (5 fatias) sem acoplar o novo prédio às regras de entrega de projetos da Guilda, sem estourar custos de IA com chamadas caras de pesquisa profunda e sem vazar dados pessoais de estudo para o modelo sem consentimento explícito.

## 2. Decisão

### 2.1 Entidade própria `StudyTrack` com vínculo opcional a `Project`

- O módulo `Backend/src/academy/` persiste **Trilhas de Estudo (`StudyTrack`)** próprias em coleção dedicada (`study_tracks`), separadas da coleção de projetos da Guilda (`projects`).
- Cada trilha possui um `projectId` opcional: quem quiser conectar a trilha a um projeto existente na Biblioteca (e habilitar sugestões da fonte `study` na Fatia 4, prevista na [ADR-024](024-progress-suggestions-and-city-places.md)) pode fazê-lo, sem tornar obrigatório criar um projeto para estudar um tema.
- Na cidade de Athenodora (`Frontend/composables/ui/useRoomNav.ts`), `academy` muda de `construction` para `open` apontando para `/academy`, acendendo o marco da Academia dos Sábios automaticamente no mapa interativo (`/city`).

### 2.2 Configuração de tutor e controles explícitos de privacidade (Itens 1 e 15)

- Cada trilha configura seu tutor:
  - `tone`: `'socratic' | 'direct' | 'practical' | 'gentle'`
  - `complexity`: `'beginner' | 'intermediate' | 'advanced'`
  - `goal`: objetivo claro do estudante
  - `currentBackground`: base atual informada pela pessoa (usada para checar pré-requisitos)
  - `weeklyHours`: disponibilidade semanal estimada
- **Privacidade por trilha (`privacy`) — controle explícito do que sai para a IA:**
  - `allowAi`: liga/desliga o uso de IA na trilha (quando desligado, roadmaps e revisões usam regras locais ou edição manual).
  - `shareBackground`: decide se a biografia/base atual do estudante é enviada nos prompts do tutor (padrão `true` apenas se a pessoa preencher e deixar marcado).
  - `shareStudyHistory`: decide se o histórico de módulos concluídos e notas de desempenho é enviado para personalizar respostas (padrão `false` — opt-in explícito).
  - `allowWebResearch`: autoriza consultas web para a trilha (padrão `false` — opt-in explícito).

### 2.3 Pré-requisitos, módulos de aquecimento e Roadmap editável (Itens 3 e 4)

- Cada trilha guarda:
  - `prerequisites`: lista estruturada de conceitos-base (`topic`, `status: 'known' | 'needs-warmup' | 'skipped'`, `reason`, `warmupModuleId?`).
  - `modules`: sequência ordenada de módulos (`id`, `order`, `title`, `summary`, `kind: 'warmup' | 'core' | 'practice'`, `estimatedMinutes`, `status: 'pending' | 'in_progress' | 'completed'`, `objectives`).
- A geração assistida por IA passa obrigatoriamente pelo registro de prompts (`PROMPT_CATALOG` em `Backend/src/ai/registry/prompt-catalog.ts`, prompt `academy.roadmap`) validado via `generateValidated` ([ADR-014](014-prompt-registry-and-ai-guardrails.md), [ADR-033](033-background-jobs-and-app-changes.md)).
- **Plano B determinístico local:** se a IA estiver desligada (`privacy.allowAi === false`), sem chave, ou acima do teto diário (`AiBudgetService`), a Academia monta um roadmap estruturado e módulos de aquecimento por regra local editável, nunca travando o estudo.

### 2.4 Pesquisa web em dois níveis com proteção de custo (Itens 2 e 5 — Fatia 2)

- **Nível 1 (padrão diário econômico):** busca rápida e barata via Gemini com Search Grounding para curadoria de links gratuitos (documentações, artigos, vídeos curtos) e resumos por módulo.
- **Nível 2 (sob demanda explícita):** botão dedicado **"Pesquisa Profunda"** reutilizando `DeepResearchService` (`Backend/src/ai/services/core/deep-research.service.ts`), exibindo antes a reserva estimada em dólares e o saldo diário de `AI_DAILY_BUDGET_USD`.

### 2.5 Fatia 3: Flashcards, SRS (SM-2) e Quizzes (Itens 7, 8 e 9)

- **Coleções irmãs dedicadas:** `study_flashcards` e `study_quizzes` (ambas registradas no `EXPORTED` de `data-export.catalog.ts`), com posse validada sempre via `AcademyService.getById(userId, trackId)` e filtros Mongo protegidos por `{ $eq }` / `isValidObjectId`.
- **SM-2 determinístico (`academy-srs.rules.ts`):** `easeFactor` inicial `2.5` (limites `1.3`–`3.0`), reaprendizado de `10 min` ao marcar `again` (com incremento de `lapses`), teto de `365 dias`, limite de `20` cartões novos por sessão e marco de maturidade em `21 dias`.
- **Gabarito oculto e fallback local:** enquanto `status === 'open'`, `toClientQuestion` omite `correctIndex`, `modelAnswer` e `explanation`. Questões objetivas são corrigidas localmente; respostas abertas/código passam por `academy.quiz-grade` (com `sanitizeAiText`), caindo para modo `self-check` (`scorePercent: null`) quando `allowAi === false` ou a IA falha.

### 2.6 Fatia 4: Modo de Estudo Minimalista, Fadiga, Coping e Fonte `'study'` (Itens 11, 12 e 14)

- **Sessões e notas rápidas:** coleção `study_sessions` (registrada no `EXPORTED` de `data-export.catalog.ts`) + campo `quickNotes` no módulo.
- **Radar de bloqueios (`academy-focus.rules.ts`):** regra determinística detecta desvio ≥ 25% da estimativa, sessão longa ≥ 60 min, RPE ≥ 8 (ou média recente ≥ 7,5), ≥ 3 sessões no módulo sem concluir e sinal explícito de travamento.
- **Intervenção de coping (`academy.coping`):** gera `micro-exercise` (2 min), `worked-example` ou `active-break` (5 min) via `generateValidated` com fallback determinístico local quando `allowAi === false`.
- **Fonte `'study'` (`ADR-024`):** ao registrar sessão, `AcademyFocusService` publica `study.session_logged` no `DomainEventBus`; `StudyProgressService` (desacoplado em `progress/`) propõe uma sugestão de sessão na tarefa aberta compatível do projeto vinculado quando a fonte `'study'` está ligada.

### 2.7 Fatia 5: Progresso, Skill Trees e Exportação Markdown (Itens 13 e 15)

- **Proficiência determinística + diagnóstico opcional por IA (`academy.proficiency`):** `computeTrackMastery` agrega status do módulo, maturidade SRS, média em quizzes e tempo focado em uma pontuação `0..100` (`Iniciante / Aprendiz / Praticante / Domínio`). A estimativa comentada por IA só envia dados de histórico quando `privacy.allowAi && privacy.shareStudyHistory`; caso contrário, devolve diagnóstico determinístico local.
- **Conexão às Skill Trees da Fase 10:** `AcademyMasteryService` lê o snapshot real de `SkillTreeService` (`GamificationModule`), e `AcademyProgressTab.vue` oculta o bloco gamificado automaticamente quando o modo sem jogo (`useGameOn() === false`) está ativo.
- **Exportação completa em Markdown:** `GET /academy/tracks/:id/export/markdown` e `GET /academy/export/markdown` geram Markdown limpo contendo pré-requisitos, roadmap, notas rápidas, links curados, resumos/analogias, dossiê Deep Research, flashcards, quizzes, sessões e logs completos do chat com o tutor.

### 2.8 Entrega em 5 fatias verticais

1. **Fatia 1:** Fundação da Academia (`/academy`), CRUD de trilhas, configuração de tutor + privacidade, pré-requisitos com aquecimento e roadmap gerável/editável (itens 1, 3, 4 e base do 15).
2. **Fatia 2:** Pesquisa web em dois níveis, curadoria por módulo, resumos/analogias em múltiplos níveis (`ELI10`, `Prático`, `Aprofundado`) e chat contínuo com o tutor (itens 2, 5, 6 e 10).
3. **Fatia 3:** Flashcards automáticos/manuais, motor SRS SM-2 determinístico e quizzes/drills dinâmicos com correção comentada (itens 7, 8 e 9).
4. **Fatia 4:** Modo de Estudo Minimalista (leitura + Pomodoro + notas rápidas), detecção de bloqueios/fadiga, intervenções tutoradas antiprocrastinação e ativação da fonte `'study'` em `progress-sources.ts` (itens 11, 12 e 14).
5. **Fatia 5:** Painel de Progresso conectado às Skill Trees (desligável no modo minimalista), exportação completa em Markdown e QA em desktop/mobile `360px` (itens 13 e 15).

## 3. Drivers

- Manter a Guilda (trabalho/execução) e a Cidade/Academia (estudo/vida) coesas e desacopladas.
- Proteger o orçamento diário de IA (`AiBudgetService`) evitando disparos automáticos de `DeepResearchService`.
- Respeitar a regra `ai-not-to-domain` (`Backend/.dependency-cruiser.js`): prompts ficam em `src/ai/prompts/academy/`, sem importar o módulo de domínio `src/academy/`.
- Garantir autonomia local: toda trilha e roadmap podem ser criados, reordenados e concluídos manualmente sem depender de LLM.

## 4. Consequências

- **Positivas:** o prédio `Academia dos Sábios` já abre na cidade de Athenodora na Fatia 1; as fatias 2–5 ampliam o mesmo módulo `Backend/src/academy/` e `Frontend/features/academy/` sem migrar contratos existentes.
- **Trade-offs:** o modelo de `StudyTrack` começa enxuto e cresce por subdocumentos/coleções irmãs (flashcards, mensagens do tutor, relatórios de pesquisa) nas fatias seguintes.

## 5. Onde no código

- `Backend/src/academy/` (`academy.module.ts`, `academy.controller.ts`, `study-track.schema.ts`, `academy.service.ts`, `academy-planner.service.ts`, `academy.rules.ts`)
- `Backend/src/ai/prompts/academy/roadmap.prompts.ts` e `Backend/src/ai/registry/prompt-catalog.ts` (`academy.roadmap`)
- `Frontend/pages/academy/index.vue`, `Frontend/features/academy/`, `Frontend/composables/ui/useRoomNav.ts`

## 6. ADRs Relacionadas

- [ADR-002](002-module-separation.md) · [ADR-014](014-prompt-registry-and-ai-guardrails.md) · [ADR-021](021-classes-and-skill-tree-progression.md) · [ADR-024](024-progress-suggestions-and-city-places.md) · [ADR-033](033-background-jobs-and-app-changes.md) · [ADR-039](039-notes.md)

## Estudo cronometrado no jogo (30/12/2026)

- Uma sessão com pelo menos 5 minutos **no cronômetro** rende como um foco: XP, moedas, Sanidade e um dia de ação.
  Minutos só digitados não rendem.
- Ela anda a quest ativa da Aventura, qualquer que seja a tarefa dela, porque o estudo não tem tarefa.
- O mesmo tempo não paga duas vezes: se um pomodoro já contou o intervalo, o estudo não rende; e a sugestão de progresso
  que nasceu de um estudo premiado só registra o tempo.
- Não entra no combate nem na evidência de Bloco Maker da árvore de habilidades.

## Revisão da separação entre trilha e projeto (01/01/2027)

A seção 2.1 separou trilha e projeto para a Academia nascer sem depender das regras de entrega da Guilda. No uso, os dois
ficaram parecendo entidades sem relação: o vínculo existia só do lado da trilha, e o tempo de estudo era registrado em dois
lugares. Num projeto de estudo, a trilha passa a nascer do plano, com um progresso e um registro de tempo só (itens 26 a 29 da
Fase 18 em [REQUISITOS.md](../REQUISITOS.md)).

- **Módulo e tarefa convivem ligados.** A tarefa segue no mural e no "Meu dia"; o módulo guarda resumos, cartões e anotações. A
  ligação mora no módulo (`link`), com o nome e a estimativa de quando foram ligados: é por eles que se sabe o que mudou no
  projeto, sem desfazer o nome que a pessoa trocou na Academia.
- **Com WBS, o módulo é o pacote**, porque é dele que saem as estimativas. Ele conclui quando não sobra tarefa aberta.
- **A Academia conhece os projetos, e não o contrário.** O projeto não guarda a trilha. A previsão recebe as horas e as revisões da
  trilha por `PaceService.useStudyLoads`, que a Academia preenche ao subir.
- **Nada muda sem ser visto.** A trilha acompanha conclusão e tempo sozinha; já tarefa nova, renomeada ou apagada aparece numa prévia,
  e só vale o que estava nela (`fingerprint`). Módulo com estudo nunca sai: fica na trilha, solto.
- **Concluir pela Academia segue as regras da tarefa** (checklist completo). Reabrir existe só por ali: a tarefa volta ao mural com o
  que já rendeu, e concluir de novo não rende outra vez.
- **O tempo entra uma vez.** A sessão da Academia vira tempo sem cronômetro na tarefa ligada, pulando o que um pomodoro já contou. Sem
  tarefa aberta no módulo, entra direto nas horas do projeto (`source: 'academy'`). Nesses projetos não há mais sugestão de progresso a
  confirmar; a trilha que só aponta para um projeto continua com ela.
- **Do projeto e da tarefa se chega ao estudo** (item 30). A Academia abre pelo endereço: `/academy?trilha=` com `modulo=` (Modo de
  Estudo) ou `abrir=cartoes|quizzes`. As tarefas ligadas vêm de `GET /academy/task-links`, num pedido só para a lista inteira. O
  "Iniciar foco" da tarefa não leva para lá, porque no Modo de Estudo o tempo só conta quando a sessão é registrada.
- **Continua:** as coleções separadas, o vínculo opcional e a trilha que existe sem projeto. Apagar o projeto solta a trilha.

No código: `academy-project.rules.ts` (o que vira módulo e o que mudou), `academy-project.service.ts` (reconhecer, criar e manter) e
`academy-project-progress.service.ts` (concluir, reabrir e contar o tempo).

## As notas na Academia (02/01/2027)

Itens 16 e 17 da Fase 18. Para a pessoa estudar a partir do que ela mesma escreveu, sem copiar texto de um lugar para outro:

- **A ligação mora na nota**, como as outras ([ADR-039](039-notes.md)): `links` aceita `track` e `module`. O módulo só lista quem aponta
  para ele. A nota abre a trilha em `/academy?trilha=` com `roteiro=`, no roteiro, e não no Modo de Estudo (`modulo=`). Módulo com nota ligada conta como estudado, e replanejar não o tira.
- **Os nomes vêm de uma rota leve**, `GET /academy/outline`, porque a nota abre de qualquer sala e a trilha inteira traz resumos e pesquisa.
- **O cartão é conferido antes de existir.** A prévia nasce no aparelho, sem IA, do que já está escrito como pergunta e resposta ou "termo:
  definição". A rota de sugestão devolve cartões e não guarda nada; outra guarda os aceitos, com a nota de origem (`noteId`). O texto é do
  cartão: mudar ou apagar a nota não mexe nele.
- **A IA só lê com a chave `useMyNotes`**, que começa desligada em cada trilha, e nunca a nota particular. Quem confere é o servidor, pela
  nota guardada.
- **O cartão segue a nota de onde saiu.** O feito de uma nota particular, ou de uma trilha com a chave desligada, não vai nos pedidos à IA. Para
  o Claude ([ADR-040](040-outside-keys.md)), ele só aparece se a chave de acesso puder ler notas.

No código: `academy-notes.service.ts`, `NoteCards.vue`, `noteCards.ts` e `useStudyOutline.ts`.
