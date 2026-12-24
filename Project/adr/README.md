# 🏛️ Architecture Decision Records (ADRs) — SecondBrain

Índice central de todas as Decisões de Arquitetura tomadas no **SecondBrain**, organizadas por identificador e domínio:

| ADR         | Título                                                                                  | Domínio                             |   Status    | Arquivo                                                                                                                  |
| :---------- | :-------------------------------------------------------------------------------------- | :---------------------------------- | :---------: | :----------------------------------------------------------------------------------------------------------------------- |
| **ADR-001** | Backend com NestJS + Mongoose                                                           | Backend                             |  ✅ Aceito  | [001-why-nestjs-mongoose.md](001-why-nestjs-mongoose.md)                                                                 |
| **ADR-002** | Separação de Módulos por Domínio                                                        | Arquitetura                         |  ✅ Aceito  | [002-module-separation.md](002-module-separation.md)                                                                     |
| **ADR-003** | Integração com Gemini API                                                               | Inteligência / IA                   |  ✅ Aceito  | [003-gemini-integration.md](003-gemini-integration.md)                                                                   |
| **ADR-004** | Estratégia de Validação em 3 Camadas                                                    | Segurança & Validação               |  ✅ Aceito  | [004-validation-strategy.md](004-validation-strategy.md)                                                                 |
| **ADR-005** | Motores de Visualização Gráfica (ECharts, Cytoscape & Dagre)                            | Visualização                        |  ✅ Aceito  | [005-visualization-engine.md](005-visualization-engine.md)                                                               |
| **ADR-006** | Arquitetura Diegética de UI em 3 Camadas no Nuxt 3 (RPG UI)                             | Frontend                            |  ✅ Aceito  | [006-diegetic-ui-architecture.md](006-diegetic-ui-architecture.md)                                                       |
| **ADR-007** | Gestão de Estado Global no Frontend (Pinia + Composables)                               | Frontend                            |  ✅ Aceito  | [007-frontend-state-management.md](007-frontend-state-management.md)                                                     |
| **ADR-008** | Automações CI/CD e Guardrails de Qualidade (GitHub Actions, Husky & Dependency-Cruiser) | DevOps & Qualidade                  |  ✅ Aceito  | [008-cicd-quality-guardrails.md](008-cicd-quality-guardrails.md)                                                         |
| **ADR-009** | Observabilidade de Banco de Dados e Logging de Queries Lentas (Mongoose Interceptor)    | Observabilidade                     |  ✅ Aceito  | [009-database-observability-logger.md](009-database-observability-logger.md)                                             |
| **ADR-010** | Camada de Consulta Semântica e Graph RAG (LLM Wiki & Knowledge Base)                    | IA & Documentação                   |  ✅ Aceito  | [010-graph-rag-llm-wiki.md](010-graph-rag-llm-wiki.md)                                                                   |
| **ADR-011** | Eventos de domínio tipados e barramento interno (Fase 7, Onda A)                        | Backend                             |  ✅ Aceito  | [011-domain-events-bus.md](011-domain-events-bus.md)                                                                     |
| **ADR-012** | Repositórios com tipos do domínio e fronteiras entre contextos (Fase 7, Onda B)         | Backend                             |  ✅ Aceito  | [012-repositories-and-context-boundaries.md](012-repositories-and-context-boundaries.md)                                 |
| **ADR-013** | Cache das leituras e avisos ao vivo, sem projeções gravadas (Fase 7, Onda C)            | Backend e Frontend                  |  ✅ Aceito  | [013-view-cache-and-live-updates.md](013-view-cache-and-live-updates.md)                                                 |
| **ADR-014** | Registro de prompts, guardrails da saída da IA e janela de contexto (Fase 7, Onda D)    | Backend                             |  ✅ Aceito  | [014-prompt-registry-and-ai-guardrails.md](014-prompt-registry-and-ai-guardrails.md)                                     |
| **ADR-015** | Ator do herói (estados e reações) e palco para a Fase 10                                | Frontend                            |  ✅ Aceito  | [015-hero-actor-and-stage.md](015-hero-actor-and-stage.md)                                                               |
| **ADR-016** | Rotina Invisível, âncoras, Durabilidade e ritual de encerramento (Fase 9)               | Backend e Frontend                  |  ✅ Aceito  | [016-invisible-routine-anchors-and-shutdown.md](016-invisible-routine-anchors-and-shutdown.md)                           |
| **ADR-017** | Narrativa, motor RPG, combate em tempo real e Crônicas (Fase 10)                        | Backend e Frontend                  |  ✅ Aceito  | [017-phase-10-rpg-combat-and-chronicles.md](017-phase-10-rpg-combat-and-chronicles.md)                                   |
| **ADR-018** | Monitoramento assistido, privacidade, regras Se-Então e EMA (Fase 11)                   | Backend e Frontend                  |  ✅ Aceito  | [018-phase-11-assisted-monitoring-and-ema.md](018-phase-11-assisted-monitoring-and-ema.md)                               |
| **ADR-019** | Guardião do OS amigável por padrão e Modo Carrasco só por opt-in (Fase 13)              | Cliente desktop, Backend e Frontend | 📝 Proposto | [019-os-guardian-friendly-default-and-opt-in-executioner.md](019-os-guardian-friendly-default-and-opt-in-executioner.md) |
| **ADR-020** | Direção de arte em pixel art da Fase 10 (PixelLab, paleta única e gasto controlado)     | Frontend e arte                     |  ✅ Aceito  | [020-phase-10-pixel-art-direction.md](020-phase-10-pixel-art-direction.md)                                               |
| **ADR-022** | Memórias de marco no Salão de Crônicas                                                  | Backend e jogo                      |  ✅ Aceito  | [022-milestone-memories.md](022-milestone-memories.md)                                                                   |
| **ADR-021** | Equilíbrio das classes e segundo grau da árvore de habilidades                          | Backend e jogo                      |  ✅ Aceito  | [021-classes-and-skill-tree-progression.md](021-classes-and-skill-tree-progression.md)                                   |
| **ADR-023** | Modelo único dos vitais e contratos comuns das Fases 13 e 14                            | Backend e Frontend                  |  ✅ Aceito  | [023-hero-vitals-and-shared-contracts.md](023-hero-vitals-and-shared-contracts.md)                                       |
| **ADR-024** | Sugestões de progresso e lugares da cidade (Fases 15A e 17A)                            | Backend, Frontend e cliente desktop | 📝 Proposto | [024-progress-suggestions-and-city-places.md](024-progress-suggestions-and-city-places.md)                               |
| **ADR-025** | Sessão de um dono só e API fechada por padrão (release da Fase 17)                      | Backend, Frontend e cliente desktop | 📝 Proposto | [025-single-owner-session.md](025-single-owner-session.md)                                                               |
| **ADR-026** | Tipo de trabalho herdado do projeto (Fase 15B)                                          | Backend e Frontend                  |  ✅ Aceito  | [026-work-types-from-projects.md](026-work-types-from-projects.md)                                                       |
| **ADR-027** | Trava das fontes, aberta por recompensas (extensão da Fase 6)                           | Backend, Frontend e cliente desktop | 📝 Proposto | [027-source-lock-opened-by-rewards.md](027-source-lock-opened-by-rewards.md)                                             |
| **ADR-028** | Semana leve como sugestão (Fase 15B)                                                    | Backend e Frontend                  |  ✅ Aceito  | [028-light-week-suggestion.md](028-light-week-suggestion.md)                                                             |
| **ADR-029** | Ajuda para começar a tarefa adiada, pelo mural (Fase 15B)                               | Backend e Frontend                  |  ✅ Aceito  | [029-start-help-on-stuck-tasks.md](029-start-help-on-stuck-tasks.md)                                                     |
| **ADR-030** | Diagnóstico inicial com três perguntas opcionais (Fase 15B)                             | Backend e Frontend                  |  ✅ Aceito  | [030-self-reported-baseline.md](030-self-reported-baseline.md)                                                           |
| **ADR-031** | Plano de 4 a 8 semanas com um projeto principal (Fase 15B)                              | Backend e Frontend                  |  ✅ Aceito  | [031-cycle-plan.md](031-cycle-plan.md)                                                                                   |
| **ADR-032** | Ajustar a semana que não cabe, uma proposta por vez (Fase 15B)                          | Backend e Frontend                  |  ✅ Aceito  | [032-week-adjustments.md](032-week-adjustments.md)                                                                       |

---

## Estrutura Padrão de uma ADR

Cada ADR neste diretório segue o template formal:

1. **Contexto**: O problema ou força motriz por trás da decisão.
2. **Decisão**: A escolha arquitetural adotada.
3. **Drivers**: Justificativas técnicas e de produto.
4. **Detalhes de Aplicação**: Trechos de código ou configurações no repositório.
5. **Onde no código**: Links diretos para os arquivos do projeto.
6. **Consequências**: Positivas e trade-offs assumidos.
7. **Validação**: Critérios de aceite e testes.
8. **ADRs Relacionadas**: Grafo de hiperlinks entre decisões.
