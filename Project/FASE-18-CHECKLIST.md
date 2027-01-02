# Fase 18: checklist da Academia dos Sábios

**Domínio:** Agentes Tutores e Aprendizado Acelerado (`Backend/src/academy/`, `Frontend/features/academy/`, rota `/academy`).
Os números entre parênteses correspondem aos 31 itens da Fase 18 em [REQUISITOS.md](REQUISITOS.md). Arquitetura registrada na [ADR-050](adr/050-academy-study-tracks-and-tutors.md).

## Decisões fechadas antes do código

- [x] Entidade própria `StudyTrack` na Academia (`/academy`) com vínculo opcional a um `Project` da Guilda.
- [x] Pesquisa web em dois níveis: busca rápida econômica por padrão + botão explícito de Pesquisa Profunda (`DeepResearchService`) com aviso de reserva de custo.
- [x] Visual da Fatia 1: UI diegética limpa em pergaminho/madeira (sem gasto de arte até validar o fluxo).
- [x] ADR-050 publicada e vinculada ao índice de ADRs.

## Fatia 1: Fundação da Academia, Tutor, Pré-requisitos e Roadmap

- [x] Abrir `Academia dos Sábios` (`/academy`) no catálogo único `GUILD_ROOMS` e no mapa interativo de Athenodora.
- [x] CRUD de trilhas de estudo com configuração de tutor: tom, complexidade, objetivo, base atual e vínculo opcional a projeto (1).
- [x] Controles de privacidade por trilha escolhendo explicitamente o que enviar para a IA: usar IA, compartilhar base atual, histórico de estudo e pesquisa web (15 — parte 1).
- [x] Mapeamento e validação de pré-requisitos com geração de módulos de aquecimento (`kind: 'warmup'`) e opção de marcar como já dominado ou pulado (4).
- [x] Geração assistida por IA (`academy.roadmap` no `PROMPT_CATALOG` + `generateValidated`) e fallback determinístico local para roadmaps sequenciais editáveis com tempo estimado por módulo (3).
- [x] Interface completa da Academia (`/academy`) responsiva a partir de 360px: lista de trilhas, criação/edição do tutor e privacidade, diagnóstico de pré-requisitos e gerenciamento interativo de módulos (adicionar, reordenar, editar tempo/status, remover).
- [x] Testes unitários Backend + Frontend, `lint`, `lint:deps`, `typecheck` e `build` verdes.

## Fatia 2: Pesquisa, Curadoria, Resumos/Analogias e Chat do Tutor

- [x] Pesquisa web econômica por etapa (curadoria de links gratuitos: docs, artigos, vídeos curtos + links manuais com validação de URL segura) + botão explícito de Pesquisa Profunda (`DeepResearchService`) com status de orçamento e retomada em segundo plano (2, 5).
- [x] Resumos executivos e analogias sob demanda em múltiplos níveis de profundidade (`ELI10`, `Prático`, `Aprofundado`) com pontos-chave, checagem de Active Recall e fallback local (6).
- [x] Chat contínuo com o tutor da trilha (`study_tutor_messages`), escopo por trilha ou módulo, sugestões de continuação e busca web opcional respeitando as chaves de privacidade (10).

## Fatia 3: Memória Ativa — Flashcards, SRS (SM-2) e Quizzes

- [x] Geração automática (e edição manual) de flashcards a partir de resumos/módulos em `study_flashcards`, com deduplicação e fallback local (7).
- [x] Motor SRS SM-2 determinístico (`academy-srs.rules.ts`) com fila diária de revisão (`Errei / Difícil / Bom / Fácil`), atalhos de teclado e contador de revisões pendentes por trilha (8).
- [x] Quizzes e drills dinâmicos (objetivos, discursivos e de código) em `study_quizzes`, gabarito oculto enquanto aberto, correção objetiva local e correção comentada por IA com fallback de autoavaliação (9).

## Fatia 4: Modo de Estudo Minimalista, Bloqueios e Intervenção

- [x] Modo de Estudo Minimalista (`AcademyStudyMode.vue`) integrado a `useFocusMode` (oculta barra, mapa e drawers), exibindo leitura/resumo/links, cronômetro Pomodoro (`25m / 15m / 5m / 2m`) e notas rápidas persistidas por módulo (14).
- [x] Detecção determinística de bloqueios e fadiga (`academy-focus.rules.ts` + coleção `study_sessions`): desvio ≥ 25% da estimativa, sessão longa (≥ 60 min), RPE alto (≥ 8 ou média ≥ 7,5), 3+ sessões sem concluir e travamento sinalizado (11).
- [x] Intervenção tutorada antiprocrastinação (`academy.coping` via `generateValidated` + fallback local) com micro-exercício de 2 min, exemplo comentado pronto e pausa ativa guiada de 5 min (12).
- [x] Fonte `'study'` ativada em `progress-sources.ts`, evento `study.session_logged` e `StudyProgressService` propondo sugestões de sessão para trilhas vinculadas a um projeto (`ADR-024`).

