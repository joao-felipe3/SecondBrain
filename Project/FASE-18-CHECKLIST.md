# Fase 18: checklist da Academia dos Sábios

**Domínio:** Agentes Tutores e Aprendizado Acelerado (`Backend/src/academy/`, `Frontend/features/academy/`, rota `/academy`).
Os números entre parênteses correspondem aos 15 itens da Fase 18 em [REQUISITOS.md](REQUISITOS.md). Arquitetura registrada na [ADR-050](adr/050-academy-study-tracks-and-tutors.md).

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
- [ ] QA completo desktop e mobile (`360px+`) de todos os 15 itens.