## Fatia 5: Progresso (Skill Trees), Exportação Markdown e QA

- [x] Painel de Progresso do Aprendizado (`AcademyProgressTab.vue` + `AcademyMasteryService`) com proficiência por módulo/trilha, diagnóstico opcional pela IA (`academy.proficiency`, respeitando `shareStudyHistory`) e conexão direta à `SkillTreeService` da Fase 10 respeitando o modo sem jogo (`useGameOn`) (13).
- [x] Exportação completa em Markdown por trilha (`GET /academy/tracks/:id/export/markdown`) e de toda a Academia (`GET /academy/export/markdown`), incluindo roadmaps, notas rápidas, resumos, pesquisa, flashcards, quizzes, sessões e logs de tutoria (15 — parte 2).
- [ ] QA completo desktop e mobile (`360px+`) dos itens 1 a 15.

## Segunda etapa: estudar a partir do que eu escrevo e dentro do projeto (itens 16 a 31)

Requisitos, regras e dúvidas em aberto em [REQUISITOS.md](REQUISITOS.md), na Fase 18.

### Fatia 6: estudo pelo Claude

- [x] Ferramentas no MCP: `listar_trilhas`, `ver_trilha`, `criar_trilha`, `adicionar_modulos`, `editar_modulo`, `guardar_resumo`, `criar_flashcards` e `editar_flashcard` (25).
- [x] Privacidade: trilha com a IA desligada não aparece; anotações só com a leitura de notas ligada na chave; situação dos módulos só com o histórico liberado na trilha (25).
- [ ] QA: pelo Claude Code, criar a trilha de um livro, gerar cartões de uma nota e revisá-los no celular (25).

### Fatia 7: o projeto de estudo

- [x] Fechar as dúvidas em aberto dos itens 26 a 31 em [REQUISITOS.md](REQUISITOS.md).
- [x] Reconhecer o projeto de estudo pelo tipo de trabalho ou pela meta, com confirmação (26).
- [x] Criar a trilha a partir do plano, também em projeto que já existe, com prévia antes de confirmar (27).
- [x] Concluir e reabrir módulo e tarefa juntos, com recompensa uma vez só; mudança no plano mostrada antes de aplicar (28).
- [x] Sessões, horas e ritmo num registro só, sem contar duas vezes, com as revisões dos cartões na previsão (29).
- [ ] QA no computador e no celular: ligar um projeto de verdade, concluir pelos dois lados, estudar com e sem pomodoro, mudar o plano e soltar a trilha (26 a 29).

### Fatia 8: a nota entra na Academia

- [x] Ligar nota a trilha e módulo, e a chave "Usar as minhas notas" por trilha (16).
- [x] Flashcards a partir de uma nota ou trecho, com prévia e origem (17).
- [ ] Trilha de livro pelo sumário; pelas tarefas de um projeto, já feita na Fatia 7 (19).
- [x] Estudo dentro da página do projeto, e a tarefa abrindo o modo de estudo (30).
- [ ] QA no computador e no celular: ligar uma nota a um módulo, virar um trecho em cartões (à mão e com a IA) e revisá-los (16, 17).
- [ ] QA no computador e no celular: abrir, pela página do projeto, o próximo módulo, os cartões, um quiz e uma anotação; estudar a partir da tarefa (30).

### Fatia 9: entender e lembrar

- [ ] Modelo de nota de leitura, com a versão de post-it (21).
- [ ] Recitar de memória e comparar com as notas (22).

### Fatia 10: revisar e manter o ritmo

- [ ] Revisão espaçada das notas e fila única com os cartões (23).
- [ ] Ritmo realista do livro (24).

### Fatia 11: a sessão completa

- [ ] Resumo e quiz com as notas como fonte principal (18).
- [ ] Sessão de leitura em etapas (20).
- [x] Projeto de estudo pelo Claude, com a trilha ligada (31).
- [x] Estudo ligado pelo Claude a um projeto que já existe (31).
- [ ] QA: pelo Claude Code, criar um projeto de estudo com capítulos e conferir a trilha no app (31).
- [ ] QA: ligar o estudo ao projeto "Cristianismo Puro e Simples" e conferir os módulos no app (31).
