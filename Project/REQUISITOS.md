# 📋 Acompanhamento de Requisitos - Second Brain

> **Última atualização:** 29/12/2026
> **Status do Projeto:** Fases 0 a 13 completas, com QA concluído (a Fase 13 fechou em 28/12/2026); extensões da Fase 6 (26/26) e da Aventura (47/47), Fases 14 (26/26) e 16 (27/27) fechadas no código e Fase 15 (29/30) quase completa, faltando QA; Fase 17 concluída com QA em 30/12/2026 (38/38, no ar em casa desde 26/12/2026); Fase 17A (14/15 no código) e Fase 17B (24/24 no código) em andamento; Fases 18 a 20 planejadas

---

## 📊 Resumo do Progresso

| Fase                                              | Total | Prototipado | Frontend   | Backend  | QA         | Progresso   |
| ------------------------------------------------- | ----- | ----------- | ---------- | -------- | ---------- | ----------- |
| Fase 0 - MVP                                      | 15    | 15/15 ✅    | 15/15 ✅   | 15/15 ✅ | 15/15 ✅   | 🟢 100%     |
| Fase 1 - Eficiência                               | 29    | 29/29 ✅    | 29/29 ✅   | 29/29 ✅ | 29/29 ✅   | 🟢 100%     |
| Fase 2 - Micro-Tarefas                            | 22    | 22/22 ✅    | 22/22 ✅   | 22/22 ✅ | 22/22 ✅   | 🟢 100%     |
| Fase 3 - DevOps & Refactoring                     | 38    | 38/38 ✅    | Docs ✅    | 38/38 ✅ | 38/38 ✅   | 🟢 100%     |
| Fase 4 - Refatoração & Interface RPG (Frontend)   | 114   | 114/114 ✅  | 114/114 ✅ | 88/88 ✅ | 114/114 ✅ | 🟢 100%     |
| Fase 5 - Produtividade Avançada                   | 19    | 19/19 ✅    | 19/19 ✅   | 10/10 ✅ | 19/19 ✅   | 🟢 100%     |
| Fase 6 - Gamificação Essencial                    | 24    | 24/24 ✅    | 24/24 ✅   | 24/24 ✅ | 24/24 ✅   | 🟢 100%     |
| Fase 6 (extensão) - Recompensas e Fontes          | 26    | —           | 26/26      | 26/26    | 0/26       | 🟡 Falta QA |
| Fase 7 - Feature Freeze II (EDA, DDD & CQRS)      | 14    | —           | 1/1 ✅     | 14/14 ✅ | 14/14 ✅   | 🟢 100%     |
| Fase 8 - Criação de Projetos com Agente           | 8     | 8/8 ✅      | 8/8 ✅     | 8/8 ✅   | 8/8 ✅     | 🟢 100%     |
| Fase 9 - Rotina Invisível, Âncoras e Desligamento | 31    | 31/31 ✅    | 31/31 ✅   | 31/31 ✅ | 31/31 ✅   | 🟢 100%     |
| Fase 10 - Narrativa e Motor RPG                   | 54    | 54/54 ✅    | 54/54 ✅   | 42/42 ✅ | 54/54 ✅   | 🟢 100%     |
| Fase 10 (extensão) - Aventura                     | 60    | —           | 47/47      | 47/47    | —          | 🟡 Falta QA |
| Fase 11 - Monitoramento e Interpretação Assistida | 10    | 10/10 ✅    | 10/10 ✅   | 10/10 ✅ | 10/10 ✅   | 🟢 100%     |
| Fase 12 - Arquitetura Cognitiva                   | 28    | 28/28 ✅    | 28/28 ✅   | 28/28 ✅ | 28/28 ✅   | 🟢 100%     |
| Fase 13 - Guardião do OS (Dopamina Digital)       | 21    | 21/21 ✅    | 21/21 ✅   | 20/20 ✅ | 21/21 ✅   | 🟢 100%     |
| Fase 14 - Vitais do Herói                         | 26    | 26/26       | 26/26      | 26/26    | 0/26       | 🟡 Falta QA |
| Fase 15 - Progresso Automático e Espelho          | 30    | 29/30       | 29/30      | 29/30    | 0/30       | 🟡 97%      |
| Fase 16 - IA Autônoma e Game Master Adaptativo    | 27    | 27/27       | 27/27      | 27/27    | 0/27       | 🟡 Falta QA |
| Fase 17 - Polimento, Segurança e Mobile           | 38    | 28/28       | 35/35      | 33/33    | 38/38      | 🟢 100%     |
| Fase 17A - A Cidade                               | 15    | 3/15        | 12/15      | 1/15     | 0/15       | 🟡 93%      |
| Fase 17B - Organização Pessoal                    | 24    | 24/24       | 24/24      | 24/24    | 0/24       | 🟡 Falta QA |
| Fase 18 - Agentes Tutores e Aprendizado Acelerado | 31    | 22/29       | 22/29      | 24/31    | 0/31       | 🟡 76%      |
| Fase 19 - Treino e Alimentação                    | 36    | 36/36       | 36/36      | 36/36    | 0/36       | 🟡 Falta QA |
| Fase 20 - Relacionamentos                         | 46    | 46/46       | 46/46      | 46/46    | 0/46       | 🟡 Falta QA |

---

## 🚀 Fase 0 - MVP - Funcionalidades Essenciais

### Gestão de Tarefas

| #   | Requisito                                                          | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 1   | Criar tarefas com nome, descrição, prazo, prioridade e dificuldade | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Visualizar tarefas                                                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Atualizar tarefas                                                  | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Excluir tarefas                                                    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Marcar tarefas como concluídas                                     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Gestão de Projetos

| #   | Requisito                                               | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 6   | Criar projetos com nome e descrição                     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | Associar tarefas a projetos                             | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Visualizar detalhes de um projeto e suas tarefas        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Editar projetos                                         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Excluir projetos com opção de manter ou excluir tarefas | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Integração com IA

| #   | Requisito                                                          | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 11  | Gerar automaticamente tarefas para um projeto com auxílio de IA    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Visualizar sugestões de tarefas geradas pela IA antes de confirmar | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 13  | Editar sugestões de tarefas geradas pela IA                        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Confirmar ou descartar sugestões de tarefas geradas pela IA        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Requisitos Não Funcionais

| #   | Requisito            | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | -------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 15  | Interface responsiva | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

---

## ⚡ Fase 1 - Eficiência: Integração de LLM na Definição e Gestão de Projetos

### Definição e Clarificação de Projetos (Catchball via Chat)

| #   | Requisito                                                                             | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 1   | Chat interativo de Catchball para refinar objetivos do projeto                        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | LLM deve fazer perguntas estratégicas para validar clareza do projeto                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Geração automática de Objetivos SMART baseado no conversa                             | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Exibição estruturada de SMART (Específico, Mensurável, Atingível, Realista, Temporal) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Revisão 28/11/2026 (requisitos 1–4):** o objetivo SMART passou a ser checado contra a realidade. A IA estima o esforço total em horas e um cálculo determinístico compara com o prazo e as horas semanais disponíveis (tolerância de 15%). Quando não cabe, o SMART propõe um prazo realista (fim do mês no ritmo semanal) e a data pedida vira marco intermediário; o painel de realidade aparece no planejador e na página SMART. A resposta sugerida pela IA no catchball não vaza mais o prompt: as partes de raciocínio do modelo (Gemma 4) são filtradas antes de exibir.

### Estrutura Analítica do Projeto (WBS/EAP)

| #   | Requisito                                                                 | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 5   | Geração automática de WBS (Estrutura Analítica do Projeto) via LLM        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 6   | Visualização hierárquica da WBS (tree view com expansão/colapso)          | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | Aplicação da Regra dos 8/80 - validar que pacotes tenham entre 8-80 horas | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Sugestão de decomposição quando pacote viola a regra 8/80                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Conversão automática de WBS em tarefas (criar tarefas a partir da WBS)    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Revisão 28/11/2026 (requisitos 5–9):** o tamanho da WBS segue o esforço estimado no SMART: orçamento de horas = esforço, cerca de 40h por pacote (mínimo 3, máximo 50 pacotes, nenhum acima de 70h), com ajuste da árvore ao orçamento. A conversão em tarefas acontece por onda (Rolling Wave): os pacotes são fatiados entre as ondas e só a onda atual e a seguinte viram micro-tarefas, na "Forja de Missões".

### Planejamento de Etapas, Prazos e Dependências

| #   | Requisito                                                                                        | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 10  | Capturar três estimativas (otimista, provável e pessimista) para cada etapa relevante da jornada | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Calcular automaticamente o tempo esperado da etapa usando PERT: TE = (O + 4M + P) / 6            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Identificar dependências lógicas entre etapas, hábitos ou subtarefas via LLM                     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 13  | Calcular a sequência mais sensível a atrasos em uma meta pessoal ou projeto individual           | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Alertar o usuário sobre etapas sem folga que merecem atenção imediata                            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Revisão 28–29/11/2026 (requisitos 13–14):** para um projeto de uma pessoa, planejado em ondas, a folga por tarefa do CPM não respondia a pergunta certa. A página do Caminho Crítico virou **Ritmo & Prazo** (`GET /projects/:id/pace`): horas restantes de todos os pacotes ÷ ritmo planejado e real (últimas 4 semanas), término previsto, folga ou atraso até o prazo, horas/semana necessárias e atraso da onda atual, além da fila de próximos passos (liberadas × esperando). As etapas que merecem atenção imediata aparecem no **Mapa de Dependências** (requisito 27) como gargalos e sequência mais longa.

### Gestão de Incerteza e Margem de Segurança

| #   | Requisito                                                                                  | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 15  | Consolidar margem de segurança no fim da sequência para absorver variações do dia a dia    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Calcular automaticamente a margem com base na variabilidade das estimativas das etapas     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | Exibir um painel de consumo da margem do projeto pessoal (quanto foi usado vs. disponível) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Linhagem de Objetivos e Entregas

| #   | Requisito                                                                                     | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 18  | Gerar automaticamente uma matriz de rastreabilidade ligando objetivo, hábito, etapa e entrega | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | Visualizar a linhagem do valor, mostrando como cada etapa contribui para a meta final         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Revisão 28/11/2026 (requisitos 18–19):** a matriz de rastreabilidade passou a ser medida contra o escopo da WBS e as ondas, já que as tarefas só existem para o horizonte. Cada item da jornada é coberto quando algum pacote da WBS o executa (próprio ou herdado dos itens filhos) e recebe um estado: fora do escopo, sem planejamento, planejado (onda futura), no horizonte sem tarefas, em andamento ou concluído. A IA vincula itens a pacotes e cria os pacotes que faltam; gerar a jornada de novo substitui os itens em vez de duplicar.

> **Revisão 29/11/2026 (requisitos 18–19), Equilíbrio da Jornada:** a página de rastreabilidade passou a responder se a jornada está equilibrada no tempo. Para cada item (objetivo, hábito, etapa, ação), ela mostra as horas planejadas em cada onda, a partir das fatias dos pacotes próprios e herdados, e as horas feitas. Os alertas apontam hábito que só começa muitas ondas depois da atual, buraco longo num item já iniciado, pacote da WBS que não serve a nenhum item e item sem pacote. A tabela de vínculos ficou recolhida em "Editar vínculos" (`journey-balance.util.ts`, `JourneyBalancePanel.vue`).

> **Revisão 30/11/2026 (requisitos 18–19), ações nos alertas:** cada alerta ganhou um botão que resolve. Hábito que começa tarde e buraco longo redistribuem as fatias ainda não detalhadas das ondas futuras, com prévia antes de aplicar e sem mudar datas (`POST /projects/:id/waves/spread`). Pacotes sem item podem ser vinculados à mão ou com sugestão da IA, que só grava quando o usuário salva. Itens sem pacote ganham pacotes novos na WBS.

### Planejamento em Ondas e Gestão de Riscos

| #   | Requisito                                                                                                 | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 20  | Planejar as próximas semanas em detalhe e deixar o horizonte distante em marcos, destacando a linha ativa | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 21  | Escanear a descrição da meta e sugerir riscos práticos de execução, adesão e abandono                     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 22  | Transformar riscos em ações concretas de mitigação, com decisão explícita do usuário                      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Critério visual do requisito 20:** a linha de foco apresenta até três ondas; ondas concluídas ou fora dela são compactadas em grupos de até cinco, sem datas ou rótulos de status. A cor do marcador diferencia ondas com tarefas planejadas das vazias, e os conectores das linhas compactas formam ondas.
> O detalhamento da implementação ficou no plano de refatoração do frontend (`FRONTEND_REFACTORING_PLAN.md`, removido após a conclusão da Fase 4).

> **Revisão 29/11/2026 (requisitos 21–22):** corrigido o bug em que a página mandava para a IA o texto fixo "Analisar riscos do projeto utilizando LLM" no lugar do projeto, gerando riscos de software ("vazamento de dados da empresa"). O backend agora monta o contexto real (SMART, prazo, horas/semana, esforço, ondas, pacotes e ritmo), e o prompt é de projeto pessoal: adesão, capacidade, platô e desequilíbrio. Cada risco traz sinal de alerta e uma ação pequena; reavaliar substitui só os riscos sugeridos ainda não tratados. O requisito 22 ganhou o botão "Virar tarefa": a ação vira micro-tarefa da onda atual, por decisão explícita do usuário (`POST /projects/:id/risks/:riskId/task`).

> **Revisão 30/11/2026 (requisitos 21–22), respostas aos riscos:** "Virar tarefa" deixou de ser a única saída. Cada risco recebe uma resposta: vigiar um sinal e agir só quando ele aparecer, virar hábito, ajustar o plano (espalhar um pacote ou rever horas por semana e prazo), fazer uma vez ou aceitar com data de revisão. Os sinais de horas por semana, semanas sem estudo e atraso da onda são conferidos pelo app; os demais viram uma pergunta periódica. O quadro agrupa o que pede atenção, o que falta decidir, o que está em vigia e o arquivo (`GET /projects/:id/risks/board`, `POST .../respond`, `POST .../check`).

### Acompanhamento de Progresso e Valor

| #   | Requisito                                                                              | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 23  | Calcular índices de aderência e velocidade quando o usuário registrar progresso        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 24  | Prever atraso ou sobrecarga se o ritmo atual continuar, em linguagem simples           | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 25  | Mostrar um dashboard de progresso com planejado vs. realizado e tendência de conclusão | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Revisão 29/11/2026 (requisitos 23–25):** o painel EVM da página de Riscos mostrava horas restantes só das tarefas detalhadas (≈67 h), em contradição com Ritmo & Prazo (≈1.100 h). A Curva S planejado × realizado passou a ser calculada na mesma base da previsão do ritmo (todos os pacotes da WBS e os registros de progresso). Ela fica num bloco recolhível de Ritmo & Prazo, com frase em linguagem simples. O painel EVM e as métricas sem significado para uma pessoa só saíram da interface.

> **Revisão 30/11/2026 (requisitos 23–25), progresso e sessões:** o progresso gravado no projeto dividia as horas trabalhadas pelas tarefas existentes, que no Rolling Wave só cobrem duas ondas, e por isso saía inflado. Com WBS, ele passou a ser o trabalho feito sobre o total dos pacotes, a mesma base de Ritmo & Prazo. Estudo feito fora das tarefas pode ser registrado em "Registrar sessão" (`/projects/:id/sessions`): conta no ritmo e na Curva S e, quando ligado a um pacote, também no trabalho feito, no Equilíbrio da Jornada e no replanejamento das ondas.

> **Revisão 30/11/2026 (requisitos 23–25), limpeza:** as rotas `/projects/:id/evm/*` saíram do backend, junto com a previsão, a curva e as preferências de painel que só elas usavam. A rota `next-best-action`, que nenhuma tela chamava, também saiu, e com ela o restante da leitura de EVM. O registro automático de horas (tarefas e pomodoros) continua.

### Visualizações Avançadas

| #   | Requisito                                                                                      | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 26  | Gráfico de Gantt interativo - mostrar timeline, duração das tarefas e dependências             | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 27  | Diagrama de Rede (PERT/CPM) - visualizar lógica de conexão entre tarefas                       | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 28  | X-Matrix (Hoshin Kanri) - conectar objetivos de longo prazo com metas anuais e tarefas táticas | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Revisão 29/11/2026 (requisito 27):** o diagrama PERT/CPM com Cytoscape foi substituído pelo **Mapa de Dependências** da onda (`GET /projects/:id/dependency-map`). As tarefas ficam em colunas da esquerda para a direita (o que dá para fazer já na primeira), com estado liberada/esperando/concluída, gargalos (tarefas que mais liberam horas depois delas) e a sequência mais longa em destaque; ao clicar numa tarefa, o mapa mostra de quem ela depende e o que ela libera. A dependência `cytoscape` e os 22 composables do PERT foram removidos.

> **Revisão 29/11/2026 (requisitos 26 e 28):** o Gantt aparecia vazio por um bug: a página procurava o id do projeto na rota, que não existe em `/projects`. Além disso, era um Gantt de equipe, por tarefa, e as micro-tarefas não têm datas e só existem para 2 ondas. Ele virou o **Cronograma de Ondas**: as ondas no tempo, os marcos (hoje, prazo, data pedida, término previsto nos ritmos planejado e real), a janela "perto de agora" e a onda atual em fatias (`GET /projects/:id/schedule`). A X-Matrix (linhas feitas de pedaços de frases do SMART e correlações quase todas "nenhuma") virou **Metas por Ano**, o desdobramento útil do Hoshin Kanri para uma pessoa só: a meta mensurável escrita para cada ano, as horas planejadas × feitas, as frentes e os marcos do ano (`GET /projects/:id/yearly-plan`).

> **Revisão 30/11/2026 (requisito 28), sugestão de metas:** em Metas por Ano, "Sugerir metas com IA" propõe uma meta conferível para cada ano ainda sem meta, a partir do objetivo e das horas e frentes planejadas (`POST /projects/:id/yearly-goals/suggest`). Nada é gravado sozinho: cada sugestão pode ser usada, ajustada ou descartada.

### Antes da próxima fase

| #   | Requisito                                                                                     | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 30  | Corrigir botão de catchball e melhorar geração de pacotes WBS pois está sempre entre 500-600h | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

---

## ⚙️ Fase 2 - Micro-Tarefas: Gerenciamento de Tarefas de Curta Duração (≤3h)

> **Objetivo:** Integrar LLM para garantir excelência operacional, rastreabilidade e eficiência em tarefas de curta duração e hábitos recorrentes, evitando erros humanos e "gold plating", aplicando técnicas de qualidade, PERT adaptado, RTM simplificada, recorrência estruturada e feedback contínuo.

### Gold Standard Checklists

| #   | Requisito                                                                                              | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 1   | Geração automática de checklist padrão ouro via LLM ao criar micro-tarefa                              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Checklist deve conter passos críticos, critérios de sucesso e validações baseados em histórico/padrões | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Visualizar e editar checklist antes de iniciar tarefa                                                  | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Marcar itens do checklist como concluído durante execução da tarefa                                    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Validação obrigatória de checklist antes de marcar tarefa como concluída                               | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Estimativa PERT em Micro-Escala

| #   | Requisito                                                                                       | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 6   | Captura de três estimativas em minutos: Otimista, Provável e Pessimista para micro-tarefas      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | Cálculo automático de TE (Tempo Esperado) em minutos usando fórmula PERT: TE = (O + 4M + P) / 6 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Exibir deadline realista baseado em TE calculado                                                | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Sugestão automática pelo LLM de estimativas realistas para tipos comuns de tarefas              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Rastreabilidade e Linhagem Visual (RTM Simplificada)

| #   | Requisito                                                                                            | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 10  | Vincular visualmente cada micro-tarefa ao seu "Requisito Pai" ou "Objetivo Estratégico"              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Visualização de linhagem: ao clicar na tarefa, mostrar a cadeia de rastreabilidade até o objetivo    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Rastreabilidade bidirecional: alertar sobre impactos "rio abaixo" ao deletar ou adiar tarefa         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 13  | Indicador visual de valor agregado: mostrar quanto cada micro-tarefa contribui para o objetivo maior | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Kanban Pessoal com Catchball Visual

| #   | Requisito                                                                                        | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 14  | Interface Kanban para fluxo diário de micro-tarefas (ToDo, Fazendo, Revisão, Concluído)          | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | Arrastar e soltar tarefas entre colunas do Kanban                                                | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Ao mover tarefa para "Concluído", LLM actua como "receptor da bola" com feedback automático      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | Feedback automático: LLM valida checklist, pergunta sobre impedimentos e sugere melhorias (PDCA) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Alertas de Micro-Desvios (EVM Preditivo)

| #   | Requisito                                                                        | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 18  | Detectar anomalias: alerta quando tempo gasto exceder TE (Tempo Esperado) em 25% | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Hábitos e Recorrência

| #   | Requisito                                                                                                                                                 | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 19  | Permitir criar micro-tarefas como hábitos recorrentes com regra estruturada de recorrência (frequência, intervalo, dias da semana, data final e exceções) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Gerar automaticamente a próxima ocorrência do hábito ao concluir, adiar ou pular uma instância, sem duplicação manual                                     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 21  | Permitir editar apenas uma ocorrência ou toda a série recorrente e encerrar a recorrência sem apagar histórico                                            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 22  | Exibir aderência do hábito, streak e lembretes configuráveis, com opção de pausar e retomar a série sem quebrá-la                                         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

---

## 🔧 Fase 3 - DevOps & Refactoring: Arquitetura, Documentação e Qualidade

> **Status:** 🟢 100% Concluído (Sprints 1-7 completos)  
> **Objetivo:** Preparar codebase para escalar com qualidade, documentando decisões arquiteturais e refatorando módulos críticos (TasksService: 2067 linhas, ProjectsService: 804 linhas)  
> **Duração Estimada:** 3-4 sprints (~150h) — Realizado: 7 Sprints (195/195h)  
> **📄 Documentação Detalhada DevOps:** Ver `DEVOPS_REFACTORING_PLAN.md`  
> **📄 Documentação Detalhada Frontend:** Ver `FRONTEND_REFACTORING_PLAN.md`

### 📚 Documentação de Arquitetura

| #   | Requisito                                                                   | Tipo         | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------- | ------------ | :-------: | :------: | :-----: | :-: |
| 1   | Criar ARCHITECTURE.md com overview do sistema e diagrama C4                 | Doc          |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Criar README.md para cada módulo principal (tasks, projects, settings)      | Doc          |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Escrever 5-7 Architecture Decision Records (ADRs) explicando decisões-chave | Doc          |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Documentar fluxo de dados para features críticas (task creation, PERT, WBS) | Doc          |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Criar diagrama de dependências entre módulos                                | Visualização |    ✅     |    ✅    |   ✅    | ✅  |
| 6   | Documentar decisões de segurança (auth, validation, error handling)         | Doc          |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | Criar guia para adicionar novo módulo/feature                               | Doc          |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Documentar tech stack rationale (NestJS, Mongoose, Redis, Gemini)           | Doc          |    ✅     |    ✅    |   ✅    | ✅  |

### 🔨 Refactoring - TasksService (2067 linhas → 5+ serviços)

| #   | Requisito                                                         | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 9   | Criar TasksRecurringService e mover lógica de recorrência         | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Criar TasksPertService e mover cálculos PERT                      | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Criar TasksValidatorService com validações centralizadas          | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Criar TasksAiService como wrapper limpo para Gemini               | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 13  | Refatorar TasksDeviationService (já existe, melhorar arquitetura) | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Reduzir TasksService para max 500 linhas (orquestração apenas)    | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | Atualizar e expandir testes (Target: 80%+ cobertura)              | Testing     |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Documentar novo design e como usar cada serviço                   | Doc         |    ✅     |    ✅    |   ✅    | ✅  |

### 🏗️ Refactoring - ProjectsService & Controllers (804 linhas → componentes menores)

| #   | Requisito                                                               | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 17  | Criar ProjectsWbsService e extrair lógica WBS                           | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 18  | Criar ProjectsPertService e extrair lógica PERT                         | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | Criar ProjectsXMatrixService e extrair lógica X-Matrix                  | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Implementar camada de Use Cases com Command Pattern                     | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 21  | Dividir ProjectsController em 3 controllers (CRUD, Planning, Analytics) | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 22  | Reduzir ProjectsService para max 400 linhas                             | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 23  | Criar pipes e filters reutilizáveis                                     | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 24  | Atualizar testes (Target: 75%+ cobertura)                               | Testing     |    ✅     |    ✅    |   ✅    | ✅  |

### 🤖 Automações CI/CD com GitHub + Copilot

| #   | Requisito                                                                     | Tipo         | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------- | ------------ | :-------: | :------: | :-----: | :-: |
| 25  | Criar GitHub Actions workflow para lint (ESLint + Prettier)                   | Automação    |    ✅     |    ✅    |   ✅    | ✅  |
| 26  | Criar GitHub Actions workflow para testes (Jest + Codecov)                    | Automação    |    ✅     |    ✅    |   ✅    | ✅  |
| 27  | Criar GitHub Actions workflow para build validation                           | Automação    |    ✅     |    ✅    |   ✅    | ✅  |
| 28  | Integrar SonarQube/Codacy para análise de qualidade (code smells, duplicação) | Automação    |    ✅     |    ✅    |   ✅    | ✅  |
| 29  | Integrar Codecov para tracking de cobertura de testes                         | Automação    |    ✅     |    ✅    |   ✅    | ✅  |
| 30  | Configurar pre-commit hooks com Husky (lint + format)                         | Configuração |    ✅     |    ✅    |   ✅    | ✅  |

### 📖 Padrões, Convenções e Documentação

| #   | Requisito                                                   | Tipo         | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------- | ------------ | :-------: | :------: | :-----: | :-: |
| 31  | Finalizar .editorconfig (indentação, line endings, charset) | Configuração |    ✅     |    ✅    |   ✅    | ✅  |
| 32  | Finalizar .prettierrc e .eslintrc.json com regras claras    | Configuração |    ✅     |    ✅    |   ✅    | ✅  |
| 33  | Documentar estrutura de pastas e propósito de cada uma      | Doc          |    ✅     |    ✅    |   ✅    | ✅  |

### 🧪 Testes e Cobertura

| #   | Requisito                                                                | Tipo    | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------ | ------- | :-------: | :------: | :-----: | :-: |
| 34  | Alcançar 80%+ cobertura em TasksService e dependências                   | Testing |    ✅     |    ✅    |   ✅    | ✅  |
| 35  | Alcançar 75%+ cobertura em ProjectsService e dependências                | Testing |    ✅     |    ✅    |   ✅    | ✅  |
| 36  | Criar testes de integração para fluxos críticos (WBS → Tasks, PERT calc) | Testing |    ✅     |    ✅    |   ✅    | ✅  |
| 37  | Criar fixtures/seeds para testes (mock data consistente)                 | Testing |    ✅     |    ✅    |   ✅    | ✅  |
| 38  | Documentar como escrever testes (ex., handleres Gemini mocking)          | Doc     |    ✅     |    ✅    |   ✅    | ✅  |

---

## 🛡️ Fase 4 - Refatoração & Interface RPG Diegética (Frontend)

> **Status:** 🟢 100% Concluída (114/114 itens; 6 descartados ficam fora da conta)
> **Objetivo:** Refatorar a interface do SecondBrain para uma experiência diegética imersiva de RPG Medieval Fantástico ("Guilda de Aventureiros"), com suporte a 3 camadas de UI (_Depth Stacking_), responsividade fluida (<960px), componentes físicos atomic e efeitos visuais/sonoros em 60 FPS.  
> **📄 Documentação Detalhada:** Ver `FRONTEND_REFACTORING_PLAN.md`

### 🏛️ 1. Infraestrutura & Atomic Design Diegético (`components/ui/diegetic/`)

| #   | Requisito                                                                                                                                                                                  | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | :-------: | :------: | :-----: | :-: |
| 1   | Configurar container de palco com aspect-ratio 16:9 travado e centralizado na tela (`pages/index.vue` `.safe-zone`)                                                                        | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Implementar sistema de ancoragem de UI (`HUD Layer`) com `pointer-events: none` (`.guild-hud-layer`)                                                                                       | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Criar composable de áudio `useGuildAudio()` (SFX, volume, mutar e variação de tom/pitch com Web Audio API), dividido em `audioEngine` e um módulo de sons por sala em `composables/audio/` | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Construir `UiParchmentCard.vue` utilizando HSL CSS puro e gradientes orgânicos em substituição a SVGs estáticos                                                                            | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Criar a pasta `components/ui/diegetic/` para isolamento dos componentes físicos (os barris `index.ts` foram removidos em 02/12/2026: o Nuxt importa os componentes sozinho)                | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 6   | Construir `UiWaxSeal.vue` com suporte a variações de cores (Vermelho, Azul, Verde, Âmbar) e sombras 3D                                                                                     | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | ~~Construir `UiIronDagger.vue` e `UiIronNail.vue` para fixar tarefas urgentes e atrasadas~~ (descartado: a adaga saiu em 22/11/2026 e os dois arquivos foram apagados em 02/12/2026)       | Frontend |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 8   | ~~Construir `UiWoodenFrame.vue` para os containers do Kanban e tabelas~~ (descartado: nenhuma tela usou; apagado em 02/12/2026)                                                            | Frontend |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 9   | ~~Construir `UiRunicTile.vue` para as placas das colunas e dos dias da semana~~ (descartado: nenhuma tela usou; apagado em 02/12/2026)                                                     | Frontend |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 10  | Construir `UiHourglass.vue` para visualização animada de Pomodoro e tarefas ativas em tempo real                                                                                           | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Construir `UiRibbonMedal.vue` para medalha de fita e cera em tarefas concluídas                                                                                                            | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Construir `UiGrimoireBook.vue` com suporte a cor de capa, lombada e insígnia baseadas nos metadados do projeto                                                                             | Frontend |    ✅     |    ✅    |   ✅    | ✅  |

### 🎨 2. Tokens CSS, HSL & Responsividade Dinâmica (<960px)

| #   | Requisito                                                                                                                   | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------- | -------- | :-------: | :------: | :-----: | :-: |
| 13  | Centralizar detecção de breakpoint no composable `useResponsive.ts` usando `@vueuse/core` (`useBreakpoints`)                | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Definir o breakpoint `960px` como divisor oficial entre visões Web (`*-web.webp`) e Mobile (`*-mobile.webp`)                | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | Criar `assets/css/tokens.css` com paleta HSL da guilda (madeiras carvalho, pergaminhos, selos, pedra e fontes)              | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Carregar as fontes do Google Fonts (`Cinzel`, `MedievalSharp`, `Inter`) no `nuxt.config.ts`                                 | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | Criar `assets/css/diegetic-containers.css` com estilos reutilizáveis para pergaminhos, molduras e livros sem SVGs estáticos | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 18  | Criar o componente `FieldJournalMobile.vue` para encapsular o Kanban em diário vertical com abas de topo no mobile          | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | Criar o componente `GrimoireGridMobile.vue` para organizar a estante de projetos em grade vertical scrollável 3x5           | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Criar o componente `CalendarDrawerMobile.vue` para exibir tarefas do dia em bottom-sheet deslizável com gestos touch        | Frontend |    ✅     |    ✅    |   ✅    | ✅  |

### 🏰 3. Tela: Saguão Central da Guilda (`/`)

| #   | Requisito                                                                                                             | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------- | -------- | :-------: | :------: | :-----: | :-: |
| 21  | Carregar imagem base limpa otimizada (`entrada-bg-clean.webp`)                                                        | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 22  | Posicionar a imagem do overlay da cadeira (`/vfx/chair.webp`) em `z-index: 5` sobre o vão da biblioteca               | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 23  | Spritesheet das labaredas das tochas em loop (`GuildVfxLayer.vue`)                                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 24  | Dessincronização de brilhos com `radial-gradient` + `mix-blend-mode: color-dodge` com `animation-delay` em cada tocha | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 25  | Lareira ao fundo: animação de pulso do fogo + emissão de fagulhas em loop (`GuildParticlesCanvas.vue`)                | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 26  | Banners nas colunas com balanço suave de vento (`@keyframes bannerSway`)                                              | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 27  | Velas & candelabros secundários com Spritesheet de chama variante                                                     | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 28  | Partículas interativas de poeira dourada com repulsão sutil ao movimento do cursor                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 29  | Mapear vão do Arco da Esquerda com SVG Path/Hitbox (`GuildArchPortal.vue`)                                            | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 30  | Iluminação interna suave no `:hover` do Arco da Esquerda (`mix-blend-mode: color-dodge`)                              | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 31  | Tag flutuante (`⚔️ Mural de Missões`) com animação de subida suave                                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 32  | Camera Zoom (`scale(2.8)`, `11% 50%`) + SFX de passos na pedra ao clicar no Arco de Missões                           | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 33  | Spritesheet de névoa rúnica/portal mágico ativando no hover do Arco de Missões                                        | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 34  | Sprite Sheet de 9 frames da porta da biblioteca abrindo (`GuildLibraryPortal.vue`)                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 35  | Transição de sprite no `:hover` passando por trás de `chair.webp`                                                     | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 36  | Áudio de ranger de porta no hover e fecho ao sair (`playDoorOpenSound` / `playDoorCloseSound`)                        | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 37  | Camera Zoom (`scale(2.8)`, `88% 50%`) + transição de rota ao clicar na Porta da Direita                               | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 38  | Efeito de vazamento de luz dourada entre as frestas da porta da biblioteca ao entreabrir                              | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 39  | Mapear hitbox da Escadaria Central no topo do mezanino com zoom e navegação (`GuildDiegeticHotspots.vue`)             | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 40  | Animação de flâmula pendurada balançando ao focar a escadaria                                                         | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 41  | NPCs estáticos em `GuildNpcSpeechBubble.vue` com balão de fala e frases dinâmicas                                     | Frontend |    ✅     |    ✅    |   ✅    | ✅  |

### ⚔️ 4. Mural de Contratos / Kanban (`/tasks`)

| #   | Requisito                                                                                                             | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------- | -------- | :-------: | :------: | :-----: | :-: |
| 42  | Refatorar `pages/tasks/index.vue` e `KanbanBoard.vue` para moldura pintada e cena responsiva (`Mural-expandido.webp`) | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 43  | Divisão em 3 colunas rúnicas (`todo`, `doing`, `done`) sobre os painéis da cena                                       | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 44  | Coluna "A Fazer" com pergaminhos (selo de cera removido a pedido em 22/11/2026)                                       | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 45  | Coluna "Em Andamento" com ampulheta de progresso de Pomodoro (selo removido em 22/11/2026)                            | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 46  | Coluna "Concluídas" com medalhas e carimbo "CUMPRIDO" (selo verde removido em 22/11/2026)                             | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 47  | Sinalização de tarefas atrasadas pelo texto "LATE!" (adaga `UiIronDagger.vue` removida em 22/11/2026)                 | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 50  | Drag and Drop 3D Tilt com inclinação sutil e SFX de textura de papel/rascunho                                         | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 51  | Abas superiores rústicas no `FieldJournalMobile.vue` para navegação mobile                                            | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 96  | Zoom da folha com véu escuro e palco ampliado até o cartão aberto (23/11/2026)                                        | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 97  | Chamas animadas (sprite do saguão) sobre as tochas e velas do mural (23/11/2026)                                      | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 98  | Folha ampliada proporcional à altura da tela, com abertura sem salto (23/11/2026)                                     | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 99  | Abas de edição com fonte 1.2x e formulário ocupando a folha (23/11/2026)                                              | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 100 | Botão "Novo Contrato" em tábua de madeira com aro de latão, no estilo do quadro (23/11/2026)                          | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 52  | SFX dedicados: pena de ganso (edição), martelo de cera (conclusão) e papel rasgando (exclusão)                        | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 53  | Botão de retorno ao saguão integrado à UI ancorada                                                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |

### 📜 5. Sala de Arquivos & Grimórios (`/projects`)

| #   | Requisito                                                                                                                                       | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 54  | Eliminar SVGs estáticos pesados legados `BookShelf.vue` e `WoodenTable.vue`                                                                     | Refactoring |    ✅     |    ✅    |   ✅    | ✅  |
| 55  | Estante de carvalho responsiva da biblioteca (`projects-web.webp`); o container `GrimoireShelf.vue` foi removido em 02/12/2026 por falta de uso | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 56  | Renderizar cada projeto como um livro de couro `UiGrimoireBook.vue` refletindo a cor do projeto                                                 | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 58  | Animação de livro abrindo com páginas folheando ao selecionar projeto (CSS 3D)                                                                  | Frontend    |    ✅     |    ✅    |    —    | ✅  |
| 59  | VFX de aura rúnica pulsante no hover da lombada e poeira flutuante nas estantes                                                                 | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 60  | Modal `BookModal.vue` refatorado para exibição de Tomo Aberto em Página Dupla (SMART/WBS na esquerda, Gantt/PERT na direita)                    | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 62  | Estante vertical 3x5 scrollável para mobile (`GrimoireGridMobile.vue`)                                                                          | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 63  | Suporte à abertura direta de projetos via query params (`/projects?projectId=...`)                                                              | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 101 | Livros 3D encostados de lado na estante (giro, inclinação, lombada com título dourado, sombra de contato), sem invadir o arco                   | Frontend    |    ✅     |    ✅    |    —    | ✅  |
| 102 | Tochas da biblioteca com chamas centralizadas e maiores; luz da janela oscilante e lanterna alaranjada suave                                    | Frontend    |    ✅     |    ✅    |    —    | ✅  |
| 103 | Timeline de ondas com conectores de onda quebrando e bandas por trimestre/ano quando há muitas ondas                                            | Frontend    |    ✅     |    ✅    |    —    | ✅  |
| 104 | "Forja de Missões" (detalhar onda em micro-tarefas) e diálogo da onda no tema de guilda, com motivo quando "Detalhar" trava                     | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 105 | Página da RTM em página dupla, fonte maior, botões expandidos e matriz por pacotes da WBS e ondas                                               | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 106 | Página "Ritmo & Prazo" no lugar do Caminho Crítico (previsão pelo ritmo e próximos passos)                                                      | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 107 | Página "Mapa de Dependências" no lugar do Diagrama PERT (colunas, gargalos e sequência mais longa)                                              | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 108 | Quadro de riscos em cartões (sinal, P×I em palavras, resposta escolhida e o que pede atenção) ocupando a folha dupla                            | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 109 | Curva S planejado × realizado em Ritmo & Prazo (painel EVM removido da página de Riscos)                                                        | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 110 | Página "Cronograma de Ondas" no lugar do Gantt (eixo do projeto, marcos, perto de agora, onda atual em fatias)                                  | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 111 | Página "Equilíbrio da Jornada" no lugar da RTM (alertas, faixa por item ao longo das ondas, horas; vínculos recolhidos)                         | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 112 | Página "Metas por Ano" no lugar da X-Matrix (meta editável por ano, horas, frentes e marcos)                                                    | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 113 | Capa do livro "como estou hoje" (ritmo, trabalho feito, próximos passos e o que pede atenção, com atalho para a página que resolve)             | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 114 | Registrar sessão de estudo fora das tarefas (duração, pacote, data, anotação e exclusão), na capa e em Ritmo & Prazo                            | Frontend    |    ✅     |    ✅    |   ✅    | ✅  |
| 115 | Objetivo SMART no tema de guilda, com critérios por inteiro e sem lista de riscos duplicada                                                     | Frontend    |    ✅     |    ✅    |    —    | ✅  |
| 116 | Avisos do próprio app no lugar das janelas `alert` do navegador nas telas de projetos                                                           | Frontend    |    ✅     |    ✅    |    —    | ✅  |

### 🗺️ 6. Sala do Astrolábio & Cartografia (`/calendar`)

| #   | Requisito                                                                                                                                                       | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | :-------: | :------: | :-----: | :-: |
| 64  | Criar a rota Nuxt `pages/calendar.vue` registrada na navegação panorâmica da guilda                                                                             | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 65  | Quadro de pergaminho do mês na Sala de Campanhas (`CalendarRoom.vue` e `CalendarBoard.vue`, arte `Calendar-expandido.webp`)                                     | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 66  | Cabeçalhos rúnicos para os 7 dias da semana no quadro do mês (sem o componente `UiRunicTile.vue`, removido por falta de uso)                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 67  | Grade de 42 dias do mês com tarefas, hábitos, prazos de projetos e ondas; semana por faixas                                                                     | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 68  | Astrolábio de latão em 3D (WebGL): gira devagar no hover e com inércia ao clicar; ampulheta que vira com areia simulada                                         | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 69  | Virar a folha do mês/semana como página e selos carimbando                                                                                                      | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 70  | Flâmulas com física de balanço e marcadores de data na Sala de Campanhas                                                                                        | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 71  | Linhas de rota rúnicas brilhantes ligando em ordem de data o começo e o fim das ondas e o prazo de cada projeto, na cor dele (`CalendarRoutes.vue`, 02/12/2026) | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 72  | Painel lateral em pergaminho para listar obrigações do dia selecionado                                                                                          | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 73  | Versão adaptativa mobile (`CalendarDrawerMobile.vue`) com bottom-sheet deslizável e gestos touch                                                                | Frontend |    ✅     |    ✅    |   ✅    | ✅  |

### 📋 7. Modais & Overlays Globais Diegéticos

| #   | Requisito                                                                                                                                              | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | :-------: | :------: | :-----: | :-: |
| 74  | Folha de pergaminho das tarefas diárias aberta pelo livro do balcão (`GuildReceptionDesk.vue`); antes abria o grimório aberto (trocado em 02/12/2026)  | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 75  | HUD Superior base com Nível, XP, Streak e Mute (`GuildTopBanner.vue`)                                                                                  | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 76  | Widget do livro do balcão para visualização rápida (`GuildDeskBookWidget.vue`)                                                                         | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 77  | ~~Spritesheet da capa do Grimório abrindo/fechando ao clicar no livro do balcão~~ (descartado: o balcão agora tem uma folha de papel, não um grimório) | Frontend |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 78  | ~~Partículas e brilho interno de luz mágica saindo de dentro das páginas do Grimório aberto~~ (descartado)                                             | Frontend |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 79  | Polimento de `.light-transition-overlay` com vinheta diegética e controle de framerate                                                                 | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 117 | Navegação global entre salas: de qualquer sala dá para ir direto a outra, sem passar pelo saguão (02/12/2026)                                          | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 118 | Fundo escuro entre as salas no lugar da imagem de pedra antiga que piscava na troca de página (02/12/2026)                                             | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 80  | Avisos e confirmações em pergaminho no lugar das janelas do navegador (`NoticeHost`, `ConfirmHost`); a carta selada no HUD não foi feita               | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 81  | Adaptação pixel-perfect do Grimório e HUD para telas mobile ultra-narrow                                                                               | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 82  | Refinar `GuildMobileJournal.vue` para alternar telas via bottom journal rústico                                                                        | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 83  | Persistir preferência de áudio Mute/Unmute no `localStorage` com indicação rúnica no banner                                                            | Frontend |    ✅     |    ✅    |   ✅    | ✅  |

### ⚙️ 8. Pinia Stores & Data Mapping RPG

| #   | Requisito                                                                                                                          | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | -------- | :-------: | :------: | :-----: | :-: |
| 84  | Store `stores/uiGuild.ts` (`activeRoom`, `mobileTaskTab`, `selectedCalendarDate`, `isGrimoireOpen`, `cameraPosition`)              | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 85  | Store `stores/task.ts` com getters de tarefas por status e data                                                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 86  | Store `stores/project.ts` com metadados visuais (`leatherColor`, `emblemIcon`, `runicCategory`)                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 87  | Mapear livro de registro com métricas acumuladas (XP, missões ativas, hábitos do dia)                                              | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 89  | Suporte a navegação por Deep Links diegéticos (`/projects?projectId=...` e `/tasks?taskId=...`, e `/Task?taskId=...` como apelido) | Frontend |    ✅     |    ✅    |   ✅    | ✅  |

### ⚡ 9. Otimização & Asset Pipeline

| #   | Requisito                                                                                                                                                                               | Tipo     | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | :-------: | :------: | :-----: | :-: |
| 90  | Converter imagens estáticas de fundo para o formato `.webp`                                                                                                                             | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 91  | Comprimir Sprite Sheets em PNG 8-bit sem perda de transparência                                                                                                                         | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 92  | Aplicar `will-change: transform, filter, background-position` em elementos animados                                                                                                     | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 93  | Pré-carregamento (_preload_) das imagens e sons das telas principais                                                                                                                    | Frontend |    ✅     |    ✅    |   ✅    | ✅  |
| 94  | ~~Atlas de Spritesheets (Sprite Packer) para agrupar múltiplos sprites~~ (descartado em 02/12/2026: o app tem só 4 arquivos de sprite)                                                  | Frontend |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 95  | Profiling de performance GPU/CPU no Chrome DevTools (feito em 02/12/2026: LCP 1,23 s; desempenho considerado bom)                                                                       | QA       |    ✅     |    ✅    |    —    | ✅  |
| 119 | Fontes da arte fora de `public/` (em `art-source/`), poda automática no build e porta e cadeira em WebP (02/12/2026)                                                                    | Frontend |    ✅     |    ✅    |    —    | ✅  |
| 120 | Peso do bundle: sem o plugin do lucide, Vuetify sob demanda e ícones SVG só dos 69 usados. JS 2.915 para 2.180 KB, CSS 1.090 para 685 KB, chunk de entrada 826 para 287 KB (02/12/2026) | Frontend |    ✅     |    ✅    |    —    | ✅  |

### 🧹 10. Organização, Testes e Código Morto do Frontend

| #   | Requisito                                                                                                                                                                                                                                                       | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 121 | Código de cada sala reunido em `features/<sala>/` (`calendar`, `hall`, `tasks`, `projects`) com `components/`, `composables/` e `data/`; o que várias salas usam fica em `components/` e `composables/`                                                         | Refactoring |    ✅     |    ✅    |    —    | ✅  |
| 122 | Composables agrupados por finalidade (`api`, `audio`, `scene`, `ui`, `utils`) e dados de sprites em `assets/data/`                                                                                                                                              | Refactoring |    ✅     |    ✅    |    —    | ✅  |
| 123 | CSS dos nove maiores componentes em arquivos `.css` ao lado e `useGuildAudio` (831 linhas) dividido em motor e um módulo por sala, com teste que roda os 17 sons                                                                                                | Refactoring |    ✅     |    ✅    |    —    | ✅  |
| 124 | Testes de componente de `KanbanBoard` (29), `ProjectPlannerDialog` (28), `WBSPage` (32) e `InteractiveConversionDialog` (49), validados por quebras propositais, e a lógica extraída para composables: nenhum arquivo do Frontend passa de 700 linhas (eram 13) | Testing     |    ✅     |    ✅    |    —    | ✅  |
| 125 | Limpeza de código morto: layout `default`, barris `index.ts`, componentes e composables sem uso, dependências sem uso (`dagre`, `tippy.js`, `sass`...), 5 specs que nunca rodavam e a página `/Task` duplicada (agora apelido de `/tasks`)                      | Refactoring |    ✅     |    ✅    |    —    | ✅  |

---

## 🎯 Fase 5 - Produtividade Avançada

> **Objetivo:** Reduzir fricção e aumentar consistência no dia a dia, transformando backlog → plano executável. A fase foca em **planejamento visual**, **captura rápida**, **busca/organização**, **priorização assistida** e **foco**, mantendo a criação e execução de tarefas rápidas e previsíveis.

### Planejamento Visual (Calendário/Agenda)

| #   | Requisito                                                                                 | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 1   | Visualizar tarefas com prazo em formato de calendário (mês/semana; dia no rolo da agenda) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Reagendar prazo diretamente no calendário (arrastar ou data no cartão da missão)          | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Visualizar “Hoje” e “Próximos 7 dias” como lista/agenda para execução rápida              | Funcional |    ✅     |    ✅    |    —    | ✅  |

### Captura Rápida e Templates (Velocidade)

| #   | Requisito                                                                                                                                                                        | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 4   | ~~Criar tarefa em 1 linha (Quick Add)~~ Substituído pela Caixa de Descarga (Fase 12, item 26), para capturar, e pelo "Novo Contrato", para a tarefa completa; não conta no total | Não Funcional |     —     |    —     |    —    |  —  |
| 5   | ~~Interpretar o texto do Quick Add com regras locais e IA~~ Saiu junto com o item 4; não conta no total                                                                          | Funcional     |     —     |    —     |    —    |  —  |
| 6   | Modelos de tarefa e de hábito (campos, checklist e regra de repetição) no formulário da tarefa: usar, salvar, renomear e apagar; os modelos de projeto ainda não                 | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |

### Busca, Filtros e Organização

| #   | Requisito                                                                                                                                                                                                                     | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 7   | Busca em tarefas e projetos (nome e descrição), no cliente: tecla / ou Ctrl+K de qualquer sala e botão no mural                                                                                                               | Funcional |    ✅     |    ✅    |    —    | ✅  |
| 8   | Filtros e ordenação no mural por prazo, prioridade, status, dificuldade e projeto; o calendário tem filtros próprios (projeto, status, prioridade e dificuldade), independentes dos do mural, ainda sem o controle no celular | Funcional |    ✅     |    ✅    |    —    | ✅  |
| 9   | Visões salvas (Hoje, Esta semana, Backlog e as do usuário, até 20) no painel de filtros                                                                                                                                       | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Priorização e Planejamento Assistidos (Inteligência)

| #   | Requisito                                                                                                                                                                                                                                  | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 10  | "Top tarefas do dia" por regras no servidor (prazo, atraso, prioridade, andamento, esforço, dependências, onda atual e prazo do projeto) com a razão de cada uma, na aba Plano da agenda do calendário e no diálogo Plano do dia (tecla H) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Tarefas em risco (atrasadas ou que vencem hoje/amanhã sem começar) com dia sugerido para replanejar, que acha o primeiro dia com capacidade; geram um alerta por dia em /alerts                                                            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Limite de tarefas em andamento (WIP) com aviso suave ao exceder ("mover mesmo assim"), contador "2/3" na coluna e controle nas configurações; hábitos não contam                                                                           | Funcional |    ✅     |    ✅    |    —    | ✅  |

### Foco e Execução

| #   | Requisito                                                                                                                                                                                                                                                          | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 13  | Pomodoro embutido: escolher a tarefa, foco, pausa curta e longa, relógio pela hora (aba em segundo plano e recarregar não desviam), sessões registradas no servidor com fila de reenvio                                                                            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Modo foco: tela escura só com a missão e o relógio em anel, com o checklist marcável na lateral, sem a navegação entre salas; abre ao tocar no play do cartão ou ao iniciar o foco pelo painel ou pelo Plano do dia; Esc sai; contagem regressiva no título da aba | Funcional |    ✅     |    ✅    |    —    | ✅  |

### Notificações e Rotinas

| #   | Requisito                                                                                                                                                                                     | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 15  | Lembretes de prazo por dia (a partir de uma hora configurável, no dia ou na véspera), uma vez por tarefa, com notificação do navegador ou aviso do app; configurável                          | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Detectar inatividade (sem toque por N minutos, com missão em andamento e sem pomodoro) e sugerir voltar ao foco; configurável e desligado por padrão                                          | Funcional |    ✅     |    ✅    |    —    | ✅  |
| 17  | Revisão semanal em cinco passos (retrospectiva da semana, metas e ritmo dos projetos, replanejar atrasadas, datar as sem prazo, ver a próxima semana), com lembrete depois de 7 dias; tecla R | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> O antigo requisito 18 (compatibilidade com celular e desktop) saiu desta fase: ele existia para um "release" previsto aqui, que foi adiado. Os layouts de celular das telas novas ficaram no código, sem a verificação de release.

### Novos requisitos propostos (cognição e produtividade)

| #   | Requisito                                                                                                                                         | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 19  | Ao trocar a tarefa em foco no meio de uma sessão, pedir a razão (urgência real, bloqueio, energia caiu, interrupção externa) e gravá-la na sessão | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Botão "Começar em 2 minutos": sprint de 2:00 na tarefa, fora da conta de pomodoros, a partir de um primeiro passo editável que entra no checklist | Funcional |    ✅     |    ✅    |    —    | ✅  |
| 21  | "Hoje minimalista": a lista Hoje mostra no máximo 7 itens, com "mais N" recolhido; dá para desligar nas configurações                             | Funcional |    ✅     |    ✅    |    —    | ✅  |
| 22  | De 1 a 3 blocos de execução sugeridos para hoje, em pomodoros, pela capacidade diária configurável (sem horário); "Iniciar" começa o foco         | Funcional |    ✅     |    ✅    |    —    | ✅  |

---

## 🎮 Fase 6 - Gamificação Essencial (Manual-First)

> **Objetivo:** Introduzir um loop de gameplay **sem depender de monitoramento automático**: check-ins manuais, recompensas, streaks e mecânicas “gentis” para aumentar consistência sem frustração. A fase funciona 100% mesmo sem desktop/OS.

### Princípios (Opt-in e Controle)

| #   | Requisito                                                                                | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | Gamificação deve ser opt-in (usuário pode desativar/pausar mecânicas a qualquer momento) | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Check-in Manual e Estado do Personagem

| #   | Requisito                                                                               | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 2   | Modo check-in manual: usuário marca “produtivo/neutro/distração” sem captura automática | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Exibir um personagem que muda de estado conforme o check-in manual (sem IA obrigatória) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Regras de Penalidade (Sem Frustração)

| #   | Requisito                                                                                | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 4   | Perda de recursos (HP) só após “período de graça” e com opção de desativar penalidades   | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Garantir que recompensas/penalidades não frustrem o usuário (modo “Gentil” sem punições) | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Sistema de Recompensas

| #   | Requisito                                                        | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 6   | CRUD de Recompensas                                              | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | Loja para trocar moedas por recompensas                          | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Sistema de conquistas                                            | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Avatar que evolui com XP                                         | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Missões diárias/semanais e streaks (sem obrigatoriedade)         | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Sortear recompensas aleatórias especiais após conclusão surpresa | Funcional   |    ✅     |    ✅    |   ✅    | ✅  |

> O antigo requisito 12 (login de usuário para sincronizar entre dispositivos e backup) saiu desta fase junto com o release adiado. O que a Fase 6 cria já nasce por `userId`, então o login entra depois sem migrar dados.

### Gestão da Frustração (Mecânica Roguelike para Falhas)

| #   | Requisito                                                                                                                 | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 13  | Implementar “Permadeath de Ciclo”: se um sprint/projeto falhar criticamente, encerrar a instância e iniciar um novo ciclo | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Gerar Relatório de “Legado” ao Game Over (o que foi feito, decisões, causas de falha, aprendizados)                       | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | Preservar agência na falha: manter XP/recursos (“loot”) e bônus acumulados para o próximo ciclo (configurável/opt-in)     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> Item 13: encerrar o ciclo (na capa do projeto) arquiva o projeto e tira as tarefas abertas dele do mural; reabrir devolve tudo (P-05, resolvida em 05/12/2026). O relatório de legado fica guardado. Item 17: a biblioteca de loot abre nos baús da Taverna da Guilda (P-06, resolvida em 05/12/2026), no botão do cartão da Taverna no celular e em Configurações → Jogo.

### Loot Drops de Conhecimento (Intermediate Packets)

| #   | Requisito                                                                                                                                                                                                                    | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 16  | Ao concluir tarefa difícil (dificuldade 3+) ou de prevenção de risco, entregar um **butim** (item do herói ou XP), sorteado no servidor por raridade, com raridade mínima garantida pela dificuldade e uma tela de revelação | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | Coleção de butins: histórico dos prêmios, itens do herói que faltam e, em aba à parte, modelos de tarefa guardados (opcional) com busca, tags e reuso                                                                        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> Itens 16 e 17, redesenhados em 06/12/2026: o loot deixou de ser trabalho (preencher um formulário) e virou prêmio. O servidor sorteia o butim no lançamento da tarefa concluída (chave `loot.drop:<tarefa>`, determinístico e sem repetir): dificuldade 3 garante no mínimo Incomum, 4 Raro, 5 ou marco Épico. O prêmio é um item do herói (os 3 atuais, que também libera no inventário), moedas ou XP; item que já se tem vira moedas ou XP. **Desde 23/12/2026 o butim não dá mais moedas:** só item ou XP, porque as moedas compram as recompensas da Taverna e devem vir do trabalho; as já ganhas continuam. O cartão da tarefa mostra o butim esperado ("✦ Raro+"). A regra do marco existe no servidor, mas nenhuma tela liga uma tarefa a um marco; por isso os textos do app não a citam, e a raridade mínima precisa ser revista antes de criar essa ligação (até uma tarefa trivial renderia 80 XP). Guardar o caminho como modelo continua possível, por um link discreto na revelação. Limite conhecido: só há arte para 3 itens; itens novos dependem de arte nova.

### Novos requisitos propostos (reforço, hábitos e consistência)

| #   | Requisito                                                                                                                                          | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 18  | Permitir configurar “recompensa variável” por faixa (leve/média/alta) e mostrar transparência (“você ativou recompensas aleatórias”)               | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | Limitar mecânicas de streak com “streak congelável” (1–2 freezes/mês) para reduzir efeito all-or-nothing após quebra                               | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Ao detectar 3 dias seguidos de baixa conclusão, oferecer (opt-in) “modo vitórias pequenas” por 24–72h (missões muito fáceis com reforço aumentado) | Gamificação |    ✅     |    ✅    |   ✅    | ✅  |

### Novos requisitos propostos (Relatório analítico: Octalysis e anti-gaming)

| #   | Requisito                                                                                                                                                                                                         | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 21  | Mapear as mecânicas do app para os 8 Core Drives do Octalysis (White/Black Hat, Left/Right Brain), mantendo um “mapa de motivação” por feature para guiar decisões de design                                      | Gamificação   |    ✅     |    ✅    |   ✅    | ✅  |
| 22  | Ancorar o sistema prioritariamente em White Hat (significado, desenvolvimento, criatividade) e limitar o uso de Black Hat (escassez/evitação) com controles por usuário: intensidade, janelas e opção de desligar | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 23  | Anti-“gaming the system”: recompensas e progressão devem ser ponderadas por impacto (dificuldade/custo estimado, tempo em foco, conclusão de itens-chave) e não por volume de micro-tarefas                       | Gamificação   |    ✅     |    ✅    |   ✅    | ✅  |
| 24  | Detectar padrão de exploração (ex.: excesso de tarefas triviais em sequência) e aplicar contramedidas: retornos decrescentes, aviso “isso está virando ruído” e sugestão de 1 Quest profunda (opt-in)             | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 25  | Multiplicador de recompensa por “Trabalho Profundo/Flow”: concluir uma Quest profunda (ou bloco de foco) deve render mais do que múltiplas micro-tarefas; regra e pesos configuráveis e transparentes             | Gamificação   |    ✅     |    ✅    |   ✅    | ✅  |

> Itens 6 e 7: a ligação entre a recompensa resgatada e o que o Guardião libera está na extensão desta fase, [Recompensas que Abrem as Fontes](#-fase-6-extensão---recompensas-que-abrem-as-fontes).

> Item 7: a loja fica na Taverna da Guilda (`/shop`), a sala nova atrás da porta do fundo do saguão, com atalho na Ficha do Aventureiro (P-01 resolvida em 05/12/2026). Item 21: a tela "Como o jogo funciona" (Configurações → Jogo) mostra o mapa dos 8 impulsos do Octalysis, filtrável por impulso, a barra de equilíbrio White Hat e Black Hat e as regras. Item 22: mapa de motivação, sorte desligada por padrão com faixas explicadas (intensidade), período de graça para as perdas (janela) e interruptores para desligar cada mecânica Black Hat.

> **Revisão de 23/12/2026.** Itens 4 e 13: não cobra vida a tarefa guardada, arquivada ou pausada, nem a de projeto encerrado. Itens 4, 10, 19 e 20: "dia com ação" é ter concluído uma tarefa ou manutenção, feito foco ou confirmado trabalho sem cronômetro; a manutenção continua sem render XP nem moedas. Item 21: o mapa (versão 2) inclui as mecânicas das Fases 9, 10, 13 e 14 e a trava das fontes. O butim passou a constar como Black Hat e tem interruptor próprio em Configurações → Jogo (item 22): desligado, a tarefa rende só o XP e as moedas de sempre, e o que já caiu fica guardado. Item 20: o app mostra **uma oferta de ajuda por vez**, nesta ordem: aviso de vital crítico, Survival do dia, o modo já ligado (vitórias pequenas ou semana leve), a oferta da semana leve com o painel de carga aberto e a oferta das vitórias pequenas. Enquanto há uma, a dívida de manutenção na ficha e o aviso de recomeço esperam. Emergência, "abrir mão da trava", dispensar a penalidade e encerrar um modo ficam sempre visíveis. Item 2: a pergunta "Como está o seu dia?" fica só na ficha (sai da pausa, do painel do Pomodoro e do medalhão), e o check-in da manhã passa a contar nas missões e na conquista de check-in.

---

## 🍺 Fase 6 (extensão) - Recompensas que Abrem as Fontes

> **Objetivo:** Fazer das recompensas aquilo que o usuário gosta de fazer (ler mangá online, ver um canal do YouTube) e tirar delas o poder de roubar o foco do dia. As fontes escolhidas ficam trancadas no computador durante o dia, e resgatar a recompensa na Taverna abre a fonte por um tempo contado.
>
> **Decisões (23/12/2026):** a trava vale do início da rotina até o encerramento do dia; há um passe curto grátis por dia, para o dia ruim não virar castigo; a primeira etapa trata sites e apps inteiros, e o YouTube por canal fica para a segunda.
>
> **O que muda em relação a hoje:** o resgate só desconta as moedas, sem liberar nada, e a tela do Guardião sempre oferece "deixar passar". A trava é o primeiro bloqueio sem esse botão, e nasce aqui a parte do item 13 da Fase 13 que ela usa: site coberto sem bypass e app minimizado ou com pedido normal de fechamento.
>
> **Fora do escopo:** celular (item 18 da Fase 17), navegadores sem a extensão e janelas anônimas em que ela não foi permitida. Quem quiser burlar consegue: a trava cria uma pausa para pensar, não uma prisão.

### Etapa 1: sites e apps inteiros

#### Recompensa ligada a uma fonte

| #   | Requisito                                                                                                                                                                                                                                       | Tipo        | Estado                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------- |
| RF1 | Ao criar ou editar uma recompensa, escolher entre "fora da tela" (café especial, passeio), que continua como hoje, e "abre uma fonte", com um ou mais sites ou apps e a duração em minutos                                                      | Funcional   | 🟡 no código, falta QA |
| RF2 | Só fica trancada a fonte que pertence a uma recompensa ativa: tudo o que se tranca tem um jeito de abrir. As outras fontes do Guardião seguem como hoje, com "deixar passar"                                                                    | Funcional   | 🟡 no código, falta QA |
| RF3 | O cadastro recusa o que está na lista fixa da Fase 13 (sistema, chamadas, trabalho essencial) e avisa, ao incluir `youtube.com`, que o site inteiro fecha, exceto os canais de estudo cadastrados na Etapa 2                                    | Funcional   | 🟡 no código, falta QA |
| RF4 | O formulário pergunta se o hábito é para manter ou diminuir e sugere o preço pela duração (1 moeda por minuto para manter, 1,25 para diminuir), e o usuário pode mudar. A Taverna mostra cada preço também em trabalho (tarefas médias e focos) | Gamificação | 🟡 no código, falta QA |

#### Trava das fontes

| #    | Requisito                                                                                                                                                                                                                                                                    | Tipo          | Estado                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------- |
| RF5  | A trava vem **desligada**. Ligar mostra um resumo do que muda (fontes, horário, como sair) e pede confirmação. Vale por até 30 dias e depois pergunta se renova; sem resposta, desliga                                                                                       | Funcional     | 🟡 no código, falta QA |
| RF6  | Começa na hora de acordar da rotina (Fase 9) e termina no ritual de encerramento do dia. O ritual só abre as fontes depois do último bloco de trabalho ou aula, para encerrar cedo não virar atalho. Sem ritual, abre na hora de encerramento das Configurações (padrão 22h) | Funcional     | 🟡 no código, falta QA |
| RF7  | Com a fonte trancada, a tela do Guardião não tem "deixar passar" nem "5 minutos e volto". Mostra a tarefa do momento e três saídas: voltar para a tarefa, usar um passe já resgatado (ou ir à Taverna) e emergência                                                          | Funcional     | 🟡 no código, falta QA |
| RF8  | Emergência em um clique: pede só o motivo e abre todas as fontes até o fim do dia, com ou sem rede. Fica registrada, sem custo em moedas, XP ou vitais                                                                                                                       | Não Funcional | 🟡 no código, falta QA |
| RF9  | Endurecer vale na hora; afrouxar (tirar uma fonte, encurtar o horário, desligar a trava, baixar o preço ou aumentar o limite) vale a partir do dia seguinte                                                                                                                  | Funcional     | 🟡 no código, falta QA |
| RF10 | A trava nunca se liga sozinha nem por sugestão da IA. Com Energia ou Sanidade críticas, o app oferece abrir mão dela naquele dia                                                                                                                                             | Não Funcional | 🟡 no código, falta QA |

#### Passe: do resgate ao fim do tempo

| #    | Requisito                                                                                                                                                                           | Tipo      | Estado                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------- |
| RF11 | Resgatar guarda um passe (ex.: "Mangá, 30 min"). O tempo só corre depois de "Começar", na Taverna ou na tela do Guardião, e o passe não começado não vence                          | Funcional | 🟡 no código, falta QA |
| RF12 | O passe abre só as fontes da recompensa. O tempo que falta aparece na extensão e no app, com aviso 5 minutos antes do fim                                                           | Funcional | 🟡 no código, falta QA |
| RF13 | No fim, a fonte volta a se trancar. O site é coberto sem fechar a aba, para não perder a página; o app é minimizado ou recebe o pedido normal de fechamento, nunca morto à força    | Funcional | 🟡 no código, falta QA |
| RF14 | Sessão de foco e contrato de foco ganham do passe: a fonte fica coberta e o tempo que falta fica guardado para continuar no mesmo dia. A pausa do cronômetro não interrompe o passe | Funcional | 🟡 no código, falta QA |
| RF15 | Limite diário somando todos os passes pagos (padrão 60 min, ajustável), além do limite semanal que cada recompensa já tem. Ao resgatar, a Taverna mostra quanto ainda cabe hoje     | Funcional | 🟡 no código, falta QA |
| RF16 | Um passe grátis de 10 min por dia, para uma fonte à escolha. Não acumula, não conta no limite pago e não pede justificativa                                                         | Funcional | 🟡 no código, falta QA |

#### Garantias

| #    | Requisito                                                                                                                                                                                                                 | Tipo          | Estado                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------- |
| RF17 | Fontes, trava e passes vivem no Backend, e o cliente do computador só sincroniza. Sem rede, ele segue com a última informação, inclusive o passe em andamento. Moedas são debitadas uma vez só, mesmo com clique repetido | Não Funcional | 🟡 no código, falta QA |
| RF18 | Se o Guardião ou a extensão não estiver ativo, a Taverna avisa que as fontes não estão sendo trancadas. O app continua funcionando igual sem eles                                                                         | Funcional     | 🟡 no código, falta QA |
| RF19 | Privacidade igual à da Fase 13: ao Backend vão categoria, duração e horário, nunca a página aberta                                                                                                                        | Não Funcional | 🟡 no código, falta QA |
| RF20 | Com a gamificação desligada ou pausada, a trava também para: sem moedas não haveria como abrir as fontes                                                                                                                  | Funcional     | 🟡 no código, falta QA |
| RF21 | O relatório semanal do Guardião ganha três números, sem julgamento: minutos com passe, passes grátis usados e emergências. Nenhuma tela nova: tudo mora na Taverna, na aba do Guardião e na tela dele                     | Usabilidade   | 🟡 no código, falta QA |
| RF22 | ADR nova complementando a ADR-019: a trava como acordo diário com validade, o que o passe abre e a ordem emergência → foco e contrato → passe → trava                                                                     | Não Funcional | ✅                     |

### Etapa 2: YouTube por canal

> Esta etapa foi antecipada como recurso opt-in, sem esperar alguns dias de uso real da Etapa 1. A permissão do YouTube só é solicitada quando a pessoa ativa a proteção por canal.

| #    | Requisito                                                                                                                                                         | Tipo          | Estado                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------- |
| RF23 | A extensão reconhece o canal do vídeo aberto. Pede permissão só para `youtube.com`, e o nome do canal não sai do computador, a não ser os que o usuário cadastrou | Funcional     | 🟡 no código, falta QA |
| RF24 | Três grupos: canais de recompensa (trancados até o resgate), canais de estudo (sempre livres) e o resto, que segue a trava                                        | Funcional     | 🟡 no código, falta QA |
| RF25 | Página inicial, Shorts e vídeos recomendados ficam cobertos enquanto a trava vale. Busca, vídeo aberto por link e a página de um canal de estudo funcionam        | Funcional     | 🟡 no código, falta QA |
| RF26 | Se o canal não puder ser identificado (o YouTube mudou a página), o vídeo abre e o Guardião avisa que a regra por canal parou de funcionar                        | Não Funcional | 🟡 no código, falta QA |

### Como saber que ficou pronto

1. Com a trava ligada, abrir o site de mangá às 10h mostra a tela sem "deixar passar"; o mesmo site abre depois do encerramento.
2. Resgatar a recompensa desconta o preço uma vez, abre só aquela fonte e a cobre de novo no fim, com a aba no mesmo capítulo.
3. Começar um foco no meio do passe cobre a fonte, e o tempo que faltava continua disponível depois.
4. Sem moedas, o passe grátis abre uma vez; na segunda, a tela explica que volta amanhã.
5. A emergência abre tudo na hora, com a internet desligada.
6. Desligar a trava ou tirar uma fonte no meio do dia só vale no dia seguinte.

### Decidido na revisão (23/12/2026)

| Ponto                                                       | Decisão                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dias sem trabalho nem aula na rotina (fim de semana, folga) | A trava fica desligada nesses dias, com uma opção para incluí-los                                                                                                                                                                                                                        |
| Preço, limite diário e passe grátis (RF4, RF15, RF16)       | 1 moeda por minuto para manter o hábito ou 1,25 para diminuir, 60 min e 10 min. Uma tarefa média rende umas 8 moedas e um foco de 25 min, 3; 30 min para manter custam cerca de duas tarefas e cinco focos. Antes era 0,5 por minuto, que quase nunca limitava (simulação de 23/12/2026) |
| Validade da trava (RF5)                                     | 30 dias, com pergunta de renovação                                                                                                                                                                                                                                                       |

---

## 🛠️ Fase 7 - Feature Freeze II: Arquitetura de Eventos, Desacoplamento DDD e CQRS

> **Status:** concluída em 06/12/2026: Backend 14/14, Ondas 0 a F feitas e QA conferido (SSE com duas janelas e as telas divididas). Sem rodada com a IA de verdade, de propósito (não se gasta crédito do Gemini com teste). O teste de carga contra o Atlas não foi feito; o de memória passa  
> **Objetivo:** Interromper temporariamente a inclusão de novas funcionalidades para desacoplar a arquitetura monolítica acumulada. Implementar Arquitetura Orientada a Eventos (EDA), segmentação de Bounded Contexts nos schemas de dados e projeções de leitura otimizadas (CQRS) antes de iniciar os Agentes Autônomos das Fases 8+.  
> **Duração Estimada:** 3-4 sprints (~140h)  
> **Legenda:** — não se aplica (item só de Backend). Decisões na pasta `adr/`; mapa em [ARCHITECTURE.md](ARCHITECTURE.md)

### Arquitetura Orientada a Eventos (EDA)

| #   | Requisito                                                                                                                                                         | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 1   | Implementar barramento de eventos interno (`EventEmitter2` / Redis PubSub) para desacoplar ciclo de vida de tarefas (`TaskCreated`, `TaskCompleted`, `TaskMoved`) | Arquitetura |     —     |    —     |   ✅    | ✅  |
| 2   | Migrar recálculos secundários (Gamificação, XP, Streaks) para listeners assíncronos desacoplados do `TasksService`                                                | Refactoring |     —     |    —     |   ✅    | ✅  |
| 3   | Migrar alertas de desvio (EVM preditivo) e histórico de Hábitos para listeners de eventos de domínio                                                              | Refactoring |     —     |    —     |   ✅    | ✅  |

### Bounded Contexts & Desacoplamento de Schemas (DDD)

| #   | Requisito                                                                                                                              | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 4   | Segmentar `TaskDocument` em sub-contextos isolados por domínio (`TaskCore`, `TaskPlanningContext`, `TaskGamificationContext`)          | Arquitetura |     —     |    —     |   ✅    | ✅  |
| 5   | Segmentar `ProjectDocument` em sub-contextos isolados por domínio (`ProjectCore`, `ProjectPlanningContext`, `ProjectAnalyticsContext`) | Arquitetura |     —     |    —     |   ✅    | ✅  |
| 6   | Implementar repositórios de domínio e mapeadores estritos isolando a camada de persistência Mongoose da regra de negócio               | Refactoring |     —     |    —     |   ✅    | ✅  |

### CQRS & Projeções de Leitura Otimizadas

| #   | Requisito                                                                                                                                                   | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 7   | Criar projeções de leitura assíncronas denormalizadas para Dashboards (Gantt, PERT, X-Matrix, Gamificação) eliminando cálculos síncronos em requisições GET | Performance |     —     |    —     |   ✅    | ✅  |
| 8   | Implementar invalidação de cache seletivo via Redis e streaming de visões atualizadas via Server-Sent Events (SSE)                                          | Arquitetura |     —     |    ✅    |   ✅    | ✅  |

### Pipeline de Agentes de IA & Guardrails (Preparação para Fase 8)

| #   | Requisito                                                                                                         | Tipo           | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------- | -------------- | :-------: | :------: | :-----: | :-: |
| 9   | Centralizar e versionar prompts em um `PromptRegistry` unificado para todas as integrações com Gemini             | Infraestrutura |     —     |    —     |   ✅    | ✅  |
| 10  | Implementar pipeline de validação estrita (Zod Guardrails) garantindo formato e saneamento das saídas de IA       | Segurança      |     —     |    —     |   ✅    | ✅  |
| 11  | Criar `ContextWindowManager` para gerenciar truncamento de histórico e controle de janela de tokens com segurança | Infraestrutura |     —     |    —     |   ✅    | ✅  |

### Qualidade e Resiliência

| #   | Requisito                                                                                                          | Tipo    | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------ | ------- | :-------: | :------: | :-----: | :-: |
| 12  | Expandir cobertura de testes de integração e unitários para 85%+ no Backend                                        | Testing |     —     |    —     |   ✅    | ✅  |
| 13  | Executar testes de carga e concorrência para o barramento de eventos e projeções de leitura                        | Testing |     —     |    —     |   ✅    | ✅  |
| 14  | Atualizar documentação arquitetural (`ARCHITECTURE.md`) com diagramas C4 atualizados de Eventos e Bounded Contexts | Doc     |     —     |    —     |   ✅    | ✅  |

---

## 🤖 Fase 8 - Criação Estratégica de Projetos com Agente de IA

> **Objetivo:** Transformar o LLM num Cientista Autônomo e Mentor que não apenas divide tarefas, mas executa uma pesquisa estruturada e ativa de mercado (potencializada por Deep Research Pro), oferecendo trilhas de conhecimento e dados reais (benchmarking) antes do início da jornada no Second Brain.

> **Estado (08/12/2026):** a fase foi dividida em fatias, com o checklist no histórico do git.
>
> - **Feitos (3, 5, 6, 7 e 8):** "Calibrar horas" compara o plano com o que executores reais levam; painel "Riscos
>   reais"; a mitigação de um risco vira tarefa, que ao ser concluída rende o butim de prevenção; botão "Requisitos
>   legais"; painel de validação da WBS (recusar, renomear, ajustar horas e desfazer antes de salvar), agora na página da
>   WBS, separada do diálogo do SMART. Todos com teste manual aprovado em 07/12/2026.
> - **Feitos nesta entrega (1, 2 e 4):** a Pesquisa Autônoma é uma opção do agente, desligada ao abrir porque gasta
>   crédito; o Curriculum Builder pesquisa
>   fontes web em 15 buscas focadas, propõe pilares e marcos junto da WBS e apresenta até 50 fontes candidatas. O
>   usuário escolhe quais URLs registradas quer indexar; o texto extraído entra na busca BM25 do projeto somente após
>   a aprovação.
> - **Fora da fase:** o antigo item 5 (Micro-RAG com embeddings e tutor do projeto) foi removido em 09/12/2026. O tutor pertence à Fase 18, e a busca nos materiais continua lexical, por BM25.
> - **Agente (08/12/2026):** na página da WBS, um agente monta o plano (SMART, WBS, jornada, ondas, ritmo, riscos e
>   calibração) e só grava o que for aprovado. Há também a aba "Fontes", as perguntas dirigidas antes de começar, o
>   observador na revisão semanal e uma conversa sobre o projeto (sem embeddings). Não muda a contagem dos 8 itens.
> - **WBS em duas etapas:** primeiro o agente sintetiza temas e marcos a partir do SMART, dos materiais, das provas e da
>   pesquisa aprovada; o servidor calcula os pesos usando as frequências reais extraídas das provas. Em seguida, a WBS
>   ordena os pacotes e distribui as horas com base nesse mapa. O mapa e a árvore aparecem no rascunho antes da aprovação;
>   referências por pacote são preservadas somente quando correspondem a materiais ou fontes registrados.
>   Cada parte continua disponível para ser refeita pela página própria.
> - **Pesquisa autônoma:** até 15 buscas focadas por projeto/dia e por execução para o tipo `curriculum`, cache de
>   30 dias e até 50 páginas-fontes no Starter Pack, baixadas em grupos de até três. Usa o modelo configurado para
>   busca; a cota gratuita depende do modelo e do nível da conta. O projeto pode indexar até 50 fontes web; o limite
>   de uploads segue separado. Busca remota valida DNS/IP e cada
>   redirecionamento, restringe protocolos e portas e limita tempo, bytes e páginas PDF. O conteúdo web no prompt é
>   delimitado como dado e os links exibidos vêm exclusivamente das URLs registradas pela busca.
> - **Revisão (24/12/2026):** a Pesquisa Profunda passou a usar de fato o modelo de deep research, pela Interactions API
>   (a única que o atende), em segundo plano e com o identificador guardado para retomar sem pagar outra. Reserva US$ 3
>   do teto diário (`AI_DAILY_BUDGET_USD`) e fica travada, com o motivo, quando não cabe. As 15 buscas inteiras chegam ao
>   mapa de temas; o agente que falha pode tentar de novo ou descartar; a aprovação avisa quando troca a WBS que já
>   existe; e sem crédito a pesquisa para na primeira recusa. No item 4, as 3 a 5 fontes principais vêm primeiro. No item
>   7, os requisitos legais viram uma tarefa única com o checklist, e não checklists espalhados pelas tarefas do plano.
>   Conferida com uma pesquisa real no mesmo dia: 7 minutos no Google, cerca de US$ 2 pela conta do app, 83 páginas
>   citadas (ficam as 50 mais citadas, com o endereço real da página).
> - **Base:** materiais do usuário em PDF, TXT e MD (fatia 1), revisão do plano com resultados informados, até 3 por
>   projeto por dia (fatia 2), e pesquisa na web com fontes reais, 1 busca por projeto por dia por tipo e cache de 30
>   dias (fatias 3 a 5).

### Curadoria de Rotas Pessoais (Deep Research Pro)

| #   | Requisito                                                                                                                                                                                                                     | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 1   | Iniciar a Concepção de Projeto em modo "Pesquisa Autônoma"                                                                                                                                                                    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | **Curriculum Builder (Trilhas de Aprendizado):** Varredura autônoma na web (Reddit, cursos, fóruns) para propor os pilares e marcos cruciais sugeridos pelo consenso de especialistas no momento da geração da WBS            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | **Estimativas Guiadas a Dados (Fallacy Guard):** Pesquisar quanto tempo executores reais levam para concluir metas similares, calibrando as estimativas Otimista/Pessimista (PERT) contra o viés natural do usuário ou do LLM | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Starter Pack

| #   | Requisito                                                                                                                                                   | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 4   | **Starter Pack (Mapeamento de Autoridade):** Localizar automaticamente os 3 a 5 guias ou metodologias definitivas da comunidade para o projeto e indexá-los | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Pre-Mortem Autônomo e Checklists

| #   | Requisito                                                                                                                                                                                                                       | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 5   | **Pre-Mortem Orientado a Riscos Reais:** A IA realiza pesquisa direcionada em fóruns sobre "motivos mais comuns de falência/lesão/desistência" no domínio da meta do projeto                                                    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 6   | **Injeção Pró-ativa de Mitigação:** Transformar cada gatilho de falha relevante em tarefas corretivas dentro da árvore do projeto com _Loot Drops_ de prevenção                                                                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | **Gold Standard Checklists Normativos:** Busca profunda de requisitos legais atualizados (visto, exigências governamentais, processos ou custos logísticos) e transformação automática em checklists estritos nas tarefas folha | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | **Validação Total:** Dashboard iterativo para aceitar, recusar e ajustar em batch tudo que a Inteligência pesquisou antes de concretizar no cronograma                                                                          | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

---

## 🧭 Fase 9 - Rotina Invisível, Âncoras e Desligamento (Anti-Tábula Rasa)

> **Objetivo:** Corrigir a “Falácia da Tábula Rasa”: o dia **não** começa com 24h em branco. Ele já nasce com grande parte do orçamento comprometido (aulas, deslocamento, alimentação, sono, manutenção). Esta fase adiciona mecânicas para **planejar capacidade real**, inserir hábitos por **ancoragem (habit stacking)**, proteger blocos do **Maker’s Schedule (timeboxing)** e encerrar o dia com o ritual **Encerrar o dia (Save/Shutdown)**.

### Orçamento Real do Dia (Capacidade e Rotina Invisível)

| #   | Requisito                                                                                                                                          | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 1   | Permitir cadastrar a “Rotina Invisível” como compromissos recorrentes (ex.: aulas, deslocamento, refeições, sono) com repetição semanal e exceções | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Exibir no início do dia um “Orçamento de Capacidade” (horas e/ou energia) já **descontando** a Rotina Invisível, evitando tela vazia por padrão    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Ao planejar/ancorar tarefas, validar conflito com o orçamento restante e sinalizar “overcommit” (ex.: ultrapassou horas/energia disponíveis)       | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Classificar tarefas em pelo menos 2 macro-tipos: **Quest (progresso/nível)** e **Upkeep (manutenção)**, com UI explícita para valorizar manutenção | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Upkeep deve afetar “Durabilidade” (ver seção abaixo), mas não precisa conceder XP de nível (progressão pode ser separada)                          | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Habit Stacking: Tarefas Ancoradas (Disponibilidade por Evento)

| #   | Requisito                                                                                                                                                       | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 6   | Definir “Âncoras” como eventos fortes da rotina (ex.: Almoço, Chegar em casa, Pós-aula), derivadas da Rotina Invisível ou criadas manualmente                   | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | Permitir criar “Tarefas Ancoradas” que só ficam **disponíveis** imediatamente após a âncora (ex.: concluir evento “Almoço” → destrava Quest “Leitura”)          | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | UI deve mostrar estado **bloqueado** antes da âncora (ex.: cadeado + “Disponível após Almoço”) e estado “pronto” após concluir a âncora                         | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Ao concluir uma Tarefa Ancorada dentro de uma janela configurável pós-âncora, aplicar bônus de **Combo X2** (ex.: XP/loot/streak) para reforçar o comportamento | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Se o usuário perder a janela da âncora, a tarefa deve continuar disponível (não punir com bloqueio), porém sem bônus de Combo                                   | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Permitir “pilhas” de ancoragem (sequência curta após a mesma âncora, ex.: 2–3 tarefas), evitando listas longas para não virar tabuleta infinita                 | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Maker’s Schedule: Timeboxing (Blocos Longos e Ininterruptos)

| #   | Requisito                                                                                                                                                                                       | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 12  | Criar “Bloco Maker” como uma sessão de execução com **timebox** (ex.: 60/90/120 min) vinculada a **1 tarefa**                                                                                   | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 13  | Durante o Bloco Maker, desencorajar alternância: trocar a tarefa ativa deve exigir confirmação (custo de troca/Resíduo de Atenção)                                                              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Registrar interrupções (manual-first, com integração opcional ao Guardião do OS da Fase 13) e aplicar uma regra de “Custo da Interrupção” (ex.: cooldown sugerido de 25 min para retomar fluxo) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | Diferenciar visualmente Blocos Maker (deep work) de janelas curtas tipo “Manager” (tarefas administrativas) para reduzir frustração por fragmentação                                            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Ao encerrar um Bloco Maker, registrar rapidamente: progresso, próximo passo e impedimento (se houver), alimentando o debriefing/metacognição (Fase 14)                                          | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Boundary Management: “Encerrar o dia” e o Ritual de Save (Shutdown)

| #   | Requisito                                                                                                                                                                                                  | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 17  | Implementar o ponto de encerramento do dia (“Encerrar o dia”) acionado por horário configurável e/ou por âncora (ex.: “Chegar em casa”)                                                                    | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 18  | No ritual “Encerrar o dia”, executar micro-interação: “O dia lá fora foi duro. Guarde suas armas. O que você quer deixar preparado para o seu ‘Eu’ de amanhã?”                                             | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | No ritual, permitir selecionar até 3 itens para preparar (ex.: próximas Quests, material necessário, primeira ação) e ancorar automaticamente no dia seguinte                                              | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Ritual deve “fechar loops” (Efeito Zeigarnik): tarefas não concluídas ficam registradas como **guardadas na estante** (parking lot) e não devem gerar ansiedade/notificação até a próxima janela planejada | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Manutenção de Infraestrutura: Durabilidade e Base Building (Valor do Invisível)

| #   | Requisito                                                                                                                                                                             | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 21  | Introduzir “Durabilidade” (0–100) como métrica agregada de manutenção (sono, alimentação, ordem/ambiente) e expor de forma clara para o usuário                                       | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 22  | Tarefas Upkeep devem restaurar Durabilidade (ex.: “Dormir 8h”, “Preparar marmitas”), com regras simples e configuráveis                                                               | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 23  | Se Durabilidade cair abaixo de um limiar (ex.: <40), aplicar consequência explícita no loop (ex.: progresso/dano reduzido em 50% em tarefas profundas) e sugerir recuperação          | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 24  | O sistema deve tratar manutenção como pré-requisito de combate (não “perda de tempo”): alertas e recomendações devem usar linguagem de base building (“sua espada precisa de reparo”) | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Novos requisitos propostos (âncoras, shutdown e dívida)

| #   | Requisito                                                                                                                                                                         | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 25  | Âncoras podem ter “contexto” (local, horário, energia) e o sistema recomenda âncoras alternativas quando a rotina quebra (ex.: “sem almoço hoje → usar âncora ‘fim da reunião’”)  | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 26  | No ritual “Encerrar o dia”, dar um destino a cada pendência: (a) ancorar amanhã, (b) guardar em “Um dia” (sem notificação; é o que vale sem escolha), (c) quebrar em micro-passos | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 27  | “Dívida de manutenção”: se Durabilidade ficar baixa por X dias, gerar plano de recuperação com 2–3 Upkeeps mínimos e bloquear sugestão de Quests pesadas (com bypass)             | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 28  | Sugestão automática da “Primeira Quest pós-âncora” (1 item) para reduzir decisão na hora, com opção “trocar”                                                                      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 29  | **Rotina Invisível + Âncoras avançadas como “programa fixo”**: modelar sono, refeições, deslocamento, aquecimento, treino e cooldown como pipeline do dia (visível e editável)    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 30  | **Warm-up e Cooldown**: antes do Bloco Maker, 30–90s de intenção/material/“primeiro toque”; após, 30–60s de próximo passo + descarregar intrusões                                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 31  | **Kit de treino pronto (preparação de material)**: Quests profundas podem ter “equipamento” obrigatório (links, arquivos, ambiente); sem kit, sugerir preparar antes de iniciar   | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

> **Decisões de projeto (09/12/2026), detalhes no histórico do git.** A Rotina Invisível é uma entidade própria (`RoutineBlock`), não tarefa recorrente. A capacidade do dia passa a descontar a rotina e alimenta o `day-plan` e a carga semanal do WBS (Fase 8). O dia ganha uma tela própria, `/day` (o Gabinete do Estrategista), com linha do tempo horizontal, janelas livres e missões alocadas por janela, não por horário. A Durabilidade tem 3 pilares (Sono, Alimentação, Ordem), cada um a média dos últimos 7 dias de sinais com origem (`manual`, `upkeep`, `health` na Fase 14). O ritual de encerramento deixou o nome "Taverna", que é a loja (`/shop`), e virou o painel "Encerrar o dia" do `/day`. Energia entra só como campo opcional sem efeito até a Fase 14.

---

## 🧙 Fase 10 - Narrativa e Motor RPG (SRS)

> **Objetivo:** Transformar tarefas e projetos em um loop de gameplay consistente (dungeons, bosses, estados de combate, buffs/debuffs), com requisitos técnicos claros (workers assíncronos, FSM, WebSockets, cron jobs) e integração com o sistema de energia/recuperação (Fase 14) para não virar "if/else" nem travar a UI.

### 1) O "Gerador de Masmorras" (LLM Procedural Generation)

| #   | Requisito                                                                                                                                        | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | Ao receber `POST /tasks`, salvar a tarefa base e enfileirar um Job de "Geração de Entidade" (Dungeon/Boss) sem bloquear a resposta               | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | A geração deve rodar em _Asynchronous Worker Queue_ (fila + worker) com retries, backoff e idempotência por `taskId`                             | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | O LLM deve retornar JSON estrito conforme schema validado (Zod/TypeScript); respostas inválidas devem ser rejeitadas e reprocessadas             | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Persistir `generationVersion` (schema/prompt) + `rawResponse` (para auditoria) + `validatedEntity` (para gameplay)                               | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Determinismo operacional: para o mesmo input (taskId + payload + versão), a geração deve ser reexecutável (replay) sem divergência não explicada | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 6   | Enquanto o Job roda, o frontend deve mostrar um loading state "Mago conjurando o portal" e atualizar quando o Job concluir                       | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |

### 2) Sistema de Batalha (FSM + WebSockets)

| #   | Requisito                                                                                                                                   | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 7   | Implementar um canal WebSocket (ex.: Socket.io no NestJS) para sincronizar estado de combate em tempo real (boss HP, avatar state, eventos) | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Motor de combate deve ser uma _Finite State Machine (FSM)_ com estados mínimos: `IDLE`, `CHARGING`, `FLOW_STATE`, `INTERRUPTED`             | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Regras-base: `IDLE` DPS=0; `CHARGING` (0–15 min) DPS=1; `FLOW_STATE` (16+ min) DPS=5x; `INTERRUPTED` interrompe DPS e habilita penalidades  | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Mudança para `INTERRUPTED` deve ser acionável por eventos de "combo breaker" (ex.: janela do OS em blacklist) e propagada via WebSocket     | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Criar Webhook Listener para `push` do GitHub; ao receber evento válido, emitir `CRITICAL_STRIKE` via WebSocket e subtrair 20% do HP do boss | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Segurança do webhook: validar assinatura (ex.: secret) e rate limit para evitar abuso                                                       | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### 3) Mecânica de Procrastinação (Workers, Cron e Decaimento)

| #   | Requisito                                                                                                                                    | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 13  | Se a FSM permanecer em `INTERRUPTED` por mais de 10 minutos, aplicar buff de `REGEN` ao boss (regeneração)                                   | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Regra de HP Regen: `Current_HP = min(Max_HP, Current_HP + (Max_HP * 0.05 * Horas_Inativas))`                                                 | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | Rodar Cron Job a cada hora cheia para varrer tarefas "Em Aberto" e calcular `Threat_Level = 1 / Dias_Para_Deadline`                          | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Se faltar menos de 24h, usar `Threat_Level` para drenar "Sanidade" e disparar notificação push severa ("O Golem está em fúria! Defenda-se!") | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | Notificações push devem ser configuráveis (opt-in) e respeitar privacidade/quiet hours                                                       | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### 4) Integração com Energia do Personagem (dependência da Fase 14)

| #   | Requisito                                                                                                                                                           | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 18  | O motor RPG deve **consumir** (read-only) o estado de Energia/Mana/Sanidade calculado na Fase 14, sem reimplementar ingestão biométrica nesta fase                  | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | A Energia/Stamina deve influenciar o combate: stamina baixa reduz janela de `FLOW_STATE`, aumenta chance de `INTERRUPTED` e sugere pausa/recuperação                | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Fallback sem biometria: quando o usuário definir energia manualmente (Fase 14), o combate deve continuar funcional sem degradar para "travado"                      | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 21  | Expor snapshot versionado do status do personagem (Energia/Mana/Sanidade/buffs) para o frontend e para eventos via WebSocket, evitando expor dados brutos sensíveis | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### 5) Classes de Personagem (Design Patterns no Backend)

| #   | Requisito                                                                                                             | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 22  | Modelar "classe do personagem" por usuário e permitir troca (ex.: Mago, Ladino) de forma configurável                 | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 23  | Implementar Strategy Pattern (ou Decorator) com interface `CharacterClass` para calcular DPS e drenagem de Sanidade   | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 24  | O motor de combate deve depender apenas da interface (injeção da estratégia), evitando regras espalhadas em `if/else` | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 25  | Ao trocar classe, o sistema deve aplicar novos modificadores sem reescrever o motor (apenas trocar a estratégia)      | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |

### Narrativa Medieval (Agentes Narrativos)

| #   | Requisito                                                                                                                   | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 26  | Reescrever título da tarefa para contexto medieval via IA                                                                   | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 27  | Barra de progresso em 4 atos: Chamado, Provações, Transformação, Resultado                                                  | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 28  | Tarefas críticas como "Chefes de Fase" que bloqueiam progresso                                                              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 29  | Tela da guilda com elementos visuais dinâmicos                                                                              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 30  | "Diário de aventuras" visual das missões completadas                                                                        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 31  | Integrar streaks e recompensas de consistência já definidas na Fase 6 ao contexto narrativo (sem duplicar lógica de streak) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 32  | Escolha narrativa ao concluir projeto grande                                                                                | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 33  | NPC "Bardo" que escreve crônica semanal baseada nas tarefas                                                                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 34  | Progresso visual (Landmark) ao invés de barra de porcentagem                                                                | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Novos requisitos propostos (arcos, gates e cenas)

| #   | Requisito                                                                                                                                                 | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 35  | **Training Arcs (3 atos)**: Ato 1 base (rotina + drills fáceis), Ato 2 intensificação (sprints/boss gates/skill checks), Ato 3 prova (desafio final real) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 36  | **Boss com pré-requisitos (gates)**: chefe só é enfrentável se cumprir 2–3 critérios (ex.: X sessões, Y drills, durabilidade mínima)                      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 37  | **Cenas com o Mestre (eventos semanais)**: 1×/semana, conversa curta guiada (“o que aprendeu?”, “o que ajustar?”) que atualiza o PTI                      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Novos requisitos propostos (Relatório analítico: skill trees utilitárias e meta-progressão)

| #   | Requisito                                                                                                                                                                                                      | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 38  | Implementar Árvores de Habilidades (Skill Trees) em que os nós desbloqueiam **utilidades reais do app** (features/algoritmos/buffs) e não apenas cosméticos (ex.: ordenação, breakdown, congelar streak)       | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 39  | Definir classes metodológicas em que cada classe altera o comportamento do motor (regras, bônus e ferramentas), mantendo o motor desacoplado (Strategy/Decorator)                                              | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 40  | Meta-progressão “Roguelite”: em “Game Over” diário/por projeto, preservar skills/itens essenciais e perder apenas bônus de curto prazo (ex.: combos), com configuração e explicação clara                      | Gamificação   |    ✅     |    ✅    |   ✅    | ✅  |
| 41  | Desbloqueios por evidência: skills relevantes devem exigir dados reais (ex.: X sessões, consistência, conclusão de Quests profundas) para evitar grind artificial por micro-tarefas                            | Gamificação   |    ✅     |    ✅    |   ✅    | ✅  |
| 42  | A geração narrativa deve consumir **contexto estruturado** (entidades e vínculos entre projetos/tarefas) em vez de depender de histórico longo, preservando consistência de “reinos/facções” e evitando deriva | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### 6) Herói em ação: arte e animação

> Pipeline, programas e decisões em [`adr/020-phase-10-pixel-art-direction.md`](adr/020-phase-10-pixel-art-direction.md).

| #   | Requisito                                                                                                                                                                                                                                                                                                                                | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 43  | Produzir o herói e os monstros com esqueleto e animações do Mixamo e Blender (modelo e render por script), em pixel art (corpo reduzido dos renders; cabeças, efeitos e detalhes desenhados por script), sem ferramentas de licença não comercial; IA só em arte de apoio (conceito do herói e cenário do foco), com a origem registrada | Não Funcional |    ✅     |    ✅    |    —    | ✅  |
| 44  | Provar o pipeline com um boneco de teste e quatro ações (parado, correr, golpe, agachar) no `/hero-lab` antes de modelar o herói                                                                                                                                                                                                         | Não Funcional |    ✅     |    ✅    |    —    | ✅  |
| 45  | Modelo estilizado do herói (começando pelo Aprendiz), reconhecível em relação ao retrato, com aprovação do usuário                                                                                                                                                                                                                       | Funcional     |    ✅     |    ✅    |    —    | ✅  |
| 46  | Render em lote reproduzível, em um comando: câmera fixa de lado em três quartos e PNG com fundo transparente                                                                                                                                                                                                                             | Não Funcional |    ✅     |    ✅    |    —    | ✅  |
| 47  | Empacotar os quadros em folhas WebP com manifesto JSON (quadros, fps, repetição), dentro de um orçamento de tamanho definido na prova do item 44                                                                                                                                                                                         | Não Funcional |    ✅     |    ✅    |    —    | ✅  |
| 48  | Player 2D fluido no notebook de referência, que pausa fora da tela. A luta do foco anima mesmo com a redução de movimento do sistema (decisão de 13/12/2026, como no Saguão); o "Modo minimalista" esconde a arena                                                                                                                       | Não Funcional |    ✅     |    ✅    |    —    | ✅  |
| 49  | Ações do herói: parado, correr, atacar, defender, levar dano, vitória, coletar ervas, fugir e esconder-se                                                                                                                                                                                                                                | Funcional     |    ✅     |    ✅    |    —    | ✅  |
| 50  | Ligar os estados do `heroActor` e da `COMBAT_STATE_MAP` às ações, sem pendências de arte (`pendingArt`)                                                                                                                                                                                                                                  | Funcional     |    ✅     |    ✅    |    —    | ✅  |
| 51  | Equipamentos como camadas renderizadas pela mesma câmera e tiers como nova roupa no mesmo esqueleto, sem renderizar cada combinação                                                                                                                                                                                                      | Funcional     |    ✅     |    ✅    |    —    | ✅  |
| 52  | Monstros (começando por goblin e slime), cada um com a própria tabela de estados e ações                                                                                                                                                                                                                                                 | Funcional     |    ✅     |    ✅    |    —    | ✅  |
| 53  | Registrar em `scripts/action-sprites/LICENSES.md` a origem e a licença de cada asset (dizendo quando a fonte não declara licença) e manter fora do git os arquivos crus do Mixamo e as referências pessoais                                                                                                                              | Não Funcional |    ✅     |    ✅    |    —    | ✅  |
| 54  | Manter o retrato atual na ficha e como alternativa quando uma ação não estiver disponível                                                                                                                                                                                                                                                | Funcional     |    ✅     |    ✅    |    —    | ✅  |

---

## 🗺️ Fase 10 (extensão) - Aventura: a Guilda Caída

> **Objetivo:** Transformar o trabalho real numa campanha de fantasia: no foco você assiste, na pausa você decide, e as decisões mudam a história. A referência de design está em [FASE-10-AVENTURA-REQUISITOS](FASE-10-AVENTURA-REQUISITOS.md), [FASE-10-AVENTURA-CAMPANHA](FASE-10-AVENTURA-CAMPANHA.md) e [FASE-10-AVENTURA-ROTEIRO-FLORESTA](roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-FLORESTA.md).
>
> **Andamento (28/12/2026):** as cinco regiões estão integradas na `main` (Floresta v2, Minas, Pântano, Ruínas e Salão Vazio). Os estados abaixo vêm de leitura do código e testes automatizados, faltando QA no app rodando.

### Fatia 1: a floresta, jogável de ponta a ponta

| #    | Requisito                                                                                                 | Estado                   |
| ---- | --------------------------------------------------------------------------------------------------------- | ------------------------ |
| AV1  | Antes do foco, escolher uma quest (colher ervas de mana ou caçar) ligada a uma tarefa                     | 🟡 no código, falta QA   |
| AV2  | Durante o foco, o herói colhe ou luta sozinho; nada pede atenção                                          | 🟡 no código, falta QA   |
| AV3  | Na pausa, o acampamento mostra o saque e um relato curto do que houve                                     | 🟡 no código, falta QA   |
| AV4  | Inventário com ervas de mana e poção; a poção recupera Sanidade                                           | 🟡 no código, falta QA   |
| AV5  | Uma ou duas decisões por pausa, resolvidas em menos de um minuto, com rolagem de dado quando houver risco | 🟡 no código, falta QA   |
| AV6  | Pular a decisão segue o caminho seguro, sem punição, sem acumular e sem contar como escolha sua           | ➖ substituído pelo AV29 |
| AV7  | Marcas da campanha guardadas no servidor, lidas pelos encontros seguintes                                 | 🟡 no código, falta QA   |
| AV8  | Uma região com os 4 atos, pelo menos 3 decisões com efeito posterior e 2 finais diferentes                | 🟡 no código, falta QA   |
| AV9  | Crônica da região contando o caminho escolhido, com a relíquia do final alcançado                         | 🟡 no código, falta QA   |
| AV19 | Névoa sobre o mapa da região, que o foco dissipa; o revelado não volta a se cobrir                        | 🟡 no código, falta QA   |
| AV20 | Lamparina abastecida com ervas de mana, que mostra o risco de um caminho antes da escolha                 | 🟡 no código, falta QA   |
| AV21 | O primeiro companheiro pode ser encontrado, e a escolha decide se e como ele volta ao Saguão              | 🟡 no código, falta QA   |
| AV23 | O Saguão começa só com Mestra Agda e Brasa; os demais, com suas falas e sons, ficam ocultos até voltarem  | 🟡 no código, falta QA   |

### Fatia 2: progressão

| #    | Requisito                                                                                      | Estado                 |
| ---- | ---------------------------------------------------------------------------------------------- | ---------------------- |
| AV10 | Mobs e regiões liberados pelo nível do herói, do slime ao mais difícil                         | 🟡 no código, falta QA |
| AV11 | Mapa da campanha: onde você está, por onde passou e os caminhos abertos                        | 🟡 no código, falta QA |
| AV12 | Classe, roupa do nível (Aventureiro) e familiar equipado no herói; capa e espada curta saíram  | 🟡 no código, falta QA |
| AV13 | Decisões implícitas: constância e interrupções influenciam eventos, sem tirar o que foi ganho  | 🟡 no código, falta QA |
| AV14 | Uma escolha de uma região volta a ter efeito em outra (personagem que reaparece, porta aberta) | 🟡 no código, falta QA |
| AV22 | Cada região traz um companheiro ao Saguão, que reflete quem voltou e quem ficou para trás      | 🟡 no código, falta QA |

### Fatia 2: mural de contratos

> **AV44 a AV55 descartados em 20/12/2026.** A gamificação é secundária e não disputa com o propósito do aplicativo: as tarefas já são os contratos, no mural. Fica o texto abaixo só como registro. A volta da Nara virou uma visita no acampamento da pausa.

| #    | Requisito                                                                                                                                                                                                                                                                                                                                                                                    | Estado |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| AV44 | Mural de contratos no Saguão (vinheta `board-readers`): cuidado por Mestra Agda no começo e por Korga e Pip depois que eles voltam, quando ganha tipos novos de contrato                                                                                                                                                                                                                     | ➖     |
| AV45 | 3 ofertas por dia, renovadas diariamente. Oferta não aceita some sem custo; nada tem prazo, multa ou meta diária                                                                                                                                                                                                                                                                             | ➖     |
| AV46 | Antes do foco, escolher a quest da campanha ou um contrato, ligado a uma tarefa como no AV1                                                                                                                                                                                                                                                                                                  | ➖     |
| AV47 | Contrato de 1 a 3 focos; os de 2 ou mais têm uma complicação no meio, com decisão rápida e "a guilda decide" ao pular                                                                                                                                                                                                                                                                        | ➖     |
| AV48 | Contrato montado por peças escritas à mão (quem pede, o que fazer, onde, complicação, recompensa) e sorteado no Backend, sem IA paga. Só em regiões já liberadas                                                                                                                                                                                                                             | ➖     |
| AV49 | A mesma complicação não se repete antes de algumas semanas                                                                                                                                                                                                                                                                                                                                   | ➖     |
| AV50 | O mural reage às marcas e aos laços (ex.: Orvalho salva traz contratos da vila; Grolm livre, contratos de goblins)                                                                                                                                                                                                                                                                           | ➖     |
| AV51 | O tipo do contrato combina com a tarefa ligada pelo **projeto** dela: cada projeto pode ter uma afinidade opcional (estudo, código, escrita, manutenção…) que puxa os contratos do companheiro certo (estudo → arquivista; código → forja de Gloin; escrita → Ivo). Sem afinidade, o sorteio é livre. A tarefa não tem tags hoje; o classificador da Fase 11 pode sugerir a afinidade depois | ➖     |
| AV52 | Contrato especial semanal: um companheiro com laço Próximo ou mais traz um pedido pessoal de 4 a 6 focos ligado à ferida dele                                                                                                                                                                                                                                                                | ➖     |
| AV53 | A recompensa de um contrato nunca supera a da campanha, para ele não virar caminho obrigatório                                                                                                                                                                                                                                                                                               | ➖     |
| AV54 | Contratos dão XP normalmente; com o AV10, são o jeito de subir de nível enquanto a próxima região espera                                                                                                                                                                                                                                                                                     | ➖     |
| AV55 | O mural continua depois do final da campanha e entre temporadas                                                                                                                                                                                                                                                                                                                              | ➖     |

### Fatia 2: Achados da névoa (side quests)

| #    | Requisito                                                                                                                              | Estado                 |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| AV56 | Um a dois Achados por região (oito na campanha), de 2 a 4 focos cada, com um dilema pequeno e uma consequência posterior               | 🟡 no código, falta QA |
| AV57 | Achados são encontrados, nunca oferecidos: aparecem com a lamparina acesa num ponto certo da região ou por rumor de contrato           | 🟡 no código, falta QA |
| AV58 | Opcionais: sobem o Eco de Aldren e os laços, mas o melhor final continua possível sem nenhum                                           | 🟡 no código, falta QA |
| AV59 | No máximo um Achado ativo por vez; nenhum some ou tem prazo                                                                            | 🟡 no código, falta QA |
| AV60 | Achados não encontrados aparecem como silhueta no Mapa de Destinos                                                                     | 🟡 no código, falta QA |
| AV61 | Alguém querido pode sentar no acampamento, com retrato ao lado do herói; só faz companhia, e a arte fica fora do repositório           | 🟡 no código, falta QA |
| AV62 | O personagem querido é a cartógrafa: aparece em trechos calmos da trilha, comenta a região, deixa recados no mapa e volta junto no fim | 🟡 no código, falta QA |
| AV63 | A cartógrafa tem história própria: uma conversa opcional por região, que se relê e reescreve, e comenta as decisões sem julgar         | 🟡 no código, falta QA |

### Regras que valem para tudo

| #    | Requisito                                                                                  | Estado                 |
| ---- | ------------------------------------------------------------------------------------------ | ---------------------- |
| AV15 | Dado, saque, inventário e marcas são calculados no Backend                                 | 🟡 no código, falta QA |
| AV16 | Narração com textos escritos, sem IA paga; IA é opcional e posterior                       | 🟡 no código, falta QA |
| AV17 | Modo Gentil e "Modo minimalista" continuam valendo                                         | 🟡 no código, falta QA |
| AV18 | A aventura só escuta os eventos do app (tarefa, foco, pausa); não muda o fluxo das tarefas | 🟡 no código, falta QA |

### Revisão de 19/12/2026: decisões com peso

| #    | Requisito                                                                                                                                                                          | Estado                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| AV24 | Toda escolha que muda o caminho grava uma marca ou mexe num laço. Recusar e só olhar podem ser neutros                                                                             | 🟡 no código, falta QA |
| AV25 | Nenhuma escolha tem resposta certa óbvia sem custo: cada opção tem uma razão legítima dentro da história (dilema entre dois bens)                                                  | 🟡 no código, falta QA |
| AV26 | Antes de uma escolha grande, há pelo menos um indício de que as opções levam a lugares diferentes (vislumbre da lamparina, fala de companheiro, presságio)                         | 🟡 no código, falta QA |
| AV27 | Laços com cada companheiro, em 5 degraus sem números na tela, mudando falas, reações e o papel dele no final. Laço baixo nunca trava o avanço                                      | 🟡 no código, falta QA |
| AV28 | Um companheiro só corre risco depois de pelo menos 2 cenas de convívio com ele                                                                                                     | 🟡 no código, falta QA |
| AV29 | Pular a decisão vira "a guilda decide": um companheiro escolhe pela personalidade dele, numa cena curta. Não pune e não conta como escolha sua (substitui o jeito de pular do AV6) | 🟡 no código, falta QA |
| AV30 | Cada região tem no máximo 3 gargalos escritos à mão; entre eles, storylets com pré-requisitos, texto curto e efeitos                                                               | 🟡 no código, falta QA |
| AV31 | Só cerca de metade das pausas traz decisão; as outras trazem uma cena curta ou só o saque                                                                                          | 🟡 no código, falta QA |
| AV32 | Cada região testa pelo menos 2 marcas antigas e planta 1 que só aparece duas regiões depois                                                                                        | 🟡 no código, falta QA |
| AV33 | O chefe de cada região tem pelo menos 3 desfechos, decididos pelas marcas, e todos deixam avançar                                                                                  | 🟡 no código, falta QA |
| AV34 | O Cavaleiro Vazio tem 3 formas (inteiro, rachado, Aldren desarmado), decididas pelo Eco de Aldren e pelos laços                                                                    | 🟡 no código, falta QA |
| AV35 | Mapa de Destinos ao fim de cada região: o caminho tomado aceso, os outros em silhueta com uma pista, as marcas como selos                                                          | 🟡 no código, falta QA |
| AV36 | Aviso discreto "X vai se lembrar disso" só em escolhas com retorno garantido, ligadas a uma cena futura na planilha de estado                                                      | 🟡 no código, falta QA |
| AV37 | As Crônicas contam a cadeia de causa e efeito ("Você soltou o goblin → ele guiou a guilda nas Minas")                                                                              | 🟡 no código, falta QA |
| AV38 | Voltar depois de 2 ou mais dias parado dispara a cena "O Retorno", de reconhecimento, e sobe o Eco de Aldren. Nunca há cobrança                                                    | 🟡 no código, falta QA |
| AV39 | Perda de companheiro só por escolha explícita com risco sinalizado, sempre com caminho de volta, e só adiada no Modo Gentil                                                        | 🟡 no código, falta QA |
| AV40 | Sem cronômetro de decisão e sem QTE, em qualquer modo                                                                                                                              | 🟡 no código, falta QA |
| AV41 | Texto de cada decisão com cerca de 60 palavras no máximo, e cada fala com no máximo 2 frases                                                                                       | 🟡 no código, falta QA |
| AV42 | Campanha completa pensada para uma temporada de 8 a 10 semanas (116 focos de campanha e cerca de 20 de Achados), com temporada 2 depois                                            | 🟡 no código, falta QA |
| AV43 | Planilha de estado no conteúdo: cada marca, laço e qualidade com onde é definida e onde é testada. Marca nunca testada é bug                                                       | 🟡 no código, falta QA |

---

## 📡 Fase 11 - Monitoramento e Interpretação Assistida (IA)

> **Objetivo:** Adicionar monitoramento (manual + automatizável), classificação assistida por IA e intervenções leves — **sem** tornar o sistema dependente do desktop/OS. Integrações com Guardião do OS (Fase 13) entram como fonte opcional de sinais.

### Controles de Monitoramento e Privacidade

| #   | Requisito                                                                                  | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 1   | Configurar intervalo de captura e permitir pausar/retomar monitoramento a qualquer momento | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Allowlist/Denylist de apps/sites para (não) monitorar e/ou (não) enviar para IA            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Coleta de Sinais (Baixo Risco) e Integrações Opcionais

| #   | Requisito                                                                                                                                                                         | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 3   | Registrar “sinais de contexto” como texto **sanitizado** (ex.: rótulo/descrição curta), coletados via check-in manual e/ou por integração opcional com o Guardião do OS (Fase 13) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Interpretação por IA (Classificação) + Feedback

| #   | Requisito                                                                                  | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 4   | Consultar IA para determinar se o contexto atual é produtivo ou não (com texto sanitizado) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Exibir classificação com confiança e justificativa curta (“por que foi distração?”)        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 6   | Permitir o usuário corrigir a classificação (feedback) para melhorar regras/modelo         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Intervenções Leves (Sem Capataz)

| #   | Requisito                                                                                                      | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 7   | Mostrar feedback leve (ex.: dica de retomada) ao detectar distração por um período contínuo                    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Sugerir execução de tarefas difíceis por 5 min para superar bloqueios (gatilho: baixa produtividade/distração) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Novos requisitos propostos (regras “Se-Então” e EMA)

| #   | Requisito                                                                                                                                                                | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 9   | Permitir criar regras “Se-Então” baseadas em eventos do app (ex.: “se eu adiar 2x, então sugerir decompor”; “se for 21h, sugerir Upkeep”) sem depender do Guardião do OS | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Check-in ultrarrápido (EMA, 5–10s) com 2 perguntas configuráveis (ex.: energia 0–100, humor, ansiedade) para correlacionar com produtividade (opt-in)                    | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

---

## 🧩 Fase 12 - Arquitetura Cognitiva e Psicologia Comportamental

> **Objetivo:** Estruturar o app para respeitar limites cognitivos e reforçar motivação sustentável (competência, autonomia), engajamento saudável (Zeigarnik/Hook) e foco (Flow) — reduzindo fadiga mental e aumentando consistência.

### Gerenciamento de Atenção e Capacidade Mental (Teoria da Carga Cognitiva)

| #   | Requisito                                                                                                                              | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | Limitar a quantidade de itens simultâneos na tela (padrão: 7±2) e priorizar exibição do “próximo passo”                                | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Aplicar _Chunking_ automaticamente em projetos grandes: agrupar tarefas em sub-etapas e usar disclosure progressivo                    | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Evoluir o “Modo foco” da Fase 5 para um “Modo execução” minimalista (livre de distrações) para uma tarefa ativa, com foco no essencial | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Reduzir “atenção dividida”: evitar que o usuário precise alternar entre áreas distantes para entender/agir em uma tarefa               | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 5   | Remover redundâncias e fricções: textos objetivos, campos consistentes e ações principais sempre no mesmo local                        | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Motivação Sustentável (Teoria da Autodeterminação - Competência/Autonomia)

| #   | Requisito                                                                                                     | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 6   | Feedback imediato e positivo ao concluir tarefas (micro-celebração visual/sonora opcional)                    | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 7   | Mostrar progresso de forma significativa (ex.: consistência semanal, tarefas finalizadas, projetos avançando) | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Autonomia: permitir personalização do fluxo (habilitar/desabilitar módulos, escolher visualizações padrão)    | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Evitar controle externo: recomendações/alertas devem ser ajustáveis e sempre passíveis de ignorar/adiar       | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Engajamento e Retenção Saudáveis (Hook Model, Zeigarnik, Investimento)

| #   | Requisito                                                                                                                                                      | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 10  | “Tarefas Ativas”: tarefas em andamento devem permanecer visíveis até resolução, com status claro                                                               | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Aplicar o Efeito Zeigarnik de forma útil: destacar pendências iniciadas/interrompidas e sugerir fechamento                                                     | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Recompensa variável ao concluir tarefas (magnitude/celebração/pontos), preferencialmente utilizando o sistema de recompensas da Fase 6, com opção de desativar | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 13  | “Valor armazenado”: diário/histórico visual do que foi feito (linha do tempo, vitórias e aprendizados)                                                         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | O app deve ficar mais útil com o uso: preferências e padrões aprendidos (com transparência e controle do usuário)                                              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Foco e Produtividade (Teoria do Flow)

| #   | Requisito                                                                                                                                     | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 15  | Detectar tarefas “ansiosas” (muito difíceis/grandes) e sugerir decomposição em passos menores com metas claras                                | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Detectar tarefas “entediantes” (muito triviais) e sugerir agrupamento/batch ou micro-recompensas                                              | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | Metas claras e feedback rápido: cada tarefa pode ter critérios de sucesso visíveis durante a execução                                         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 18  | Evoluir o Pomodoro da Fase 5 para “sessões de foco guiadas”: escolher 1 tarefa por vez, confirmar intenção e registrar conclusão/impedimentos | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Ferramentas de Foco

| #   | Requisito                                               | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 19  | Ferramenta de "foco visual" pré-sessão (30-60s)         | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 20  | Campo para anotar pensamentos intrusivos durante sessão | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 21  | "Placar de Deep Work" com alerta ao atingir 4h/dia      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 22  | Bloquear redes sociais durante intervalos               | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 23  | Instruções para expandir campo visual nas pausas        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Novos requisitos propostos (recomeço, WOOP, offloading e viés)

| #   | Requisito                                                                                                                                                             | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 24  | Criar “marcos de recomeço” (segunda, 1º do mês, pós-feriado e manual) que permitem: arquivar backlog antigo, definir 1–3 focos e reiniciar loops “gentis” sem punição | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 25  | Template WOOP (Desejo → Resultado → Obstáculo → Plano Se-Então) gerado/assistido por LLM e linkado ao projeto/tarefas                                                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 26  | “Caixa de descarga” (brain dump) sempre acessível para capturar pensamentos e converter em tarefa/nota/parking-lot com 1 clique                                       | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 27  | Para tarefas do tipo “Quest profunda”, exigir campo curto de “critério observável de concluído” antes de permitir iniciar Bloco Maker                                 | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 28  | Relatório de viés pessoal: comparar estimado vs real por categoria/tag e sugerir multiplicador automático (ex.: “tarefas de escrita ×1.4”)                            | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

---

## 🛡️ Fase 13 - Guardião do OS: Proteção Contra a Dopamina Digital

> **Objetivo:** Um agente de _implementation intentions_ que vive no computador e protege o foco contra a dopamina digital (redes sociais, vídeo curto, jogos, notícias). Ele tem dois modos:
>
> - **Guardião (padrão, amigável):** lembra a intenção, pergunta e deixa passar. Segue a linha “manual-first, sem capataz” das Fases 9 e 11.
> - **Carrasco (opcional, opt-in):** bloqueio duro por uma janela de tempo escolhida pelo usuário, com atrito para sair e consequências no RPG. Só existe porque o usuário ligou, e sempre com saída de emergência.
>
> **Decisão de escopo (18/12/2026):** esta fase ficou só com o Guardião. Agentes autônomos, RAG, RL e agenda procedural foram para a Fase 16. O app continua funcionando sem o cliente desktop, e o Guardião aproveita os pontos de integração já prontos: `if_then_rules` e o endpoint de sinais (Fase 11), o `combo-breaker` (Fase 10) e as interrupções (Fase 9).

### Base: regras, cliente desktop e detecção

| #   | Requisito                                                                                                                                                                                                                                  | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | Extrair regras “Se-Então” via chat (gatilho + ação) e salvá-las no schema `if_then_rules` da Fase 11 (`trigger`, `action`, `cooldownMinutes`, `enabled`), sem criar um segundo formato de regra                                            | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 2   | Cliente desktop (Tauri) sincroniza as regras ativas e roda um daemon leve em background. O app continua 100% funcional sem o cliente instalado                                                                                             | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 3   | Active Window Polling (ex.: 1s): detectar processo e título e aplicar regex contra uma lista de **fontes de dopamina** configurável, agrupada por categoria (redes sociais, vídeo curto, jogos, notícias, compras)                         | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Extensão de navegador (Chrome/Edge) para detectar e agir por **domínio**, já que o título da janela não identifica bem abas como YouTube, Reels ou X                                                                                       | Funcional     |    ✅     |    ✅    |    —    | ✅  |
| 5   | Enviar sinais sanitizados para `POST /monitoring/:userId/signals` com `source: 'os-guardian'` (Fase 11), registrar interrupções no fluxo da Fase 9 e disparar o `combo-breaker` da Fase 10 quando uma distração quebrar uma sessão de foco | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 6   | Privacidade por padrão: logs ficam locais. Para o backend vão só categoria, duração e horário, nunca URL completa nem título de janela, salvo opt-in explícito                                                                             | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Modo Guardião (padrão, amigável)

| #   | Requisito                                                                                                                                                                                                                                        | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 7   | Intervenção gentil: trazer o app ao foco e mostrar a intenção (“Ler 1 página…”) com três saídas de 1 clique: “voltar para a tarefa”, “5 minutos e volto” (adiar) e “deixar passar” (bypass)                                                      | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 8   | Pausar o Guardião e editar a whitelist a qualquer momento, sem atrito. Fora do horário de trabalho e da rotina (Fase 9), ele não intervém                                                                                                        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 9   | Bloqueio suave durante sessões de foco e intervalos: fontes marcadas mostram a tela da intenção no lugar do conteúdo, mas “deixar passar” continua a 1 clique (absorve o antigo item 22 da Fase 12, “Bloquear redes sociais durante intervalos”) | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Orçamento diário de dopamina **informativo**: cota opcional por categoria (ex.: 30 min de redes), com contador visível e aviso ao se aproximar do limite, sem bloquear                                                                           | Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 11  | Relatório semanal sem culpa: tempo por categoria, horários de pico e gatilhos mais comuns, sugerindo novas regras “Se-Então” com 1 clique                                                                                                        | Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Modo Carrasco (opcional, opt-in)

| #   | Requisito                                                                                                                                                                                                                                                                                                         | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 12  | **Desligado por padrão.** Ativar pede confirmação explícita, com um resumo do que muda, e vale por uma janela definida (sessão, até um horário, dia inteiro), nunca por tempo indefinido. Pode ser agendado com antecedência como um “contrato de foco”                                                           | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 13  | Bloqueio duro durante a janela: apps da lista recebem o pedido normal de fechamento (ou são minimizados) e os domínios ficam bloqueados na extensão, sem bypass imediato. Nada de injetar código nem matar processo à força, para não conflitar com anticheats (ex.: Riot Vanguard) e outros softwares protegidos | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 14  | Atrito para sair antes do fim: espera configurável (ex.: 10 min) + frase digitada, e um limite de saídas antecipadas por semana. Cada saída fica registrada                                                                                                                                                       | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | Escalada no dia: reincidências endurecem a próxima intervenção (aviso → bloqueio suave → bloqueio duro) e o nível volta ao padrão no dia seguinte                                                                                                                                                                 | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Consequências no RPG: cumprir o contrato rende bônus; saída antecipada ou bypass vira debuff temporário ou quebra de combo. **Nunca** perda permanente de XP, itens ou progresso                                                                                                                                  | Gamificação   |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | Antiburla transparente: encerrar o daemon, remover a extensão ou mexer no relógio durante uma janela ativa é detectado e registrado como quebra de contrato, sem tentar tornar o Guardião impossível de remover                                                                                                   | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 18  | Saídas que nunca são bloqueadas: whitelist fixa (ferramentas do sistema, chamadas, apps essenciais de trabalho) e botão de emergência que encerra o modo na hora, sem espera, apenas registrando o motivo                                                                                                         | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | Salvaguarda de bem-estar: o Carrasco nunca se ativa sozinho, nem por sugestão do RL. Quando a energia ou a Sanidade estiverem críticas (Fase 14, quando existir), o app sugere voltar ao modo Guardião                                                                                                            | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Transparência e próximos passos

| #   | Requisito                                                                                                                                                         | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 20  | Painel “O que o Guardião fez”: histórico de intervenções, bloqueios, bypasses e saídas, com o motivo de cada um, reaproveitando os `intervention_logs` da Fase 11 | Usabilidade   |    ✅     |    ✅    |   ✅    | ✅  |
| 21  | Regras, cotas, contratos e histórico do Guardião vivem no backend, não presos no cliente desktop, para o Guardião Mobile da Fase 17 só sincronizar                | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

---

## 🧬 Fase 14 - Vitais do Herói: HP, Energia, Sanidade e Durabilidade

> **Objetivo:** Monitorar o estado do herói em quatro vitais com papéis claros e um painel único, calibrando o dia pela Energia disponível para evitar esgotamento — sempre **manual-first**, funcionando no navegador sem relógio nem celular.
>
> **Decisões (19/12/2026):** Energia e Mana viraram uma barra só (Energia). A biometria (Health Connect e HealthKit) foi para a Fase 17, junto do app nativo, porque essas APIs só funcionam dentro de um app no telefone; aqui ela é só uma origem futura (`health`). O Espelho Metacognitivo e a Periodização foram para a Fase 15, já sem as repetições.

### Modelo dos vitais

| #   | Requisito                                                                                                                                                                                                                                                                                                                           | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | Documentar numa ADR o modelo único dos quatro vitais (0–100): **HP** (resistência no jogo: prazos e combate), **Energia** (combustível do dia, corpo e mente), **Sanidade** (pressão e estresse) e **Durabilidade** (manutenção da base, Fase 9). Para cada um: o que mede, o que drena, o que recupera e com quais outros conversa | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 2   | **Energia e Mana viram uma barra só, chamada Energia.** O `CharacterSnapshot` da Fase 10, que hoje expõe `energy` e `mana` separados, passa a ter só `energy`, com uma versão nova do snapshot e período de compatibilidade para o Frontend                                                                                         | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 3   | Interações explícitas e poucas, configuráveis: Durabilidade alta aumenta o teto de Energia do dia; Sanidade crítica reduz o regen de HP; Energia baixa já afeta o combate (Fase 10, item 19). Uma mesma causa nunca penaliza duas vezes: vale o pipeline de penalidade única da Fase 9 (pior penalidade, piso ×0,5)                 | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 4   | Todo sinal que mexe num vital grava a sua origem (`manual`, `app`, `upkeep`, `health`), como a Durabilidade já faz. Nesta fase só existem as origens sem biometria; a Fase 17 acrescenta `health`                                                                                                                                   | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Painel “Vitais do Herói”

| #   | Requisito                                                                                                                                                                                                                | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | :-------: | :------: | :-----: | :-: |
| 5   | Painel com as quatro barras na ficha do herói (tecla C) e no HUD, com tendência de 7 dias e “por que mudou”: os últimos eventos que mexeram em cada barra                                                                | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 6   | Renderizar “Energia” como barra gamificada e aplicar buffs/debuffs (ex.: “Mente Límpida”, “Névoa Mental”). O herói reage visualmente aos vitais (cansado, ferido, armadura amassada como já acontece com a Durabilidade) | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 7   | Avisos leves quando um vital cruza um limiar crítico, com uma sugestão de recuperação. Respeita o Modo Gentil e não usa notificação agressiva                                                                            | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Energia do dia (manual-first)

| #   | Requisito                                                                                                                                                                                                                                                      | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 8   | Ao acordar (ou ao abrir o app), calcular o orçamento de Energia do dia a partir de um check-in rápido (sono percebido e disposição), reaproveitando o toque matinal do Sono (Fase 9) e o `EnergyCheckin` (Fase 10). O slider manual 0–100 continua como atalho | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 9   | Modos do dia: Energia bem acima da média recente → “Berserk” (120% da capacidade); bem abaixo → “Survival” (60%). Limiares configuráveis                                                                                                                       | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 10  | Rested XP: dormir bem dá multiplicador de XP (ex.: sono “bem” → 1,5x). Dormir mal **não** tira XP aqui, porque a Durabilidade já cobra isso (decisão Q23 da Fase 9)                                                                                            | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 11  | Ao agendar uma tarefa, reservar Energia proporcional ao custo previsto (ex.: RPE 8 → 80% do bloco), contando também o custo de energia opcional dos blocos da rotina, que a Fase 9 já grava sem efeito, e mostrar se o dia “cabe”                              | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 12  | Quando em “Survival” ou Sanidade crítica, bloquear sugerir “novas Quests pesadas” e priorizar manutenção/recuperação                                                                                                                                           | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Sanidade e HP

| #   | Requisito                                                                                                                                                                                                                   | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 13  | Sanidade reflete pressão: prazos próximos (`Threat_Level`, Fase 10), interrupções, sessões longas sem pausa e um check-in opcional de estresse. Biometria (HR/HRV) entra na Fase 17 como mais uma fonte                     | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 14  | HP entra no painel com as regras que já existem (dano por prazos e combate, regen da Fase 10, item 14, roguelite que restaura 70%). Durabilidade e Sanidade podem mudar a velocidade do regen, mas nunca causam dano direto | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 15  | Durabilidade entra no painel com os três pilares (Sono, Alimentação, Ordem) e só conversa com a Energia como **bônus** (item 3). O corte de XP abaixo de 40 continua sendo a única penalidade dela                          | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### RPE e calibração do custo

| #   | Requisito                                                                                                   | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 16  | Pós-tarefa: coletar RPE (escala 1–10) perguntando “O quanto isso drenou sua barra?”                         | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 17  | Aprender custo por tarefa/contexto: usar (tipo/tag/horário/duração) + RPE para estimar custo futuro         | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 18  | Chronotype mapping: custo previsto deve variar por horário (ex.: manhã vs noite) e ajustar recomendações    | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 19  | Permitir feedback do usuário para corrigir custo previsto (“era mais leve/pesado”) para acelerar calibração | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Recuperação e ritmo ultradiano

| #   | Requisito                                                                                                                                                                                           | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 20  | Quando Sanidade/Estresse atingir limiar crítico, sugerir e priorizar “Quests de Recuperação” no lugar de trabalho pesado                                                                            | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 21  | Quests de recuperação guiadas e marcadas manualmente nesta fase: “Caminhada de Fluxo Óptico” e “Suspiro Fisiológico” (guia visual de 2 min). A validação por passos e batimento fica para a Fase 17 | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 22  | Recompensas de recuperação devem restaurar Energia/Sanidade e/ou conceder poções (itens) para uso posterior                                                                                         | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 23  | Aprender o ritmo ultradiano do usuário usando logs de sessões (ex.: >90 min sem pausa correlaciona com estresse/sono ruim)                                                                          | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 24  | Intervenção preditiva: emitir evento de pausa por volta de 80 min de foco (configurável) para evitar pico de estresse                                                                               | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 25  | Mensagem narrativa de intervenção (“portal fecha em 5 min…”) com opção de bypass/adiar (controle do usuário)                                                                                        | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 26  | Recompensar o usuário por respeitar cooldown biológico (XP/buffs/itens), sem punições agressivas                                                                                                    | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

---

## 🧭 Fase 15 - Progresso Automático, Espelho Metacognitivo e Treino Pessoal

> **Objetivo:** Acompanhar o progresso quase sem esforço do usuário e ajudá-lo a entender e ajustar o próprio ritmo: progresso deduzido de sinais do trabalho, debriefing investigativo, periodização da carga e plano de treino pessoal.
>
> **Origem (19/12/2026):** esta fase nasceu da divisão da antiga Fase 15, que tinha ficado com 57 itens. Aqui ficou o que usa a IA que o app já tem (registro de prompts e guardrails da Fase 7, classificador da Fase 11) e os vitais da Fase 14. Agentes autônomos, RAG e RL, que pedem infraestrutura nova, foram para a Fase 16.

> **Divisão (22/12/2026):** a fase anda em duas trilhas. **15A** são os itens 1 a 10 (progresso automático) e **15B** são os itens 11 a 30, que vêm depois porque também mexem no "Encerrar o dia" e nos registros de sessão e usam o histórico que a 14 e a 15A geram. As pendências e o QA de ambas foram consolidados em [PENDENCIAS-QA-FASES-13-A-16.md](PENDENCIAS-QA-FASES-13-A-16.md).

### Progresso automático com o mínimo de interferência

> O app deduz o progresso a partir de sinais que o trabalho já gera, e o usuário só confirma, de preferência tudo junto no fim do dia.

| #   | Requisito                                                                                                                                                                                                                                                     | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | Vincular cada tarefa a fontes de evidência (repositório ou branch, pasta, documento, evento de calendário, site de estudo), com a IA sugerindo os vínculos ao criar ou editar a tarefa                                                                        | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 2   | GitHub: commit ou branch com o ID da tarefa conta como progresso, e o merge do PR sugere concluir o passo ou a tarefa (estende o webhook de `push` da Fase 10, item 11)                                                                                       | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 3   | Registro de tempo passivo pelo Guardião (Fase 13): o tempo em apps, pastas ou domínios vinculados vira uma sessão de trabalho sugerida, sem cronômetro. A classificação roda no computador e ao backend só vão tarefa, duração e horário                      | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 4   | Evidência de documentos e estudo: palavras novas em docs ou notas vinculados para tarefas de escrita; páginas lidas e flashcards feitos (Fase 18) para estudo                                                                                                 | Funcional     |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 5   | Calendário: evento vinculado conta como bloco planejado e, se houver atividade no horário, como bloco feito                                                                                                                                                   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 6   | Fusão dos sinais pelo classificador da Fase 11: propor sessões e passos concluídos com confiança e justificativa curta (ex.: “o commit mexeu em `CombatStage.vue`”). Nada é concluído sem confirmação, salvo regras automáticas que o usuário ligar uma a uma | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 7   | **Caixa de confirmação** no ritual “Encerrar o dia” (Fase 9): as sugestões do dia aparecem juntas para aceitar tudo, editar ou descartar com 1 toque. Por padrão, nenhuma pergunta interrompe o dia                                                           | Usabilidade   |    ✅     |    ✅    |   ✅    | ⬜  |
| 8   | Progresso estimado da tarefa (evidências + tempo gasto contra a estimativa), mostrado separado do progresso confirmado                                                                                                                                        | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 9   | Aprender com as correções: sugestões rejeitadas ou ajustadas calibram o classificador e os vínculos                                                                                                                                                           | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 10  | Cada fonte de evidência tem interruptor próprio, vem desligada e mostra exatamente o que coleta                                                                                                                                                               | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

> **Item 4:** documentos e notas prontos (palavras novas). Páginas lidas e flashcards entram com a Fase 18, e só então o item fecha.

### Espelho Metacognitivo (Debriefing Agent)

| #   | Requisito                                                                                                                                                                                                                                       | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 11  | Ao concluir uma tarefa ou uma sessão importante, executar um debriefing curto (perguntas metacognitivas: o que funcionou, onde travou, obstáculo real e 1 correção) quando houver desvio relevante (ex.: 2x do planejado, adiamentos repetidos) | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 12  | Usar logs/timestamps do usuário (criação, início, pausas, adiamentos, conclusão) como contexto do debriefing                                                                                                                                    | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 13  | O output do agente deve ser **estrutura** (categorias de gargalo) e não texto livre                                                                                                                                                             | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 14  | Catálogo mínimo de gargalos: Definição Ruim, Tarefa Grande Demais, Falta de Material, Fadiga/Cansaço, Interrupções, Ansiedade/Evitação                                                                                                          | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 15  | Persistir e agregar gargalos por tarefa/tag/tipo/horário para gerar padrões (ex.: “Cálculo à noite drena mais”)                                                                                                                                 | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 16  | Regras adaptativas: quando “Definição Ruim” for recorrente, o sistema passa a bloquear/alertar criação de tarefas vagas                                                                                                                         | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 17  | Tom do agente deve ser investigativo (não julgador), com prompts focados em diagnóstico e melhoria                                                                                                                                              | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 18  | Se o gargalo for “Ansiedade/Evitação”, sugerir 1 intervenção guiada: próximo passo ridiculamente pequeno, pré-visualização de 2 min, ou WOOP do obstáculo (e registrar qual funcionou)                                                          | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 19  | Ao identificar padrão recorrente (ex.: interrupções à noite), gerar plano de coping “Se X, então Y” e pedir confirmação para virar regra ativa. A regra confirmada é salva no `if_then_rules` da Fase 11                                        | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 20  | Após concluir tarefa muito acima/abaixo do TE, perguntar “o que enganou a estimativa?” (opções) e salvar o motivo para melhorar previsões                                                                                                       | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 21  | **Análise de padrão de procrastinação**: detectar gatilhos (hora, tipo, energia baixa, tarefa ambígua) e sugerir contramedidas (coping plans)                                                                                                   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |

> **Situação (28/12/2026):** todos os itens da Fase 15B (11 a 30) estão no código e esperam uso real (item 22 fechado com [ADR-046](adr/046-work-periodization-and-recovery-days.md)): ver [PENDENCIAS-QA-FASES-13-A-16.md](PENDENCIAS-QA-FASES-13-A-16.md).

### Periodização e carga

| #   | Requisito                                                                                                                                                                                                                                                                       | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 22  | **Periodização do trabalho**: macro, meso e microciclos (semanas pesadas, médias e leves com deload, dias de recuperação deliberada) para diferentes “atributos cognitivos” (escrita, estudo, execução, manutenção), integrando Blocos Maker e Quests de Recuperação da Fase 14 | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 23  | **Periodização conjugada**: planejar blocos focando 1–2 atributos principais enquanto outros ficam em manutenção, com regras explícitas de volume/intensidade                                                                                                                   | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 24  | **Replanejamento e autorregulação por evidência**: quando a aderência, a Energia ou o desempenho do dia caírem (cumprimento parcial, fricção alta, RPE alto), ajustar a carga e o plano (volume, horários, troca de atividade) sem culpa, com justificativa e bypass            | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 25  | **Diário de treino (Training Log)**: timeline de sessões com métricas mínimas (duração, foco, interrupções, RPE, qualidade 1–5)                                                                                                                                                 | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 26  | **Carga e risco de burnout**: painel de carga semanal com o modelo CTL/ATL/TSB (carga crônica, fadiga aguda e balanço), alertando risco de overtraining e sugerindo deload ou recuperação ativa                                                                                 | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Diagnóstico, Plano de Treino Individual e playbook

| #   | Requisito                                                                                                                                                                                                | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 27  | **Diagnóstico inicial (baseline)**: onboarding mede rotina invisível, energia, objetivos, restrições e estilo (manhã/noite). Saída: perfil + “scouting report”                                           | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 28  | **Plano de Treino Individual (PTI) em ciclos (4–8 semanas)**: 1 skill principal, 1 skill de suporte, 1 rotina de manutenção + métricas (consistência, deep work, taxa de conclusão, qualidade subjetiva) | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 29  | **Playbook de técnicas pessoais**: repositório de protocolos do tipo “quando eu travo, eu faço X” (5-min start, ugly draft, decomposição, respiração, revisão rápida)                                    | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 30  | **Zettelkasten + Loot drops operacionais**: quando surgir um padrão, o Mestre cria uma nota/técnica reutilizável, linka ao contexto e sugere reuso em tarefas similares                                  | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

---

## 🤖 Fase 16 - IA Autônoma, Memória Semântica e Game Master Adaptativo

> **Objetivo:** Evoluir o SecondBrain de “app com IA” para um **sistema agentivo** com memória (RAG) e automação segura, capaz de planejar, lembrar contexto e adaptar-se ao usuário — com controle, privacidade e _feature flags_.
>
> **Origem:** estes requisitos vieram da Fase 13 antiga (18/12/2026) e ficaram numa fase própria na divisão da Fase 15 (19/12/2026). Pedem infraestrutura nova: fila e worker e busca vetorial. Vir depois das Fases 14 e 15 é de propósito: o nivelamento e o aprendizado usam a Energia, o RPE e o progresso que elas passam a medir.
>
> **Decisão (23/12/2026):** os itens 15, 19 e 20 pediam um serviço em Python com DQN/PPO. Saíram porque esses métodos precisam de muito mais
> dados do que uma pessoa gera. No lugar entra um método que aprende com dezenas ou centenas de respostas, desde que faça poucas perguntas.
>
> **Andamento (24/12/2026):** a fila (item 3) ficou no próprio MongoDB, sem Redis ([ADR-033](adr/033-background-jobs-and-app-changes.md)), e a
> memória, no próprio Backend, sem o índice do Atlas ([ADR-035](adr/035-memory-of-what-was-done.md)).
> O plano da noite só sugere, e uma regra escolhe os focos ([ADR-036](adr/036-night-plan.md)). As ligações entre tarefas e projetos são lidas do que já existe, sem um grafo à parte ([ADR-037](adr/037-linked-context.md)). O que falta e o QA estão consolidados em [PENDENCIAS-QA-FASES-13-A-16.md](PENDENCIAS-QA-FASES-13-A-16.md).

### O “Cérebro”: Agentes Autônomos de Planejamento (Agentic Workflows)

| #   | Requisito                                                                                                    | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------ | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | Planejar o dia por uma regra fixa, com a IA só no texto do motivo (no lugar de um agente ReAct)              | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 2   | Rotina de planejamento noturno assíncrona (cron `@nestjs/schedule` → job em fila → worker)                   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 3   | Usar fila/worker (BullMQ/Redis ou RabbitMQ) com retries, backoff e _dead-letter_ para falhas                 | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 4   | Function calling em modo estrito JSON (schema validado) com rejeição automática de respostas inválidas       | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 5   | Guardrails: limitar plano a no máximo 3 tarefas foco por dia e exigir justificativa/energia estimada         | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 6   | Execução idempotente: worker deve poder reprocessar jobs sem duplicar inserts/updates                        | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 7   | Auditoria e transparência: registrar “o que o agente fez” (decisões, alterações e diffs) e permitir desfazer | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |

### A “Alma”: Memória Semântica e RAG (Hybrid Search)

| #   | Requisito                                                                                           | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 8   | Gerar embeddings ao salvar anotações e ao concluir tarefas (via fila para não bloquear requisições) | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 9   | Armazenar embeddings e metadados no MongoDB, com a busca no Backend em vez do Atlas Vector Search   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 10  | Implementar busca híbrida (vetorial k-NN + keyword/BM25 + filtros por metadata)                     | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 11  | Pipeline RAG: recuperar contexto relevante e injetar no prompt do LLM antes de responder            | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 12  | Política de “perda no meio”: limitar e ranquear trechos, priorizando recentes e de alta relevância  | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 13  | Versionamento de embeddings: reindexar quando modelo/scheme mudar e permitir _backfill_ controlado  | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### RLHF Pessoal: “Game Master” Adaptativo (Personalização por Recompensa)

| #   | Requisito                                                                                                                                                                                                                                 | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 14  | Coletar sinais de experiência (Estado, Ação, Recompensa, Próximo Estado) a partir de ações do usuário                                                                                                                                     | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 15  | **Aprender o que funciona para você** (_bandit_ contextual, com Thompson sampling): em cada pergunta, o app tem de 2 a 4 opções, testa todas e passa a destacar a que mais ajudou. Roda no próprio Backend, sem Python nem servidor extra | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 16  | Função de recompensa configurável (ex.: concluir no dia, adiar, ignorar notificação) com _feature flags_                                                                                                                                  | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 17  | Segurança operacional: modo “somente sugestão”, rollback de modelo e métricas de regressão/engajamento                                                                                                                                    | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Novos requisitos propostos (RL e nivelamento dinâmico de metas)

| #   | Requisito                                                                                                                                                                                                                                                                    | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 18  | **Nivelamento dinâmico para Flow**: manter desafio adaptativo (nem tédio, nem ansiedade) calibrando dificuldade/meta por tarefa e por dia                                                                                                                                    | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 19  | **Primeira pergunta: o que ajuda quando você trava?** O app destaca passo pequeno, prévia de 2 min ou WOOP e aprende com o "Ajudou?" da Fase 15 (item 18). Você pode escolher outra. Só abre a segunda pergunta depois de avaliar esta, e no máximo 3 situações por pergunta | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 20  | **Aprendizado que dá para conferir**: mostrar o placar ("passo pequeno ajudou 9 de 12 vezes"), não afirmar preferência com poucas respostas, dar menos peso ao que é antigo e poder zerar. Se não superar a escolha fixa, a pergunta é desligada                             | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 21  | **Auditoria e transparência do nivelamento**: UI “Por que sugeriu isso?” mostra qual sinal/heurística/política influenciou (com toggles por módulo) e permite o usuário corrigir (“isso foi fácil/difícil”)                                                                  | Usabilidade   |    ✅     |    ✅    |   ✅    | ⬜  |

### Novos requisitos propostos (Relatório analítico: state-driven generation, knowledge graph e agendamento procedural)

| #   | Requisito                                                                                                                                                                                           | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 22  | Adotar arquitetura “State Authority” vs “Semantic Generator”: o banco mantém o estado lógico real; o LLM gera apenas semântica dentro de restrições e **não altera** estado/números sem validação   | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 23  | Implementar um Orquestrador/Controller que monta contexto mínimo e estrito para o LLM (sem histórico longo), registra inputs/constraints/seed e reduz risco de deriva narrativa                     | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 24  | Aplicar “Schema Validation Gate” a toda saída do LLM que vira entidade/UI: validar, rejeitar e reprocessar; fallback determinístico quando exceder tentativas                                       | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 25  | Ligar tarefas e projetos pelo que já está registrado (dependências, subtarefas, plano das semanas, lugares de trabalho) e levar só o recorte relevante para a conversa do projeto, com a fonte      | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 26  | Implementar Agendamento Procedural: gerar “masmorra do dia” (sequência de tarefas/timeboxes) com algoritmo determinístico (seed + constraints de energia, prazos, custo) e permitir ajustes manuais | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 27  | Versionar e auditar gerações de agenda/narrativa: armazenar generationVersion, seed, constraints e diffs; permitir replay e rollback seguro                                                         | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

---

## 💎 Fase 17 - Polimento, Segurança e Mobile

> **Objetivo:** Fechar o produto: acabamento, segurança e **funcionamento completo no celular**, no navegador móvel e em app nativo, incluindo o Guardião do OS da Fase 13 e a biometria que alimenta os vitais da Fase 14.
>
> **Situação (30/12/2026):** o app está no ar em casa, no notebook sem uso, com login e HTTPS, e as telas principais do celular passaram por redesign visual (Saguão, Mural, Agenda, Novo Contrato, Projetos, Crônicas, Evolução e Taverna). Dos 38 itens ativos (o iPhone saiu do escopo em 28/12/2026; a distribuição por lojas e o app no relógio foram e quatro itens que dependem de HRV ou estresse foram adiados em 29/12/2026), todos os 38 estão no código, com o QA feito.
>
> - **No 31:** a Fit3 não mostra os botões (visto em 27/12/2026), então as ações ficam na notificação do celular e no widget; a nota de esforço aparece depois do "Concluir", de 1 a 5 no widget e como Leve, Médio e Pesado na notificação, que só leva três botões.
> - **QA feito:** pela pessoa, no app do celular, em 30/12/2026, pelo [roteiro](FASE-17-ROTEIRO-QA-CELULAR.md): 3, 4, 9 a 13,
>   15 a 18, 22, 24, 26, 29 a 32, 42 a 44, 46 e 47. Antes: o 14 (29/12/2026), o 34 e o 45; e, por teste automático ou no
>   app de casa, os itens 5 a 8, 35, 37, 38 e 40. Do 6, falta guardar uma cópia fora do notebook.
> - **QA concluído:** o 36, o 39 e o 41 foram aprovados pela pessoa em 30/12/2026.

### Usabilidade

| #   | Requisito                                                                        | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | ~~Tema dark/light~~ Retirado em 23/12/2026; não conta no total                   | Usabilidade   |     —     |    —     |    —    |  —  |
| 2   | ~~Interface com mapa ou cidade interativa~~ Virou a Fase 17A; não conta no total | Usabilidade   |     —     |    —     |    —    |  —  |
| 3   | Gráficos e estatísticas de progresso                                             | Usabilidade   |    ✅     |    ✅    |   ✅    | ✅  |
| 4   | Feedback visual/auditivo imediato após ações importantes                         | Não Funcional |    ✅     |    ✅    |    —    | ✅  |

### Qualidade de Código

| #   | Requisito                             | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 5   | Código-fonte organizado e documentado | Não Funcional |     —     |    ✅    |   ✅    | ✅  |

### Segurança

| #   | Requisito                                 | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 6   | Backup e recuperação de dados             | Não Funcional |     —     |    ✅    |   ✅    | ✅  |
| 7   | Proteção contra acessos não autorizados   | Não Funcional |     —     |    ✅    |   ✅    | ✅  |
| 8   | Segurança contra XSS, SQL Injection, etc. | Não Funcional |     —     |    ✅    |   ✅    | ✅  |

### Novos requisitos propostos (transparência e privacidade psicológica)

| #   | Requisito                                                                                                                            | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------- | :-------: | :------: | :-----: | :-: |
| 9   | Painel “Por que o app sugeriu isso?” com explicações curtas e toggles para desligar cada heurística (nudges, defaults, intervenções) | Usabilidade   |    ✅     |    ✅    |   ✅    | ✅  |
| 10  | Modo “privado”: esconder texto de tarefas/notas em notificações e telas de lock, mantendo apenas contagens e âncoras                 | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Mobile: navegador do celular, app nativo e Guardião

| #   | Requisito                                                                                                                                                                                                                                                                                                                                                                                           | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 11  | **Auditoria mobile de todas as fases**: matriz com cada funcionalidade das Fases 0 a 16 testada no navegador do celular (Chrome Android; o iPhone saiu do escopo em 28/12/2026) e no app, com status por item (funciona, funciona com ressalva, quebrado) e uma pendência aberta para cada falha. Retoma o antigo item 18 da Fase 5 (compatibilidade celular e desktop), adiado junto com o release | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 12  | Todas as telas e salas usáveis a partir de 360px de largura, partindo do breakpoint oficial de `960px` e dos componentes mobile da Fase 4. Telas novas das Fases 8 a 15 sem versão mobile ganham uma, ou um fallback simplificado quando a cena pintada não couber                                                                                                                                  | Usabilidade   |    ✅     |    ✅    |    —    | ✅  |
| 13  | Controles por toque: tudo o que hoje depende de hover, arrastar com mouse ou atalho de teclado (ex.: tecla C da ficha do herói) tem um equivalente por toque ou gesto, com alvos de pelo menos 44px                                                                                                                                                                                                 | Usabilidade   |    ✅     |    ✅    |    —    | ✅  |
| 14  | Desempenho no celular: cenas WebGL e animações (baús da Taverna, esfera armilar, combate) com modo leve automático em aparelhos fracos e metas de Core Web Vitals medidas em 4G                                                                                                                                                                                                                     | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |
| 15  | PWA instalável (manifest, ícones, splash) com modo offline para check-in, brain dump e sessão de foco, sincronizando ao reconectar                                                                                                                                                                                                                                                                  | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 16  | Notificações no celular (âncoras, lembretes, intervenções do Guardião), respeitando o modo privado (item 10)                                                                                                                                                                                                                                                                                        | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 17  | **App nativo**: empacotar o Frontend como app Android (o iOS saiu do escopo em 28/12/2026) (avaliar Tauri 2 mobile e Capacitor), com build automatizado no CI                                                                                                                                                                                                                                       | Funcional     |    ✅     |    ✅    |    —    | ✅  |
| 18  | **Guardião Mobile no Android**: detectar o app em primeiro plano (UsageStats/Acessibilidade), mostrar a tela da intenção, bloquear domínios por VPN local e oferecer os modos Guardião e Carrasco da Fase 13 com as mesmas regras, cotas e contratos sincronizados do backend (no Android os domínios são cobertos no Chrome pela Acessibilidade, não por VPN: ADR-045)                             | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 19  | ~~Guardião Mobile no iOS~~ Retirado em 28/12/2026 (iPhone fora do escopo); não conta no total                                                                                                                                                                                                                                                                                                       | Funcional     |     —     |    —     |    —    |  —  |
| 20  | ~~Distribuição por lojas~~ Adiado em 29/12/2026 (o app é de uso próprio, por APK); não conta no total                                                                                                                                                                                                                                                                                               | Não Funcional |     —     |    —     |    —    |  —  |
| 21  | Sincronização entre aparelhos: regras e histórico do Guardião, sessões de foco, rotina e estado do RPG consistentes entre desktop, navegador e celular, sem duplicar eventos                                                                                                                                                                                                                        | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |

### Biometria no celular, vindo da Fase 14

| #   | Requisito                                                                                                                                     | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 22  | Integração com Health Connect (Android) dentro do app nativo, com consentimento explícito e escolha de quais métricas ler                     | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 23  | ~~HRV no orçamento de Energia~~ Adiado em 29/12/2026 (a Fit3 não entrega HRV); volta a ser avaliado na Fase 19; não conta no total            | Funcional     |     —     |    —     |    —    |  —  |
| 24  | Sono medido alimenta o pilar Sono da Durabilidade com `source: 'health'` (porta que a Fase 9 deixou pronta) e o Rested XP da Fase 14          | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 25  | ~~Estresse contínuo na Sanidade~~ Adiado em 29/12/2026 (a Fit3 não entrega HRV nem estresse); não conta no total                              | Funcional     |     —     |    —     |    —    |  —  |
| 26  | Validar as Quests de Recuperação da Fase 14 por sensores: passos + Zona 1 de batimento na caminhada, queda aguda de FC no suspiro fisiológico | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 27  | ~~Prontidão diária~~ Adiado em 29/12/2026 (depende de HRV); volta a ser avaliado na Fase 19; não conta no total                               | Funcional     |     —     |    —     |    —    |  —  |
| 28  | ~~Detecção de estresse multimodal~~ Adiado em 29/12/2026 (depende de biometria que a pulseira não entrega); não conta no total                | Não Funcional |     —     |    —     |    —    |  —  |
| 29  | Privacidade por padrão: permitir desativar biometria, escolher quais métricas enviar ao backend e armazenar mínimo necessário                 | Não Funcional |    ✅     |    ✅    |   ✅    | ✅  |

### Relógio: acompanhamento com 1 toque (Galaxy Fit3)

> O usuário usa uma Galaxy Fit3, pulseira que mostra notificações e mede saúde mas não roda apps de terceiros. O caminho é notificação + Samsung Health, com o Android como base.

| #   | Requisito                                                                                                                                                                                                                                                                                | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 30  | Notificações do app espelhadas na **Galaxy Fit3** pelo Galaxy Wearable, com vibração: pausa ultradiana (Fase 14), fim de sessão, âncoras e avisos do Guardião (Fase 13). Configuráveis e silenciáveis                                                                                    | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 31  | Ações de 1 toque (“Concluí”, “Mais 10 min”, “Pausar”, RPE 1–5): testar se os botões das notificações aparecem na Fit3. Se não aparecerem, as mesmas ações ficam a 1 toque na notificação do celular e num widget da tela inicial/bloqueio do Android                                     | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 32  | Fit3 como fonte de dados: sono, frequência cardíaca, passos e estresse chegam pelo caminho Samsung Health → Health Connect → app do SecondBrain e alimentam a seção de biometria acima. Documentar quais métricas o Samsung Health realmente compartilha (HRV pode não estar disponível) | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 33  | ~~App próprio no relógio~~ Adiado em 29/12/2026 (a Fit3 não aceita apps); não conta no total                                                                                                                                                                                             | Não Funcional |     —     |    —     |    —    |  —  |

### Release em nuvem

> **Proposta de 22/12/2026:** a fase termina com o app em nuvem. O login saiu da Fase 6 quando o release foi adiado e volta aqui. Os itens
> 6 (backup, com restauração testada), 7 e 8 também são pré-requisitos. Só publicar com 34 a 36, 38 e 40 prontos. O login, a segurança e o backup andam antes, em paralelo com a 15A: ver [FASE-17-RELEASE-CHECKLIST.md](FASE-17-RELEASE-CHECKLIST.md).

| #   | Requisito                                                                                                                                                                                                                         | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 34  | **Login de um dono só**, sem cadastro nem recuperação por e-mail. O usuário vem da sessão, nunca do `userId` enviado pelo cliente. Antes o app usava um usuário fixo (`default-user`), sem senha                                  | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 35  | **Toda a API fechada por padrão**, incluindo o socket do combate e a documentação do Swagger. Aberto só o que precisa ser, como o login e o webhook do GitHub, que já confere assinatura                                          | Não Funcional |     —     |    ✅    |   ✅    | ✅  |
| 36  | Guardião do desktop entra com credencial própria por aparelho, que pode ser revogada. A extensão só conversa com ele, dentro do computador                                                                                        | Funcional     |    ✅     |    ✅    |   ✅    | ✅  |
| 37  | **Hospedagem**: Backend, Frontend, MongoDB e Redis em nuvem, com HTTPS, domínio e custo mensal definido antes de contratar. Feita em casa: notebook com Docker, HTTPS pelo Tailscale, banco no Atlas, sem Redis e sem mensalidade | Não Funcional |     —     |    ✅    |   ✅    | ✅  |
| 38  | **Migração dos dados reais** do computador para a nuvem, ensaiada numa cópia, com conferência e caminho de volta. Não foi preciso mover: o banco já estava no Atlas                                                               | Não Funcional |     —     |    —     |   ✅    | ✅  |
| 39  | Ambiente de teste separado do de uso, deploy pelo CI só com os testes verdes e volta à versão anterior em um passo                                                                                                                | Não Funcional |     —     |    ✅    |   ✅    | ✅  |
| 40  | Segredos fora do repositório, limite de requisições e **teto de gasto com IA** por dia                                                                                                                                            | Não Funcional |     —     |    —     |   ✅    | ✅  |
| 41  | Aviso quando o app cair ou começar a dar erro, e log sem texto pessoal                                                                                                                                                            | Não Funcional |     —     |    —     |   ✅    | ✅  |

### Correções antes da nuvem

> **Origem (23/12/2026):** análise do app comparado com outros de gestão pessoal, feita pela leitura do código. São pontos em que a tela
> promete algo que não acontece, ou em que dados e escolhas se perdem. Entram antes de publicar.

| #   | Requisito                                                                                                                                                                                     | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 42  | **Plano do dia igual em todo aparelho**: a distribuição das tarefas nas janelas, antes salva só no navegador (`useDay.ts`), fica no servidor, junto com peso e exercício                      | Funcional   |    ✅     |    ✅    |   ✅    | ✅  |
| 43  | **Lixeira e arquivadas**: o apagado fica guardado por 30 dias, e uma lista mostra apagadas e arquivadas com "Restaurar". Antes apagar era definitivo e nenhuma tela listava as arquivadas     | Funcional   |    ✅     |    ✅    |   ✅    | ✅  |
| 44  | **Controles sem efeito**: esconder "Lembrar em", "Notificar X minutos antes do prazo", "Visualização padrão de tarefas" e a aba "Histórico" da tarefa até funcionarem                         | Usabilidade |    ✅     |    ✅    |    —    | ✅  |
| 45  | **Push que dá para conferir**: configurar as chaves, mostrar o motivo quando a ativação falha e ter um botão "Enviar teste"                                                                   | Funcional   |    ✅     |    ✅    |   ✅    | ✅  |
| 46  | **Guardadas e arquivadas fora do caminho**: não aparecem no mural, no calendário nem na busca e não geram o aviso do Golem. Visto só na leitura do código: confirmar no app antes de corrigir | Funcional   |    ✅     |    ✅    |   ✅    | ✅  |
| 47  | **Textos que confundem**: a nota da pessoa não aparece mais como "Conselho do Mestre", e a ficha da tarefa no PC fica toda em português                                                       | Usabilidade |    ✅     |    ✅    |   ✅    | ✅  |

---

## 🏙️ Fase 17A - A Cidade

> **Mudança de 30/12/2026:** a tela da praça saiu; o mapa faz o papel dela (ADR-024). Os itens 2 e 10 ficam sem efeito.

> **Objetivo:** O herói sai da Guilda. Ela continua sendo a casa do trabalho, e a cidade dá lugar ao resto da vida: estudo,
> corpo, casa e pessoas. Esta fase entrega só a base: mapa e portão. Cada fase seguinte traz o seu prédio.
>
> **Ordem:** depois da Fase 17 e do release em nuvem, e antes da Fase 18. O item 2 da Fase 17 ("Interface com mapa ou cidade
> interativa") virou esta fase. Como a auditoria mobile já terá passado, a cidade faz o próprio teste no celular (item 15).

| Lugar                   | O que fica nele                                                                                         | Chega na      |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | ------------- |
| **Guilda**              | Tudo o que já existe hoje: saguão, mural, biblioteca, campanhas, taverna, gabinete, crônicas e evolução | já existe     |
| **Portão**              | Saída para fora dos muros: mapa da Campanha, regiões da Aventura e destinos                             | Fase 17A      |
| **Academia dos Sábios** | Agentes tutores, roteiros de estudo e revisão                                                           | Fase 18       |
| **Campo de Treino**     | Ciclos, sessões e evolução do treino                                                                    | Fase 19       |
| **Mercado**             | Lista de compras e despensa                                                                             | Fase 19       |
| **Casa do herói**       | Cozinha (cardápio e preparo) na Fase 19; quarto com o diário trancado na Fase 20                        | Fases 19 e 20 |

### Sair da Guilda

| #   | Requisito                                                                                                                                              | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | :-------: | :------: | :-----: | :-: |
| 1   | **Porta para a cidade**: uma saída do Saguão leva ao mapa, com transição curta, som próprio e volta pelo mesmo caminho                                 | Funcional   |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 2   | ~~**Praça central**~~: retirada em 30/12/2026                                                                                                          | Usabilidade |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 3   | **Mapa da cidade**: abre de qualquer tela, mostra os prédios e vai direto ao escolhido                                                                 | Funcional   |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 4   | **Atalho sempre à mão**: qualquer tela de uso diário fica a no máximo 2 toques, sem passar pelo mapa. A busca e os links diretos continuam funcionando | Usabilidade |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 5   | **Lista simples dos lugares**, por teclado e leitor de tela, para quem não quer ou não pode usar a cena pintada                                        | Usabilidade |    ⬜     |    ✅    |   ⬜    | ⬜  |

### Prédios e crescimento

| #   | Requisito                                                                                                                                                                                                     | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 6   | **Catálogo de lugares** num arquivo só (id, nome, rota, cena, estado), para uma fase nova acrescentar um prédio sem mexer no mapa à mão                                                                       | Não Funcional |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 7   | **Prédio "em construção"**: o lugar de uma fase ainda não feita aparece fechado, sem botão morto nem promessa de data                                                                                         | Funcional     |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 8   | **A Guilda continua sendo a casa do trabalho**: todas as 8 salas atuais (Saguão, Mural, Biblioteca, Campanhas, Taverna, Gabinete, Salão de Crônicas e Evolução) continuam dentro da Guilda, sem mudar de rota | Funcional     |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 9   | **Portão da cidade** leva para fora dos muros (`/city/gate`), reunindo o mapa da Campanha, a trilha/lugares da Aventura e o Mapa de Destinos; as marcas da campanha aparecem nele (ex.: Orvalho salva)        | Funcional     |    ⬜     |    ✅    |   ✅    | ⬜  |
| 10  | ~~Entrada guiada na primeira visita~~: saiu com a praça                                                                                                                                                       | Usabilidade   |    ⬜     |    ✅    |   ⬜    | ⬜  |

### Arte e desempenho

| #   | Requisito                                                                                                                          | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 11  | Arte no estilo pintado das salas atuais, com versões desktop e mobile. O pixel art continua só no combate e na Aventura (ADR-020)  | Usabilidade   |    ✅     |    ✅    |   ⬜    | ⬜  |
| 12  | Orçamento de arte aprovado antes de gerar qualquer cena: um prédio por fase, com parada para revisão                               | Não Funcional |    ✅     |    ⬜    |   ⬜    | ⬜  |
| 13  | Cada cena só carrega ao ser aberta, com modo leve nos aparelhos fracos e "reduzir movimento" respeitado                            | Não Funcional |    ⬜     |    ✅    |   ⬜    | ⬜  |
| 14  | Registrar em ADR o modelo da cidade: catálogo, rotas, camadas da ADR-006 e regra dos 2 toques                                      | Não Funcional |    ✅     |    ⬜    |   ⬜    | ⬜  |
| 15  | Pronta quando mapa e portão funcionam em desktop e celular (a partir de 360px), sem tornar mais longo nenhum caminho de uso diário | Não Funcional |    ⬜     |    ⬜    |   ⬜    | ⬜  |

> **Origem (22/12/2026):** virou fase própria para o release da Fase 17 não esperar por cenas novas. Chama-se 17A para não mudar o
> número das fases que ADRs e comentários no código já citam. Andamento em [FASE-17A-CHECKLIST.md](FASE-17A-CHECKLIST.md).
>
> **Em aberto:** o nome da cidade (a campanha já usa Orvalho para a vila da floresta). Nenhuma sala da Guilda muda de lugar.

---

## 🗃️ Fase 17B - Organização Pessoal

> **Objetivo:** Completar o básico de um app de gestão pessoal: lembrar na hora certa, guardar compromissos, desfazer erros e ter as notas
> no mesmo lugar das tarefas. Nada aqui dá XP nem pede preenchimento diário.
>
> **Ordem:** depois do release da Fase 17, porque o lembrete precisa de um servidor sempre ligado, e antes da Fase 18. Não depende da
> 17A: as duas podem trocar de ordem. A busca por significado (Fase 16, item 8) e as datas de pessoas (Fase 20) usam o que nasce aqui.
>
> **Situação (01/01/2027):** os 24 itens estão no código, aguardando QA. No item 25, falta o OAuth para o Claude do navegador e do celular, que pede endereço público. Ver [FASE-17B-CHECKLIST.md](FASE-17B-CHECKLIST.md).

### Essenciais do dia a dia

| #   | Requisito                                                                                                                                                                                                   | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 1   | **Lembrete com data e hora** por tarefa e hábito, que chega com o app fechado, com "Concluir" e "Adiar" no próprio aviso. Não depende do jogo nem das penalidades, e respeita o modo privado                | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 2   | **Captura com data e projeto**: "Virar Tarefa", na Caixa de Descarga, oferece os dois, sem obrigar. Hoje toda tarefa nasce com prazo de 24 h e no Cotidiano                                                 | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 3   | **Compromisso com hora**: evento de data única ("dentista, terça às 14h"), visível no calendário e descontado do tempo livre do dia. Desde 01/01/2027, com aviso antes da hora, repetição, lugar e anotação | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 4   | **Desfazer** por alguns segundos depois de apagar, concluir ou arquivar, usando a lixeira (Fase 17, item 43)                                                                                                | Usabilidade |    ✅     |    ✅    |   ✅    | ⬜  |
| 5   | **Tarefa sem prazo** e **repetição comum** (por ano ou "N dias depois de concluir") sem precisar virar hábito                                                                                               | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 6   | **Notas**: criar, editar, apagar e buscar notas livres, com título e texto formatado. Hoje só existe a nota que nasce da Descarga, sem edição nem busca                                                     | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 7   | **Exportar tudo** (tarefas, projetos, hábitos e notas) num arquivo aberto, por um botão                                                                                                                     | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |

### Gestão pessoal e entradas externas

| #   | Requisito                                                                                                                                                                             | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 8   | **Áreas da vida**: lista curta (saúde, casa, carreira…) que agrupa projetos, hábitos e notas                                                                                          | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 9   | **Registro com vencimento**: um só cadastro para documentos, contas, assinaturas, casa e carro, com tipo, vencimento, repetição e antecedência do aviso. Sem controle financeiro      | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 10  | **Hábito por meta semanal**: "3 vezes por semana" em qualquer dia, sem marcar falha nos dias livres                                                                                   | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 11  | **Revisão semanal completa**: esvaziar a Caixa de Descarga e escolher até três prioridades da semana, que ficam à vista no plano de cada dia                                          | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 13  | **Entrada externa na Descarga**: compartilhar do celular, atalho no Windows e voz, direto para a Caixa. No Windows, por uma chave que só cria itens; no app Android, pela sessão dele | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

> O item 12, Google Agenda só para leitura, saiu em 25/12/2026: ele não é usado, e os compromissos são cadastrados no app (item 3).

### Notas: centralizar no app

> **Decisão (23/12/2026):** as notas passam a viver aqui. Estes itens completam o item 6.
>
> O item 14, importar do outro app, saiu em 25/12/2026: as notas de lá já não são usadas.

| #   | Requisito                                                                                                                                                                                                     | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 15  | **Escrever sem atrito**: nota nova em até 2 toques de qualquer tela, salva sozinha, boa no celular e sem internet, na fila da Fase 17 (item 15). A mesma nota mudada em dois aparelhos guarda as duas versões | Usabilidade   |    ✅     |    ✅    |   ✅    | ⬜  |
| 16  | **Ligar as notas ao resto**: a nota pode apontar para projeto, tarefa, área e outra nota, e cada um mostra as notas que apontam para ele                                                                      | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 17  | **Achar rápido**: notas fixadas, recentes e por etiqueta, e notas também na busca do app                                                                                                                      | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 18  | **Da nota para a ação**: um trecho vira tarefa com 1 toque e fica ligado à nota. As notas já criadas pela Descarga passam para o lugar novo                                                                   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 19  | **Privacidade**: nota pode ser marcada como particular e, assim, fica fora da IA e da busca por significado. Notas entram na lixeira, no backup e na exportação                                               | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Simplificar

| #   | Requisito                                                                                                                                                              | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 20  | **Um só "guardar para depois"**: juntar Entrada da Descarga, Parking Lot, Estante e Arquivada em uma caixa de entrada e um "um dia", sem perder o que já está guardado | Usabilidade |    ✅     |    ✅    |   ✅    | ⬜  |
| 21  | **Modo simples**: com o jogo desligado, Taverna, Crônicas e nível do herói saem da navegação, e nada do que é trabalho some                                            | Usabilidade |    ✅     |    ✅    |   ✅    | ⬜  |

### Ausência, espera e acompanhamento

| #   | Requisito                                                                                                                                                                                                                                                                                      | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 22  | **Modo ausência**: escolher "de tal dia a tal dia" (férias, doença, viagem) pausa junto jogo, hábitos, rotina, prazos e avisos, e tudo volta sozinho no fim. Vale também para dias que já passaram. Hoje 10 dias parado, com uma tarefa vencida, tiram 40 de HP e zeram a sequência            | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 23  | **Volta depois de sumir**: após 3 dias sem uso, uma tela curta para reagendar o que venceu, escolher de 1 a 3 focos e recuperar a sequência, sem tirar vida pelo atraso acumulado. Aciona o recomeço `comeback`, que existe no código (Fase 12, item 24) e nada dispara                        | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 24  | **Lista "Aguardando"**: marcar que a tarefa depende de alguém ou de algo, com a data de cobrar. Enquanto espera, não vence, não pune e não entra no plano do dia. A revisão semanal mostra a lista                                                                                             | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 25  | **Falar com o app pelo Claude**: servidor MCP para consultar e criar tarefas, projetos, notas e itens da Descarga, editar tarefas e projetos, e apagar tarefas, com credencial própria que pode ser revogada, como a do Guardião. O apagado vai para a lixeira, e nota particular fica de fora | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 26  | **Resumo do mês**: o que foi concluído, horas de foco por projeto ou área e a comparação com o mês anterior, sem nota nem cobrança                                                                                                                                                             | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

> **Em aberto:**
>
> 1. ~~Qual é o app de notas atual e em que formato ele exporta (item 14).~~ Respondido em 25/12/2026: ColorNote, sem nada a trazer.
> 2. ~~Onde as notas ficam.~~ Decidido em 25/12/2026: na Biblioteca, ao lado dos projetos, sem criar sala nova.
> 3. ~~Penalidades leves desligadas por padrão.~~ Decidido em 24/12/2026: sim, no lugar da decisão de 04/12/2026. Quem já tem a escolha
>    salva continua como está.
> 4. ~~A tarefa vencida há mais de 2 dias tira 5 de HP todo dia.~~ Decidido em 24/12/2026: cobra uma vez só por tarefa.
>
> **Ordem sugerida:** (1) itens 1, 2 e 4; (2) itens 22 e 23; (3) itens 6 e 15; (4) itens 3, 5, 7 e 24; (5)
> itens 16 a 19; (6) itens 11, 20, 21 e 26; (7) itens 8 a 10; (8) itens 13 e 25. O andamento e as
> decisões estão em [FASE-17B-CHECKLIST.md](FASE-17B-CHECKLIST.md).
>
> **Fica de fora:** conta bancária conectada, senhas, agendas de outros apps e recursos sociais.

---

## 🎓 Fase 18 - Agentes Tutores e Aprendizado Acelerado (Estudos Sem Fricção)

> **Objetivo:** Facilitar a aprendizagem autônoma e acelerada por meio de agentes tutores inteligentes baseados em IA. A IA atua pesquisando profundamente sobre o tema de estudo na web (Deep Research), gerando roteiros de estudo (roadmaps) personalizados e calibrados, disponibilizando curadoria de conteúdos sem fricção (artigos, vídeos, resumos), gerando exercícios ativos (Active Recall, Flashcards, SRS) e oferecendo suporte contínuo via chat para tirar dúvidas, além de detectar e intervir ativamente em bloqueios cognitivos.

### Agentes de Tutoria e Aprendizado

| #   | Requisito                                                                                                                                                                                                                     | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 1   | **Inicialização de Tutores de Estudo**: Criar e configurar agentes tutores especializados para projetos ou tarefas do tipo "Estudo" (definindo tom do tutor, complexidade e objetivos)                                        | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 2   | **Pesquisa Profunda Autônoma (Deep Research)**: O agente tutor pesquisa de forma autônoma na web (Wikipedia, documentações oficiais, comunidades de especialistas) para trazer bases de conhecimento atualizadas sobre o tema | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 3   | **Geração de Roadmap de Aprendizagem**: Gerar roteiros de estudo sequenciais divididos em módulos lógicos, estimando o tempo necessário para cada etapa de aprendizado de forma personalizada                                 | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 4   | **Mapeamento e Validação de Pré-requisitos**: Analisar se o usuário tem a base necessária para o tópico proposto e sugerir pequenos "módulos de aquecimento" quando necessário para reduzir a frustração                      | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 5   | **Curadoria de Conteúdo Sem Fricção**: Buscar e agregar links diretos para materiais gratuitos de qualidade (artigos, documentações, vídeos curtos relevantes) para cada etapa do roadmap de estudos                          | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 6   | **Resumos Executivos e Analogias por IA**: Gerar explicações simplificadas e analogias sob demanda para conceitos complexos, com opção de múltiplos níveis de profundidade (ex: "explique como se eu tivesse 10 anos")        | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 7   | **Geração de Flashcards Automáticos**: Converter trechos teóricos lidos ou resumos em flashcards com pergunta e resposta para revisão ativa                                                                                   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 8   | **Sistema de Repetição Espaçada (SRS)**: Algoritmo interno (estilo SuperMemo/SM2) que programa revisões periódicas de flashcards para consolidar a memória de longo prazo                                                     | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 9   | **Quizzes e Drills Dinâmicos**: Gerar mini-testes objetivos ou de código para validar o conhecimento prático da etapa atual de estudos, com correção comentada imediata por IA                                                | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 10  | **Chat Integrado com o Tutor**: Canal de comunicação contínuo associado ao projeto de estudos para tirar dúvidas de sintaxe, teoria ou conceitos específicos                                                                  | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 11  | **Detecção de Bloqueios e Fadiga de Estudo**: Identificar anomalias cognitivas (ex: tempo excessivo na mesma lição, desvio de estimativa, RPE subjetivo alto) e propor uma intervenção leve                                   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 12  | **Intervenção Tutorada Antiprocrastinação**: Oferecer alternativas personalizadas de coping ao travar, como "iniciar micro-exercício de 2 min", "analisar código de exemplo pronto" ou "fazer uma pausa ativa"                | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 13  | **Painel de Progresso do Aprendizado (Skill Trees)**: Visualizar os tópicos aprendidos, proficiência estimada pela IA e progresso do aprendizado de forma gamificada, conectada às skill trees da Fase 10                     | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 14  | **Modo de Estudo Minimalista (Foco Livre de Distrações)**: Interface dedicada de leitura/estudo que oculta o resto do sistema e exibe apenas o texto de estudo, o cronômetro (Pomodoro) e a caixa de notas rápidas            | Usabilidade   |    ✅     |    ✅    |   ✅    | ⬜  |
| 15  | **Privacidade e Funcionamento Local**: Permitir ao usuário exportar seu histórico de estudos e logs de tutoria em Markdown e escolher quais dados de pesquisa e biografia de estudos enviar para a IA                         | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Estudar a partir do que eu escrevo (livros e notas)

> **Origem (01/01/2027):** ao reler um livro com post-its, as notas nascem no app e param ali. A Academia já faz resumo, flashcard, quiz e
> revisão espaçada, mas só a partir do que a IA escreve: nem as Notas nem as anotações rápidas do módulo entram. O método de base junta a
> leitura analítica (Mortimer Adler) e o SQ3R (pesquisar, perguntar, ler, recitar e revisar).

| #   | Requisito                                                                                                                                                                                                                                                                                     | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 16  | **Nota ligada ao estudo**: uma nota pode apontar para a trilha e o módulo (o capítulo), e o módulo mostra as notas dele, sem copiar texto de um lugar para outro. Usa a mesma ligação do item 16 da Fase 17B                                                                                  | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 17  | **Flashcards das minhas notas**: de uma nota inteira ou de um trecho saem cartões para a fila de revisão. Antes de salvar, a prévia deixa aceitar, editar ou descartar cada um, e o cartão mostra de qual nota veio                                                                           | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 18  | **Resumo e quiz das minhas notas**: as notas do módulo viram a fonte principal do resumo e do quiz, e o que a IA acrescentou aparece separado do que a pessoa escreveu                                                                                                                        | Funcional   |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 19  | **Trilha de livro**: criar a trilha pelo sumário ou pelas tarefas de um projeto que já existe, um módulo por capítulo, sem digitar tudo de novo. Concluir a tarefa do capítulo e o módulo é uma ação só                                                                                       | Funcional   |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 20  | **Sessão de leitura em etapas**: pré-leitura (com as perguntas que o capítulo deve responder), leitura analítica, recitação de memória e crítica, nessa ordem, com o tempo de ler separado do tempo de lembrar. A ordem é sugerida e pular não trava nada                                     | Funcional   |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 21  | **Modelo de nota de leitura**: nota nova já com perguntas, ideia principal, premissas, evidências, saltos lógicos e aplicação, e a crítica por último, porque primeiro se entende o autor. Cada parte tem uma versão curta, do tamanho de um post-it, para copiar à mão                       | Usabilidade |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 22  | **Recitar de memória**: o app esconde as notas, a pessoa escreve o que lembra e depois compara. O que faltou vira sugestão de cartão. Não dá nota nem tira nada do herói, e sem IA a comparação é lado a lado                                                                                 | Funcional   |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 23  | **Revisão espaçada das notas**: as notas de um capítulo voltam em 1 dia, 1 semana e 1 mês, junto com os cartões vencidos de todas as trilhas, numa fila só e com o tempo previsto                                                                                                             | Funcional   |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 24  | **Ritmo realista do livro**: com as horas por semana, os capítulos que faltam e o tempo medido nas sessões, mostrar quando a leitura termina e avisar cedo se uma meta não cabe, contando também o tempo das revisões                                                                         | Funcional   |    ⬜     |    ⬜    |   ⬜    | ⬜  |
| 25  | **Estudo pelo Claude (MCP)**: consultar e criar trilhas e módulos, guardar resumos e criar e corrigir flashcards na Academia. Trilha com a IA desligada não aparece, anotação só sai com a leitura de notas ligada na chave, e nota particular nunca sai ([ADR-040](adr/040-outside-keys.md)) | Funcional   |    ➖     |    ➖    |   ✅    | ⬜  |

> **Regras dos itens 16 a 24:**
>
> - Nota particular nunca vira material de estudo com IA. Para as outras, cada trilha tem a chave "Usar as minhas notas", que começa
>   desligada, como as demais do item 15.
> - Sem IA, tudo continua possível à mão: ligar a nota, escrever o cartão, recitar e revisar.
> - No celular, a nota e o cartão saem da mesma tela, sem rolagem longa.
> - A gamificação não muda: recitar e revisar contam como estudo cronometrado, pela regra que já existe ([ADR-050](adr/050-academy-study-tracks-and-tutors.md)).
>
> **Ordem sugerida:** (1) item 25; (2) o projeto de estudo, itens 26 a 29 (abaixo); (3) itens 16, 17, 19 e 30; (4) itens 21 e 22; (5) itens
> 23 e 24; (6) itens 18, 20 e 31.
>
> **Em aberto:**
>
> 1. Onde fica a fila única de revisão do item 23: em "Meu dia", na Academia ou nos dois.
> 2. Se a revisão das notas segue os prazos fixos (1 dia, 1 semana, 1 mês) ou a resposta da pessoa, como nos cartões.
> 3. Se a revisão manda aviso no celular ou só aparece no app.

### Projeto de estudo: a Academia dentro do projeto

> **Origem (01/01/2027):** projeto e Academia nasceram separados ([ADR-050](adr/050-academy-study-tracks-and-tutors.md)) e continuam parecendo
> duas coisas. Hoje a trilha aponta para um projeto, mas o projeto não mostra a trilha, o planejamento não conhece a Academia e cada lado tem
> o próprio registro de sessões. Quando o projeto é de estudo, os dois passam a ser vistas do mesmo plano.

| #   | Requisito                                                                                                                                                                                                                                                                                                | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 26  | **Reconhecer um projeto de estudo**: vale o tipo de trabalho "Estudo", que já existe no projeto. Sem ele, o planejamento percebe pela meta (ler um livro, passar numa prova, aprender um idioma) e pergunta. A pessoa confirma e pode desfazer depois, sem perder nada                                   | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 27  | **Planejar já com a Academia**: num projeto de estudo, o plano pronto oferece a trilha ligada a ele, com um módulo por pacote ou capítulo e as mesmas estimativas. Os materiais do projeto entram na curadoria, e a base atual da pessoa é perguntada uma vez só. Vale também para projeto que já existe | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 28  | **Um progresso só**: módulo e tarefa (ou pacote) ficam ligados, e concluir ou reabrir um lado faz o mesmo no outro, com recompensa uma vez só. Se o plano mudar, o app mostra o que mudaria na trilha antes de mexer, e nunca apaga resumo, cartão nem anotação                                          | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 29  | **Um registro de tempo só**: a sessão da Academia conta nas horas e no ritmo do projeto, no pacote certo, e a sessão registrada à mão no projeto aparece na trilha. O mesmo tempo não conta duas vezes, e as revisões dos cartões também entram na previsão de término                                   | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 30  | **Estudo dentro do projeto**: a página do projeto mostra o próximo módulo, os cartões para revisar, as notas e os quizzes, e a tarefa de estudo abre direto o modo de estudo do módulo. Na Academia, a trilha mostra o prazo e o ritmo do projeto                                                        | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 31  | **Projeto de estudo pelo Claude (MCP)**: criar o projeto já com a trilha ligada, e a consulta de um mostrar o outro                                                                                                                                                                                      | Funcional |    ➖     |    ➖    |   ✅    | ⬜  |

> **Regras dos itens 26 a 31:**
>
> - Trilha sem projeto e projeto sem trilha continuam valendo: nada vira obrigatório, e projeto que não é de estudo não muda em nada.
> - A trilha criada pelo planejamento começa com as chaves de privacidade do item 15, e a pessoa as vê antes de confirmar.
> - Apagar o projeto não apaga a trilha: ela volta a ser uma trilha solta.
>
> **Decidido em 01/01/2027:**
>
> 1. Cada capítulo é uma tarefa e um módulo ligados. A tarefa continua no mural e no "Meu dia".
> 2. A pergunta é uma só: a pessoa vê a trilha que vai nascer (módulos, horas por semana e chaves de privacidade) e, ao confirmar, ela é criada.
> 3. As sessões antigas, registradas à mão, ficam no projeto. A Academia soma o tempo delas ao mostrar a trilha, sem copiar.
>
> **Como ficou (itens 26 a 29):** a pergunta e a trilha ficam na Visão Geral do projeto. Com WBS, o módulo é o pacote, e conclui quando a última
> tarefa dele conclui. A tarefa com passo aberto no checklist não conclui pela Academia, e a mensagem diz qual é. Hábitos, tarefas que se repetem
> e as arquivadas não viram módulo. O item 19 já tem a parte das tarefas de um projeto; falta criar a trilha pelo sumário.
>
> **Como ficou (itens 30 e 31):** a página do projeto leva ao próximo módulo, aos cartões, aos quizzes e às anotações, e a tarefa ligada a um
> módulo ganha o botão "Estudar este módulo". O "Iniciar foco" da tarefa não muda. Pelo Claude, `criar_projeto` aceita os capítulos e as horas por
> semana e cria a trilha junto, com as chaves de privacidade na resposta; `listar_projetos` mostra a trilha e `ver_trilha` mostra o projeto. Mudança
> feita depois no plano entra na trilha pelo "Conferir", no app. Num projeto que já existe, `ligar_estudo` faz o mesmo: aproveita as tarefas com
> nome de capítulo, cria as outras e deixa fora da trilha o que não é capítulo. Na EAP, excluir todos os pacotes agora pode ser salvo.

---

## 🏋️ Fase 19 - Treino e Alimentação

> **Objetivo:** Fazer a comida e o treino planejados acontecerem de verdade. A fase começa pela logística (o que comer, onde,
> quando comprar e cozinhar), soma a contagem de calorias, macros e micronutrientes, e organiza o treino em macro, meso e
> microciclos.
>
> **Lugares na cidade:** Cozinha da casa, Mercado e Campo de Treino.

### Perfil e metas

> As metas são da pessoa ou do profissional que a acompanha. O app calcula e organiza; não receita dieta nem treino.

| #   | Requisito                                                                                                                                          | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 1   | Perfil: objetivo, alergias, restrições, alimentos que não gosta, equipamento disponível e dias possíveis de treino                                 | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 2   | Metas de calorias e macros digitadas pela pessoa ou pelo nutricionista, em **faixas** e com data de início. O app não cria nem reduz metas sozinho | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 3   | Metas diferentes para dia de treino e de descanso, opcionais                                                                                       | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 4   | Modo sem números: usar cardápio, compras e treino sem ver calorias nem peso                                                                        | Usabilidade |    ✅     |    ✅    |   ✅    | ⬜  |

### Logística das refeições (Cozinha e Mercado)

> Vem antes da contagem: é o que decide se a refeição vai acontecer.

| #   | Requisito                                                                                                                                   | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 5   | **Cardápio da semana** montado sobre a Rotina Invisível: em cada refeição, onde a pessoa vai estar, quanto tempo tem e se há como esquentar | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 6   | **Plano B por refeição**: opção rápida, pronta ou de rua para quando o dia mudar, trocada com 1 toque                                       | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 7   | Receitas com ingredientes, porções, tempo, custo aproximado, validade e se podem ser congeladas ou levadas                                  | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 8   | **Lista de compras** gerada do cardápio, somada por ingrediente, separada por setor e já sem o que há na despensa                           | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 9   | Despensa simples: o que tem, o que está acabando e o que vence logo, com receitas que usam esses itens                                      | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 10  | **Dia de cozinhar**: sequência de preparo do lote, porções para geladeira e congelador, e bloco reservado na rotina                         | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 11  | Lembretes de logística na véspera: descongelar, separar a marmita, comprar o que falta                                                      | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 12  | Repetir a semana anterior ou um cardápio salvo, mudando só o necessário                                                                     | Usabilidade |    ✅     |    ✅    |   ✅    | ⬜  |

### Registro e nutrição

| #   | Requisito                                                                                                             | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 13  | **Registro em 1 toque** quando a pessoa come o planejado; ajuste rápido de porção e de troca                          | Usabilidade   |    ✅     |    ✅    |   ✅    | ⬜  |
| 14  | Base de alimentos brasileira (avaliar TACO e TBCA), com medidas caseiras. Conferir a licença de uso antes de importar | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 15  | Código de barras (avaliar Open Food Facts), com correção manual e indicação da origem do dado                         | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 16  | Registro por texto livre ("2 ovos e pão"), interpretado pela IA e **sempre confirmado** antes de salvar. Opcional     | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 17  | Calorias, proteínas, carboidratos, gorduras e fibras do dia contra a faixa, separando planejado e comido              | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 18  | Micronutrientes pela **média da semana**, com aviso de quanto do registro tem dado confiável. Não apontar deficiência | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 19  | Dia sem registro aparece como "sem dado", nunca como zero nem como falha                                              | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Treino em ciclos (Campo de Treino)

> A Fase 15 periodiza o **trabalho mental**. O motor de ciclos é o mesmo; nomes e telas são separados.

| #   | Requisito                                                                                                                                           | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 20  | **Macrociclo**: objetivo e data-alvo, dividido em mesociclos com foco próprio (ex.: força, hipertrofia, base aeróbica)                              | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 21  | **Mesociclo**: semanas com volume e intensidade planejados, incluindo semana leve                                                                   | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 22  | **Microciclo**: a semana real, com sessões encaixadas na rotina e remarcação que respeita a recuperação                                             | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 23  | Catálogo de exercícios com grupo muscular, equipamento, observações e substitutos                                                                   | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 24  | **Tela da sessão** para usar na academia: séries, repetições, carga, RPE ou repetições em reserva, descanso e a última marca. Funciona sem internet | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 25  | Sugestão de progressão com regra visível (ex.: subir a carga ao bater todas as repetições), que a pessoa aceita ou não                              | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 26  | Volume semanal por grupo muscular, recordes e evolução por exercício                                                                                | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 27  | Cardio com duração, distância e zona, usando os dados da Fit3 quando houver (Fase 17)                                                               | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 28  | Registro de dor ou desconforto: sugere trocar ou parar o exercício e procurar um profissional se persistir. Não diagnostica                         | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Integração e cuidado

| #   | Requisito                                                                                                                                                  | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 29  | Treino ocupa capacidade e Energia do dia (Fase 14); treino pesado reduz o trabalho sugerido e evita foco profundo logo depois                              | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 30  | O cardápio acompanha o ciclo: mais preparo antes de semanas pesadas e refeição prevista perto do treino                                                    | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 31  | Refeição planejada e feita alimenta o pilar Alimentação da Durabilidade pela **regularidade**, nunca por quantidade de calorias                            | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 32  | **XP só por planejar, preparar e treinar conforme o plano**, com descanso valendo como parte dele. Nada de XP por comer menos, treinar além ou perder peso | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 33  | Sem perda de HP, sequência quebrada ou mensagem de culpa por sair do cardápio ou faltar ao treino                                                          | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 34  | Revisão da semana em 5 minutos: o que atrapalhou (planejar, comprar, cozinhar ou manter fora de casa) e 1 ajuste para a próxima                            | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 35  | Medidas corporais opcionais, mostradas como tendência, com lembrete desligado por padrão                                                                   | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 36  | Dados de saúde fora da IA por padrão, com exportação e exclusão completas                                                                                  | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

> **Partes sugeridas:** 1) logística (itens 1 e 5 a 12); 2) sessão e ciclos de treino (20 a 28); 3) registro e nutrição (2 a
> 4 e 13 a 19); 4) integração e revisão (29 a 36). Os cuidados dos itens 32, 33 e 36 valem desde a primeira parte.

> **Em aberto:** o que mais falha hoje: planejar, comprar, cozinhar ou manter fora de casa. A resposta define o que vem primeiro na
> parte 1.
>
> **Depende de:** Fases 14 (Energia), 15 (motor de ciclos, itens 22 a 26) e 17 (celular e Fit3).

---

## 💌 Fase 20 - Relacionamentos

> **Objetivo:** Ajudar a **lembrar e agir** com quem importa, principalmente o par: guardar o que ela conta, chegar às
> datas com calma, cuidar no dia a dia e proteger tempo para os dois. O app não mede a relação nem fala por ninguém.
>
> **Uso individual:** só o dono do app usa. Não há conta, convite nem sincronização com outra pessoa.
>
> **Lugar na cidade:** o quarto da casa do herói, com um diário trancado.

### Mapa da pessoa

| #   | Requisito                                                                                                                                                                              | Tipo        | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :-------: | :------: | :-----: | :-: |
| 1   | Página do par com gostos, desgostos, tamanhos, alergias, lugares, sonhos, preocupações e como gosta de ser apoiada                                                                     | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 2   | Cada nota guarda data e origem: **ela contou**, **eu percebi** ou **é palpite**. Palpite fica marcado até ser confirmado                                                               | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 3   | Nota antiga de gosto ou tamanho pede revisão de vez em quando, sem apagar o histórico                                                                                                  | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 4   | Busca por texto e categoria, com o essencial (tamanhos, alergias, preferidos) visível de imediato                                                                                      | Usabilidade |    ✅     |    ✅    |   ✅    | ⬜  |
| 5   | **Quem é quem**: família e amigos dela, com nome, parentesco e último assunto, para consultar antes de um encontro                                                                     | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |
| 6   | **Objetivos dela**: o que ela quer, por que importa, próximo marco e como ela quer ser apoiada. O marco vira fio aberto. Sem barra de progresso nem cobrança, porque o objetivo é dela | Funcional   |    ✅     |    ✅    |   ✅    | ⬜  |

### Captura rápida e fios abertos

| #   | Requisito                                                                                                                                                                   | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 7   | **Captura em até 5 segundos**, por texto ou voz, pelo celular e pela captura que já existe. A categoria pode ficar para depois                                              | Usabilidade   |    ✅     |    ✅    |   ✅    | ⬜  |
| 8   | Caixa de notas a organizar, com sugestão de categoria por regras locais                                                                                                     | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 9   | **Fios abertos**: algo que ela vai viver (prova, consulta, viagem) com data, lembrando a pessoa de perguntar como foi                                                       | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 10  | **Boas notícias** são um tipo de fio aberto: dias depois da conversa, lembrar de perguntar como seguiu ou de comemorar. Ficam guardadas para um dia em que ela duvide de si | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 11  | "Para a próxima conversa": lista curta de perguntas e assuntos, consultada antes de se verem                                                                                | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 12  | O app nunca escreve nem envia mensagem para ela: só lembra                                                                                                                  | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Cuidado no dia a dia

| #   | Requisito                                                                                                                                                                                                                                           | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 13  | **Ajuda discreta**: antes de um período pesado dela, perguntar "o que você pode tirar do caminho dela?", com ideias já usadas. A escolhida vira bloco na agenda e, no fim, a pessoa marca se ajudou. Não decide por ela nem esconde algo importante | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 14  | **Gratidão específica**: anotar o que ela fez. A reflexão da semana mostra as notas e pergunta se já houve agradecimento, sem sugerir frase pronta                                                                                                  | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Datas e presentes

| #   | Requisito                                                                                                                                         | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 15  | Datas importantes com avisos escalonados (padrão: 3 semanas, 1 semana e véspera), configuráveis                                                   | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 16  | Banco de ideias de presente ligado à nota de origem, com preço, link, prazo de entrega e orçamento                                                | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 17  | **"Ela pediu"**: pedido claro dela aparece no topo, à frente das ideias da pessoa e da IA                                                         | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 18  | **Presente-experiência** como tipo próprio, com data combinada, reserva e validade                                                                | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 19  | Planejar o presente: quando comprar, embrulhar e entregar, com aviso antes de o prazo de entrega estourar                                         | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 20  | Histórico do que já foi dado e como ela reagiu, para não repetir                                                                                  | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 21  | **Mimo fora de data**: sugestão ocasional tirada das notas. Pode ser desligada, não tem frequência fixa e não mostra há quanto tempo foi o último | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Encontros, rituais e tempo

| #   | Requisito                                                                                                                                            | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 22  | Banco de encontros com custo, duração, clima, energia necessária e "já fizemos / quero repetir"                                                      | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 23  | Filtro **"algo novo juntos"**, para atividades que os dois nunca fizeram                                                                             | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 24  | Sugerir encontros que cabem no dia, no orçamento e na Energia, com reserva e deslocamento lembrados                                                  | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 25  | **Tempo protegido**: encontros e rituais (jantar sem celular, passeio de domingo) viram blocos da rotina que o planejamento não ocupa                | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 26  | Durante o tempo protegido, o Guardião cobre os sites e apps de distração, e os avisos do app esperam acabar                                          | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 27  | **Aviso antes de faltar tempo**: se a semana que vem está lotada e sem nada reservado, sugerir reservar um horário. Fala da agenda, nunca da relação | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Diário e reflexão

| #   | Requisito                                                                                                                                                                                                                                                                      | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | :-------: | :------: | :-----: | :-: |
| 28  | **Diário de momentos**: texto, foto e data, com linha do tempo e exportação em álbum                                                                                                                                                                                           | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 29  | Reflexão semanal opcional, de uns 3 minutos: o que foi bom, o que ela comentou que merece atenção e o que quero dizer a ela                                                                                                                                                    | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 30  | **Meu lado**: o que sinto, do que preciso e o que quero conversar. Não é lista de defeitos dela                                                                                                                                                                                | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 31  | **Depois de uma briga: visão de fora**. Exercício de uns 7 minutos, oferecido só depois de esfriar: os fatos; como alguém que quer o bem dos dois contaria a história; o que pode atrapalhar pensar assim na próxima vez; o que quero perguntar a ela. Sem placar nem veredito | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 32  | **Combinados**: o que os dois acertaram, com data para rever. A revisão pergunta se funciona, precisa mudar ou não faz mais sentido, sem contar falhas                                                                                                                         | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 33  | Se um registro falar de medo, ameaça, controle ou violência, o app não sugere "agradar mais": mostra como buscar ajuda, sem avisar ninguém por conta própria                                                                                                                   | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Família e amigos

| #   | Requisito                                                                                                                                            | Tipo      | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | :-------: | :------: | :-----: | :-: |
| 34  | Versão leve para outras pessoas: notas, datas, presentes e fios abertos                                                                              | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 35  | **"Pensei em você"**: sugestão de mandar um oi, no intervalo escolhido por pessoa e, se houver, com o último assunto. Sem contador de atraso à vista | Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### IA para pesquisar e sugerir

> A IA procura e organiza; quem escolhe, escreve e decide é a pessoa.

| #   | Requisito                                                                                                                                                                                                      | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 36  | **Pesquisa sob pedido**: encontros, roteiros, presentes, preços e reservas. Traz poucas opções reais, com link, data da consulta e o motivo ligado a uma nota                                                  | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 37  | **Só o mínimo, com prévia**: antes de enviar, mostrar o texto exato (ex.: "gosta de peônias, até R$ 150, sábado à tarde"). Sem nome, contato, saúde, brigas ou "Meu lado"                                      | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 38  | Tudo funciona com a IA desligada, e as opções dela ficam marcadas como sugestão, nunca como gosto confirmado                                                                                                   | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 39  | **A IA não julga nem escreve**: não diz quem tem razão, não analisa brigas, não avalia a relação e não redige mensagens, cartas ou desculpas. Pedido desse tipo recebe perguntas para pensar, prontas e sem IA | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

### Privacidade e limites

> A outra pessoa não vai saber o que está anotado. O critério é: eu ficaria tranquilo se ela lesse?

| #   | Requisito                                                                                                                                                                          | Tipo          | Protótipo | Frontend | Backend | QA  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | :-------: | :------: | :-----: | :-: |
| 40  | **Diário trancado**: senha ou biometria para abrir, bloqueio automático e conteúdo cifrado no banco                                                                                | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 41  | Notificação discreta por padrão ("você tem um lembrete"), sem nome nem conteúdo, também no relógio                                                                                 | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 42  | **Fora da IA por padrão**: nada desta área vai para outros prompts, chat do projeto, busca geral, embeddings da Fase 16 ou logs. A única saída é a pesquisa sob pedido, com prévia | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 43  | Sem rastreio: nada de localização, ciclo menstrual, monitoramento de humor ou redes sociais, nem importação de conversas                                                           | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 44  | **Fora do jogo**: sem XP, moedas, sequência, nota, meta de carinho ou contagem de dias desde o último presente                                                                     | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |
| 45  | Exportar e apagar tudo de uma pessoa de uma vez, inclusive fotos e lembretes. "Pausar" esconde a área e silencia avisos sem apagar                                                 | Funcional     |    ✅     |    ✅    |   ✅    | ⬜  |
| 46  | O resto do app só recebe o horário ocupado ("reservado"), sem o motivo                                                                                                             | Não Funcional |    ✅     |    ✅    |   ✅    | ⬜  |

> **Partes sugeridas:**
>
> 1. Mapa, captura, fios abertos, cuidado no dia a dia, datas e presentes (1 a 21).
> 2. Encontros, tempo protegido, diário de momentos e pesquisa com IA (22 a 28 e 36 a 39).
> 3. Reflexões, combinados, família e amigos (29 a 35). A pergunta de gratidão (item 14) entra na reflexão aqui; anotar já funciona na parte 1.
>
> **A privacidade (40 a 46) vem junto com a primeira parte**, antes de existir qualquer nota real no banco. O item 33 vale desde o primeiro
> texto livre.

### De onde vieram as ideias

| Ideia                              | Base                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boas notícias (item 10)            | [Resposta entusiasmada a boas notícias e satisfação do casal, APA, 2007](https://www.apa.org/monitor/jan07/satisfaction)                                                                                                                                                              |
| Ajuda discreta (item 13)           | [Apoio visível e invisível no dia a dia, 322 casais](https://pmc.ncbi.nlm.nih.gov/articles/PMC6205907)                                                                                                                                                                                |
| "Ela pediu" e presente-experiência | [Preferência por presentes pedidos, Greater Good](https://greatergood.berkeley.edu/article/item/how_psychology_can_help_you_choose_a_great_gift) e [presentes-experiência, Wharton](https://knowledge.wharton.upenn.edu/article/the-science-of-gifting-how-to-pick-a-better-present/) |
| Algo novo juntos                   | [Atividades novas a dois, Aron e colegas, 2000](https://pubmed.ncbi.nlm.nih.gov/10707334/)                                                                                                                                                                                            |
| Visão de fora (item 31)            | [Exercício de escrita com 120 casais, Finkel e colegas, 2013](https://journals.sagepub.com/doi/abs/10.1177/0956797612474938). Lá os dois escreviam; aqui é só um, então o efeito pode ser menor                                                                                       |
| "Pensei em você" (item 35)         | [Subestimamos o quanto um contato é bem recebido, Liu e colegas, 2022](https://pubmed.ncbi.nlm.nih.gov/35816566/)                                                                                                                                                                     |
| A IA não julga (item 39)           | [IA bajuladora e menos disposição para reparar conflitos, Stanford, 2026](https://news.stanford.edu/stories/2026/03/ai-advice-sycophantic-models-research)                                                                                                                            |
| A IA não escreve (itens 12 e 39)   | [Uso de IA em mensagens pessoais visto como menos cuidado, Universidade de Kent](https://www.kent.ac.uk/news/cyber-security-digital-technology-and-communication/37611/using-ai-for-love-letters-can-backfire-new-study-finds)                                                        |

**Ficaram de fora, por decisão de 22/12/2026:** o lembrete "ouvir ou ajudar?" (pouca aplicação no dia a dia), a divisão da carga
invisível da casa, o teste de linguagem do amor e o espaço compartilhado a dois.

> **Em aberto:** o que mais acontece: esquecer o que ela comentou, faltar ideia ou faltar tempo. Se for tempo, os itens
> 25 a 27 sobem para a parte 1.
>
> **Depende de:** Fases 13 (Guardião), 14 (Energia) e 17 (celular). Não depende da Fase 19: as duas podem trocar de ordem.

---

## 📅 Histórico de Atualizações

| Data       | Descrição                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 02/01/2027 | AV63 (a história da cartógrafa em cinco conversas e os comentários sobre a campanha), ver [ADR-053](adr/053-beloved-campaign-character.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 02/01/2027 | Busca do app (Fase 17B, item 17): passa a achar trilhas, módulos, compromissos e vencimentos. Pessoas ficam de fora, porque os nomes são cifrados no Diário Trancado.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 02/01/2027 | Fase 18, itens 16 e 17 no código (falta QA): a nota aponta para a trilha e o módulo, e de uma nota ou de um trecho saem cartões para a revisão, com prévia. A IA só lê a nota com a chave "Usar as minhas notas" da trilha, e nunca a particular ([ADR-050](adr/050-academy-study-tracks-and-tutors.md)).                                                                                                                                                                                                                                                                                                                              |
| 01/01/2027 | Fase 18, itens 30 e 31 no código (falta QA): o estudo dentro da página do projeto e da tarefa, e o projeto de estudo criado pelo Claude já com a trilha ([ADR-050](adr/050-academy-study-tracks-and-tutors.md), [ADR-040](adr/040-outside-keys.md)).                                                                                                                                                                                                                                                                                                                                                                                   |
| 01/01/2027 | AV62: a cartógrafa entra e sai da trilha andando, em vez de aparecer no ar, ver [ADR-053](adr/053-beloved-campaign-character.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 01/01/2027 | AV62 (a cartógrafa na trilha, no mapa e no fim da campanha), ver [ADR-053](adr/053-beloved-campaign-character.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 01/01/2027 | Fase 18, itens 26 a 29 no código (falta QA): o projeto de estudo. O projeto reconhece que é de estudo, mostra a trilha antes de criá-la e a mantém igual ao plano; concluir, reabrir e estudar valem nos dois lados ([ADR-050](adr/050-academy-study-tracks-and-tutors.md)).                                                                                                                                                                                                                                                                                                                                                           |
| 01/01/2027 | Fase 18 ganha os itens 16 a 31: estudar a partir das próprias notas e de livros (nota ligada ao módulo, flashcards das notas, recitação, revisão espaçada e ritmo do livro) e o projeto de estudo, com a Academia dentro dele. O item 25, estudo pelo Claude, está no código ([ADR-040](adr/040-outside-keys.md)).                                                                                                                                                                                                                                                                                                                     |
| 01/01/2027 | AV61 (personagem querido na campanha), ver [ADR-053](adr/053-beloved-campaign-character.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 01/01/2027 | Fase 17B, itens 16 e 18 no código (falta QA): a nota aponta para projeto, tarefa e outra nota, cada um mostra as notas ligadas, e um trecho vira tarefa com 1 toque ([ADR-039](adr/039-notes.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 01/01/2027 | Fase 17B, item 3 no código (falta QA no celular): o compromisso ganhou aviso antes da hora, repetição (inclusive "toda primeira segunda" e "a cada 15 dias"), lugar e anotação.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 29/12/2026 | Fase 17, item 32 no código (falta QA com a Fit3): o app Android lê os batimentos e mostra quantas leituras chegaram hoje; pede um APK novo ([ADR-049](adr/049-sleep-and-steps-from-health-connect.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 29/12/2026 | Fase 17, item 26 no código (falta QA com a Fit3): a pulseira confere a caminhada e o suspiro ([ADR-049](adr/049-sleep-and-steps-from-health-connect.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 29/12/2026 | Fase 17: itens 23, 25, 27 e 28 adiados (a Fit3 não entrega HRV nem estresse); a fase passa a ter 38 itens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 29/12/2026 | Fase 17: itens 20 (distribuição por lojas) e 33 (app no relógio) adiados; a fase passa a ter 42 itens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 29/12/2026 | Fase 17, item 29 no código (falta QA no celular): escolher sono e passos, e apagar o sono que a pulseira enviou ([ADR-049](adr/049-sleep-and-steps-from-health-connect.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 29/12/2026 | Fase 17, item 21: QA aprovado (testado pelo usuário).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 29/12/2026 | Fase 17, item 21 no código (falta QA em dois aparelhos): o foco ou a pausa que corre em um aparelho aparece em uma linha nos outros ([ADR-041](adr/041-notices-with-the-app-closed.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 29/12/2026 | Fase 17A (14/15 · 93% no código, falta QA em aparelho real/Intel HD 520): Portão aberto no catálogo (`useRoomNav.ts` → `/chronicles`, sem duplicar na `GuildRoomNav`) e no mapa `/city`; botão global `Mapa` (`CityMapAccess`) oculto no Modo Foco e em `/city`, realocado acima da `PhoneBar` no celular para não cobrir controles de topo; arte da Praça convertida para WebP responsivo (`73 KB` desktop / `31 KB` mobile, de `1,5 MB` PNG); marcos `Guilda` (clicável), `Portão · Crônicas` e habitantes alinhados à ilustração; resumo de `REQUISITOS.md` sincronizado.                                                           |
| 28/12/2026 | Fase 17, item 21 (parcial): o pomodoro reenviado não soma duas vezes, e o app, ao voltar para a frente depois de um silêncio, reabre os avisos ao vivo e busca o que mudou em outro aparelho.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 28/12/2026 | Fase 16 fechada no código (27/27, falta QA com uso real): item 16 concluído com função de recompensa configurável por _feature flags_ e pesos ajustáveis (`explicitFeedback`, `completedSameDay`, `postponedAgain` e `ignoredSuggestion`, com padrão conservador), captura passiva via `StartHelpOutcomeListener` (`task.completed` e `task.postponed`), rota `PATCH /mirror/start-help/reward` e controles transparentes na Evolução e em Configurações → Cognitivo ([ADR-048](adr/048-configurable-learning-reward-flags.md)).                                                                                                       |
| 28/12/2026 | Fase 16 (memória) e Fase 17B, item 19 (21/24 no código · 88%): notas livres não particulares passaram a entrar na memória semântica/BM25 da conversa de projetos via `NoteChangedEvent` (`noteDraft`, `MemoryService`, `MemorySettings` e fonte `Nota de ...` no chat), com remoção imediata ao marcar como particular ou apagar (mesmo com a memória desligada) e rechecagem antes do embedding e da busca ([ADR-035](adr/035-memory-of-what-was-done.md), [ADR-039](adr/039-notes.md)).                                                                                                                                              |
| 28/12/2026 | Fase 16, itens 18 e 21 (26/27 no código · 96%, falta item 16 e QA): nivelamento dinâmico para Flow (`flow_feedback` + RPE + fricção recente, com empurrão leve e desligável `flow-leveling` no Plano do dia), correção rápida `"Foi fácil / Na medida / Foi difícil"` ao concluir tarefa (`FlowFeedbackBar`) e painel de auditoria com sinais e reset seguro (`FlowLevelingPanel`, [ADR-047](adr/047-dynamic-flow-leveling-and-audit.md)).                                                                                                                                                                                             |
| 28/12/2026 | Fase 15B fechada no código (20/20, falta QA com uso real; Fase 15 em 29/30 / 97%): item 22 concluído com periodização de semanas (`leve/deload`, `média` e `pesada`, preset de ondas e edição semana a semana), dias de recuperação deliberada (fixos e toggle pontual em `POST /mirror/plan/recovery-day` com capacidade 50% e `lightDay: 'recovery'`), sugestão de duração de Bloco Maker (60/90/120 min) e atalho direto para as Quests de Recuperação da Fase 14 ([ADR-046](adr/046-work-periodization-and-recovery-days.md)).                                                                                                     |
| 28/12/2026 | Fase 13 fechada (21/21, 100%) e [ADR-019](adr/019-os-guardian-friendly-default-and-opt-in-executioner.md) aceita: QA manual no Windows concluído, incluindo partida ao vivo com Riot Vanguard (`vgk` + `vgc`) sem conflitos, bloqueio duro em contrato (minimizar e `WM_CLOSE`), lista fixa protegida, saída antecipada, escalada no dia (`aviso → bloqueio suave → bloqueio duro`), emergência e antiburla transparente ao encerrar o cliente.                                                                                                                                                                                        |
| 28/12/2026 | Fase 13, itens 13 e 15 (21/21 no código, falta QA no Windows): contrato de foco passou a fazer bloqueio duro sem "deixar passar" na extensão e no cliente desktop (com opção entre minimizar e pedido normal de fechamento `WM_CLOSE`, nunca `TerminateProcess`), e escalada no dia opt-in por categoria (`aviso → bloqueio suave → bloqueio duro`) com emergência e reset na virada do dia local, além dos testes automatizados dos itens 12 a 19 (ADR-019).                                                                                                                                                                          |
| 28/12/2026 | Fase 17, itens 17 e 19 (PR #175): o iPhone saiu do escopo; primeiro APK do app Android, em `Mobile/`, com Capacitor e avisos Firebase ([ADR-043](adr/043-android-app.md), [ADR-044](adr/044-android-notices.md)).                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 28/12/2026 | Sincronização de `REQUISITOS.md`: resumo do progresso alinhado com as tabelas (Fase 0 `15/15`, Fases 4, 5 e 10 com totais aplicáveis no Backend, Fases 10 e 11 marcadas com `✅` e `🟢 100%`, Fase 6 extensão `26/26`, Fase 13 `Falta QA`, Fase 14 `Falta QA` e Fase 17B `20/24` / `83%` na tabela e no resumo) e links dos checklists das Fases 13 a 16 apontados para [PENDENCIAS-QA-FASES-13-A-16.md](PENDENCIAS-QA-FASES-13-A-16.md).                                                                                                                                                                                              |
| 28/12/2026 | Fase 10 (Blocos 1 a 3, PRs #168, #169 e #171): Bardo e Mestre passaram a validar JSON com `generateValidated` e log de alerta; Aventura ganhou cenas de convívio da Nara (`AV28`) e indícios em Grolm e Morga (`AV26`); validação real com `gemma-4-31b-it` (Bardo, Mestre e geração de inimigo), reserva local (`MENTOR_AI_ENABLED=false`), `GITHUB_WEBHOOK_SECRET` e VAPID configurados no local, atribuição da paleta ENDESGA 32 e revisão de Dependabot. Ver [FASE-10-PENDENCIAS.md](FASE-10-PENDENCIAS.md).                                                                                                                       |
| 28/12/2026 | Fase 6 (extensão), Etapa 2 (`RF23` a `RF26`, PR #170): YouTube por canal opt-in (canais de recompensa, canais de estudo e proteção de Home, Shorts e recomendados), levando a extensão a 26/26 no código, faltando QA.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 28/12/2026 | Fase 17, itens 22 e 24 no código (falta QA no aparelho): o app Android lê sono e passos do Health Connect, o sono preenche o check-in e o pilar Sono com origem `health`, e os passos ficam só no celular ([ADR-049](adr/049-sleep-and-steps-from-health-connect.md)).                                                                                                                                                                                                                                                                                                                                                                 |
| 27/12/2026 | Interface mobile (PRs #158, #160, #161, #163 e #166): redesign heráldico das telas no celular (Saguão, Mural com deslize/ações rápidas, Agenda, Novo Contrato com abas, Projetos, Crônicas, Evolução e Taverna).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 27/12/2026 | Fase 17B, item 17: notas fixadas e com etiquetas, filtro por etiqueta e notas na busca do app ([ADR-039](adr/039-notes.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 27/12/2026 | Projetos no celular: a lista diz quanto falta para o prazo, o livro abre num índice com as etapas em três grupos, e as etapas foram refeitas para uma folha só (um assunto por vez; as dependências viram passos em lista).                                                                                                                                                                                                                                                                                                                                                                                                            |
| 27/12/2026 | Fase 17, itens 11 e 14 (parcial): [auditoria no celular simulado](FASE-17-AUDITORIA-MOBILE.md), com matriz e pendências; corrigidos os alertas de risco que não eram criados com mais de 12 h livres, alvos de toque e textos cortados, e o combate começa simplificado em celular fraco. Faltam iPhone, aparelho real e a meta de carregamento do Saguão.                                                                                                                                                                                                                                                                             |
| 27/12/2026 | Meu dia no celular: rotina, compromissos, âncoras e janelas numa linha do tempo só, em ordem de hora; a janela vazia ocupa uma linha e acende quando há uma missão escolhida; o resumo do tempo livre ganhou uma barra; e as telas sem missão, sem rotina ou sem conexão passaram a dizer o que falta. A linha ganhou sinetes e o fio do "agora", e as missões sem horário viraram contratos com o selo de prioridade.                                                                                                                                                                                                                 |
| 27/12/2026 | Torre de Vigília: a gaveta virou uma folha com seis assuntos, um por vez, cada um dizendo como está ([ADR-038](adr/038-rooms-by-purpose.md)). As descrições das habilidades do herói passaram a ser em linguagem simples.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 26/12/2026 | Ficha do herói: de 9 abas para 5 (Hoje, Vitais, Jornada, Herói e Alertas), num tamanho só e sem rolagem no computador ([ADR-038](adr/038-rooms-by-purpose.md)). O que valia para todas foi para junto do retrato, e o que estava repetido virou um lugar só.                                                                                                                                                                                                                                                                                                                                                                           |
| 27/12/2026 | Fase 17, item 31: os avisos ganharam botões ("Concluí", "Mais 10 min" e "Pausar"). Faltam o teste na Fit3 e o widget, que depende do app nativo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 26/12/2026 | Fase 17, itens 16 e 30: o fim do foco e da pausa, a pausa do foco longo, as âncoras e os avisos da Vigília e do Guardião chegam com o app fechado ([ADR-041](adr/041-notices-with-the-app-closed.md)). Falta conferir no celular com a Fit3.                                                                                                                                                                                                                                                                                                                                                                                           |
| 26/12/2026 | Fase 17: app no ar em casa, com login e HTTPS. A tabela passou a mostrar os 25 itens que estão no código e os 10 com QA feito, e a [ADR-025](adr/025-single-owner-session.md) foi aceita.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 25/12/2026 | Fase 9, item 26: o texto acompanha a tela. Parking lot e arquivar viraram um destino só, “Um dia”, que também vale para a pendência sem escolha.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 25/12/2026 | Fase 17B: o item 12, Google Agenda, saiu porque ele não é usado. Os números dos outros itens não mudam.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 25/12/2026 | Fase 17B, itens 25 e parte do 13: chaves de fora ([ADR-040](adr/040-outside-keys.md)). O Claude consulta e cria, sem apagar, e só lê notas se a pessoa ligar. Ctrl+Alt+D no Windows anota na Descarga. Compartilhar do celular e voz esperam a hospedagem.                                                                                                                                                                                                                                                                                                                                                                             |
| 25/12/2026 | Fase 17B: notas na Biblioteca ([ADR-039](adr/039-notes.md)). O item 14, importar do outro app, saiu: as notas de lá já não são usadas. Os números dos outros itens não mudam.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 25/12/2026 | Fase 2, checklist, item 5: a conclusão com passo aberto volta a ser recusada por qualquer caminho (mural, calendário, foco, lembrete, saguão e sugestões de progresso). O servidor tinha deixado de conferir em 29/05/2026. Hábitos continuam sem essa exigência.                                                                                                                                                                                                                                                                                                                                                                      |
| 24/12/2026 | Fase 16: tarefas e projetos ligados na conversa do projeto (item 25, [ADR-037](adr/037-linked-context.md)). O item trocou o Knowledge Graph por ligações lidas do que já está registrado, e a narrativa do jogo ficou de fora.                                                                                                                                                                                                                                                                                                                                                                                                         |
| 24/12/2026 | Fase 16: plano da noite (itens 1, 2, 5, 23, 26 e 27, [ADR-036](adr/036-night-plan.md)), que sugere até 3 focos e só muda o dia se a pessoa aceitar. O item 1 trocou o agente ReAct por uma regra fixa.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 24/12/2026 | Fase 16: memória na conversa do projeto (itens 8 a 13, [ADR-035](adr/035-memory-of-what-was-done.md)), com as tarefas concluídas e a Descarga, desligada até a pessoa ligar. A busca roda no Backend, sem o Atlas Vector Search.                                                                                                                                                                                                                                                                                                                                                                                                       |
| 24/12/2026 | Fase 16 começou: base segura (itens 3, 4, 6, 7, 22 e 24, [ADR-033](adr/033-background-jobs-and-app-changes.md)) e o aprendizado de "o que ajuda quando você trava?" (itens 14, 15, 17, 19 e 20, [ADR-034](adr/034-learning-what-helps-to-start.md)).                                                                                                                                                                                                                                                                                                                                                                                   |
| 23/12/2026 | Nova Fase 17B "Organização Pessoal" (26 itens: lembrete com hora, modo ausência, compromissos, notas, áreas, registro com vencimento e simplificação) e seis correções antes da nuvem na Fase 17 (itens 42 a 47), vindas da análise do app comparado com outros de gestão pessoal.                                                                                                                                                                                                                                                                                                                                                     |
| 23/12/2026 | Fase 16: os itens 15, 19 e 20 trocam o serviço de RL em Python por um aprendizado simples dentro do Backend, que começa pela pergunta "o que ajuda quando você trava?". Total inalterado.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 23/12/2026 | Fase 6 conferida nas telas e na velocidade dos níveis (simulação: nível 17 em 6 meses no ritmo regular). Os textos do butim deixaram de prometer prêmio por tarefa de marco, que nenhuma tela cria.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 23/12/2026 | Fase 17: tema dark/light (item 1) retirado. As cenas já são escuras, e a versão testada, com papéis escuros, não agradou.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 23/12/2026 | Recompensas com mais merecimento: o cadastro pergunta se o hábito é para manter ou diminuir e sugere 1 ou 1,25 moeda por minuto (era 0,5), e a Taverna mostra o preço em tarefas e focos. As recompensas já cadastradas não mudam.                                                                                                                                                                                                                                                                                                                                                                                                     |
| 23/12/2026 | Menos perguntas por dia: o humor só na ficha; o esforço dentro do painel de feedback, que abre com o resumo local e só chama a IA por um botão; a nota da sessão só quando ela não terminou com uma tarefa concluída; a Vigília não pergunta enquanto o Guardião observa. Corrigido: o debrief da Execução Guiada é guardado, o próximo passo do Bloco Maker volta ao retomar a tarefa e aparece no diário, e as regras de energia baixa valem também para a ficha.                                                                                                                                                                    |
| 23/12/2026 | Item 22: o butim da missão ganhou interruptor próprio, ligado por padrão (mapa de motivação, versão 3).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 23/12/2026 | Dias ruins: uma oferta de ajuda por vez, com ordem única entre vitais, Survival, vitórias pequenas, semana leve, dívida e recomeço.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 23/12/2026 | O butim da missão deixou de dar moedas: o prêmio é um item do herói ou XP (regras, versão 2). O que já foi ganho não muda.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 23/12/2026 | Revisão da Fase 6 (itens 4, 8, 10, 13, 19, 20 e 21): tarefa guardada ou de projeto encerrado não tira vida; manutenção e trabalho sem cronômetro confirmado contam como dia com ação; trabalho profundo é contado mesmo com o bônus em 0%, o Bloco Maker vale como foco e a missão fácil de ontem é paga no dia seguinte. O mapa de motivação ganhou as mecânicas das fases seguintes.                                                                                                                                                                                                                                                 |
| 23/12/2026 | Fase 15B: ajuste da semana que não cabe, com até três propostas para aceitar ou ignorar, sem contar como adiamento (item 24, [ADR-032](adr/032-week-adjustments.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 23/12/2026 | Fase 15B: plano de 4 a 8 semanas com um projeto principal, um de apoio e um hábito, criado pela pessoa, com empurrão leve no Plano do dia (itens 23 e 28, [ADR-031](adr/031-cycle-plan.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 23/12/2026 | Fase 15B: semana leve sugerida pela carga e aceita com um toque ([ADR-028](adr/028-light-week-suggestion.md)). É só uma parte do item 22, que continua aberto.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 23/12/2026 | Fase 15B: três perguntas opcionais no lugar do diagnóstico inicial, com o que a pessoa conta ao lado do que o app observa (item 27, [ADR-030](adr/030-self-reported-baseline.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 23/12/2026 | Fase 15B: ajuda para começar a tarefa adiada duas vezes, por um botão na folha do mural, com a pergunta "Ajudou?" (item 18, [ADR-029](adr/029-start-help-on-stuck-tasks.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 23/12/2026 | Fase 6 ganhou a extensão "Recompensas que Abrem as Fontes" (RF1 a RF26): a recompensa resgatada abre por tempo contado uma fonte que o Guardião mantém trancada durante o dia. Etapa 1 com sites e apps inteiros; YouTube por canal na Etapa 2                                                                                                                                                                                                                                                                                                                                                                                         |
| 23/12/2026 | Fase 15B: aviso ao criar tarefa vaga (item 16) e tipo de trabalho herdado do projeto, base da periodização ([ADR-026](adr/026-work-types-from-projects.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 23/12/2026 | Fase 5, itens 4 e 5 (Quick Add) aposentados: a tela já tinha saído em 21/12/2026 e agora saiu o código. Renomear e apagar modelos (item 6) passou para o formulário da tarefa, a IA do Plano do dia ganhou o próprio interruptor nas configurações e "Virar Tarefa", na Caixa de Descarga, cria no Cotidiano                                                                                                                                                                                                                                                                                                                           |
| 23/12/2026 | Fase 15B: diário de treino, conversa ao encerrar o dia, padrões com regra a confirmar, painel de carga, técnicas pessoais e o que o app já sabe (13 itens). O que depende de uma escolha estava em `FASE-15B-PENDENCIAS.md` (consolidado em [PENDENCIAS-QA-FASES-13-A-16.md](PENDENCIAS-QA-FASES-13-A-16.md)).                                                                                                                                                                                                                                                                                                                         |
| 23/12/2026 | Fase 15A no código, em 6 fatias (PRs #79 e #81): vínculos, caixa de confirmação, GitHub, tempo pelo Guardião, rotina e documentos, fusão, aprendizado e regras automáticas. Falta uma semana de uso real e, no item 4, a parte de estudo, que vem com a Fase 18. A 15B ganhou o checklist, com as decisões a tomar antes de cada fatia.                                                                                                                                                                                                                                                                                                |
| 22/12/2026 | Três fases novas: 17A "A Cidade" (15 itens, no lugar do item 2 da Fase 17 e depois dela), 19 "Treino e Alimentação" (36) e 20 "Relacionamentos" (46). A Fase 17 passa a terminar com o release em nuvem e ganhou 8 itens, entre eles o login. A Fase 15 foi dividida em 15A e 15B ([ADR-024](adr/024-progress-suggestions-and-city-places.md)).                                                                                                                                                                                                                                                                                        |
| 21/12/2026 | Base comum das Fases 13 e 14 para as duas andarem em paralelo ([ADR-023](adr/023-hero-vitals-and-shared-contracts.md)): modelo dos quatro vitais, Energia e Mana unificadas no snapshot versão 2, origem das mudanças de Energia e Sanidade em `vital_events`, penalidade única por interrupção e tipos e prioridade das intervenções. O andamento ficava em `FASE-13-CHECKLIST.md` e `FASE-14-CHECKLIST.md` (consolidados em [PENDENCIAS-QA-FASES-13-A-16.md](PENDENCIAS-QA-FASES-13-A-16.md)).                                                                                                                                       |
| 19/12/2026 | Fase 12 fechada (28/28, 100%) em 4 fatias na branch `feat/phase-12`: limite cognitivo 7±2, chunking, painel Zeigarnik, Modo Execução Guiado com `successCriteria`, foco visual 45s, captura de intrusões, placar Deep Work 4h, Pausa Limpa com visão panorâmica, selos de Flow (`Decompor`/`Batch`), Diário & Viés com preferências aprendidas transparentes, Caixa de Descarga global (`Ctrl+Shift+B`), Template WOOP (`cognitive.woop` + regra Se-Então) e Marcos de Recomeço (`/day`). Ver `FASE-12-CHECKLIST.md`.                                                                                                                  |
| 19/12/2026 | Requisitos da Aventura (AV1 a AV60) trazidos para cá como "Fase 10 (extensão) - Aventura", com o andamento: 17 itens da Fatia 1 e das regras gerais estão no código com o roteiro v1; o resto, incluindo a revisão de decisões, mural de contratos e Achados da névoa, está por fazer. O AV51 passou a usar o projeto da tarefa, porque a tarefa não tem tags.                                                                                                                                                                                                                                                                         |
| 19/12/2026 | Fase 15 dividida por estar sobrecarregada (57 itens). Fase 15 virou "Progresso Automático, Espelho Metacognitivo e Treino Pessoal" (30 itens), com o que usa a IA que já existe. Agentes autônomos, RAG, RL, nivelamento e agenda procedural viraram a Fase 16 "IA Autônoma, Memória Semântica e Game Master Adaptativo" (27 itens). Polimento passou de 16 para 17 e Tutores de 17 para 18. O bloco do relógio foi ajustado para a Galaxy Fit3 (notificações + Samsung Health → Health Connect), e a Fase 17 ficou com 33 itens. Status do projeto atualizado para Fases 0 a 11 completas. Decisão do Guardião registrada na ADR-019. |
| 19/12/2026 | Fase 15 ganhou "Progresso automático com o mínimo de interferência" (10 itens, total 57): vínculos de evidência, GitHub, tempo passivo pelo Guardião, documentos, calendário, fusão pelo classificador e caixa de confirmação no "Encerrar o dia". Fase 16 ganhou "Relógio: acompanhamento com 1 toque" (6 itens, total 35): notificações com botões, app para Wear OS e Apple Watch, RPE e check-in no pulso, vibração, modo offline e suporte básico a pulseiras.                                                                                                                                                                    |
| 19/12/2026 | Fase 14 reescrita como "Vitais do Herói" (26 itens): modelo único de HP, Energia, Sanidade e Durabilidade, painel de vitais, Energia do dia manual-first, RPE e recuperação. Energia e Mana viraram uma barra só. A biometria foi para a Fase 16 (29 itens), junto do app nativo. Espelho Metacognitivo e Periodização foram para a Fase 15 (47 itens), fundindo repetições (debriefing 1+35, periodização 33+39, replanejamento 34+42, carga 37+43). O Rested XP deixou de prever penalidade, para não dobrar a da Durabilidade.                                                                                                      |
| 18/12/2026 | Fase 16 virou "Polimento, Segurança e Mobile" (21 itens): auditoria de todas as funcionalidades das Fases 0 a 15 no navegador do celular e no app, telas a partir de 360px, controles por toque, desempenho, PWA, notificações, app nativo Android/iOS, Guardião Mobile (Android e iOS), distribuição e sincronização entre aparelhos. O item 21 da Fase 13 deixou de ser um spike de celular e passou a garantir que os dados do Guardião morem no backend.                                                                                                                                                                           |
| 18/12/2026 | Fase 13 dividida. O Guardião do OS ficou sozinho na Fase 13 (21 itens), com o modo Guardião amigável como padrão e um modo Carrasco opcional (opt-in, por janela de tempo, com atrito para sair e saída de emergência). Agentes autônomos, RAG, RL, diagnóstico/PTI e agenda procedural viraram a nova Fase 15 (31 itens), depois da Fase 14 porque dependem da energia e da fadiga medidas nela. Polimento e Segurança passou de 15 para 16 e Agentes Tutores de 16 para 17. O item 22 da Fase 12 (bloquear redes sociais nos intervalos) foi absorvido pela Fase 13, e a Fase 12 passou a 27 itens.                                  |
| 09/12/2026 | Fase 9 detalhada: tela própria `/day` com arte nova, rotina como entidade própria, Durabilidade em 3 pilares com sinais diários, ritual de encerramento renomeado de "Taverna" para "Encerrar o dia" (Taverna segue sendo a loja). Ver `FASE-9-CHECKLIST.md`.                                                                                                                                                                                                                                                                                                                                                                          |
| 09/12/2026 | Fase 8: o item 5 (Micro-RAG com embeddings e tutor do projeto) saiu da fase, que passou de 9 para 8 itens, todos concluídos; o tutor segue na Fase 16. Os itens 6 a 9 viraram 5 a 8.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 07/12/2026 | Fase 8: o painel de validação ajusta as horas dos pacotes (aviso 8/80 e orçamento recalculados) e concluir a tarefa de mitigação de um risco rende o butim de prevenção. Tabelas da fase remarcadas: feitos os itens 3, 6, 7, 8 e 9 (QA em 3, 6 e 8).                                                                                                                                                                                                                                                                                                                                                                                  |
| 06/12/2026 | Fase 6 fechada com QA 24/24. O loot foi redesenhado como prêmio: butim sorteado no servidor ao concluir missão difícil ou de marco (item do herói, moedas ou XP), revelação animada, marca de butim esperado no cartão e a biblioteca virou coleção de butins, com os modelos guardados numa segunda aba. O mapa de motivação ganhou a visão dos 8 impulsos com filtro.                                                                                                                                                                                                                                                                |
| 06/12/2026 | Ficha do herói global (botão na barra de salas e tecla C) com abas, inventário por progresso, energia e check-in unificados, configurações como camada acima da ficha e herói como ator (itens que acompanham o corpo). No modo foco, concluir os passos oferece "Concluir missão" e dá para terminar antes do tempo, registrando o foco com o tempo real. Adicionar item no checklist de tarefa nova passou a funcionar.                                                                                                                                                                                                              |
| 06/12/2026 | Fase 7, Onda F e fechamento: 16 componentes saíram de `components/shared` para as features, a biblioteca de loot, a store de tarefas, o quadro e o saguão foram divididos, o ciclo da árvore da WBS acabou, e o Frontend ganhou ESLint com aviso de 400 linhas. O plano do dia passou pelo caminho validado da IA. O teste de carga aceita um banco de teste no Atlas.                                                                                                                                                                                                                                                                 |
| 06/12/2026 | Fase 7, Ondas D e E no Backend: registro de prompts com id e versão, guardrails com Zod e nova tentativa, `ContextWindowManager` no Catchball, a IA sem importar o domínio, cobertura travada em 85% (também funções), testes de carga (`npm run test:load`, que acharam e consertaram horas perdidas em conclusões simultâneas) e `ARCHITECTURE.md` com C4, catálogo de eventos e mapa de contextos. Itens 1 a 14 no Backend.                                                                                                                                                                                                         |
| 05/12/2026 | Fase 6, pendências P-02 a P-05 decididas e feitas. P-02: a pausa depois de um foco completo pergunta como está o dia. P-03: o XP das tarefas antigas e o do notebook não entram (todos começam do zero). P-04: a folha "Missões do Dia" do balcão mostra as missões do jogo, com progresso. P-05: encerrar o ciclo arquiva o projeto e tira as tarefas abertas do mural; reabrir devolve. Item 13 concluído.                                                                                                                                                                                                                           |
| 05/12/2026 | Fase 6, pendência P-06: a Biblioteca de loot mora nos baús da Taverna. Clicar num baú pintado o troca por um modelo 3D (WebGL, como a esfera armilar) que treme, destrava, abre a tampa com facho dourado e moedas saltando e então abre a biblioteca; ao fechá-la, a tampa cai. A Taverna ganhou vida: lâmpadas, tochas, velas e lareira animadas, estandartes ao vento, poeira na luz e fagulhas, e balança, moedas, alaúde e livro com hover e clique e sons próprios.                                                                                                                                                              |
| 05/12/2026 | Fase 6: o herói feito no notebook (arte por tier, equipamento, corpo vivo, medalhão e ficha) foi unido à gamificação daqui. Uma só fonte de XP (o razão da gamificação, com a curva 100·nível^1,35 do herói e o XP por impacto), uma só ficha (a do herói, com vida, moedas e loja, streak, missões e conquistas) e o módulo `player` virou a vista do herói e o equipamento. O XP antigo do herói (`player_xp`) tem importação idempotente.                                                                                                                                                                                           |
| 05/12/2026 | Fase 6, pendência P-01: a loja de recompensas ganhou casa, a Taverna da Guilda (`/shop`), sala nova pintada atrás da porta do fundo do saguão (com hover de luz na porta, separado da flâmula do Calendário), na barra de salas (Alt+5), no diário do celular e com atalho na Ficha. Item 7 concluído.                                                                                                                                                                                                                                                                                                                                 |
| 04/12/2026 | Fase 6 planejada em `Project/PHASE6_GAMIFICATION_PLAN.md` (ondas 0, A, B, C e D; livro-razão de eventos, snapshot versionado do personagem e modificadores plugáveis pensados para as Fases 7 e 10). Requisito 12 (login) removido da fase junto com o release adiado: Fase 6 com 24 itens.                                                                                                                                                                                                                                                                                                                                            |
| 04/12/2026 | Fase 5 concluída (21/21): requisito 18 (celular e desktop) removido da fase, porque o release que ele previa foi adiado. QA visual do último bloco aprovado: Plano do dia com serviço no Backend (aba Plano na agenda, pontuação com dependências, onda e prazo do projeto, alertas de risco, Explicar com IA e pesos nas configurações), modelos de hábito e no formulário da tarefa, revisão semanal em cinco passos com retrospectiva e ritmo dos projetos, Quick Add com repetição, várias tarefas por linha e passos sugeridos, som de fim do pomodoro e passo do sprint de 2 minutos.                                            |
| 03/12/2026 | Fase 5 verificada na interface (QA visual, exceto o celular): filtros próprios do calendário, projeto padrão Cotidiano para tarefas avulsas, prazos progressivos das tarefas de uma onda e botão para regenerá-las, checklist no Quick Add (`+passo`), `#projeto` por qualquer palavra do nome, correção da edição que criava tarefa duplicada (a API devolve só `id`), painéis de filtros, configurações, alertas, Plano do dia e pomodoro em pergaminho, barra de ferramentas do mural, modo foco aberto pelo play com checklist marcável. Fase 5: QA 21/22 (falta o item 18, celular).                                              |
| 30/11/2026 | Requisitos 57 (cadeados nos livros), 61 (poções e ampulhetas na estante) e 88 (indicadores nelas) removidos a pedido do usuário; resumo da Fase 4 recalculado (80/111). Livro de projetos em português, confirmações do próprio app, objetivos por prazo no visual novo, sugestão de metas por ano com IA e limpeza das rotas EVM e `next-best-action` sem uso.                                                                                                                                                                                                                                                                        |
| 30/11/2026 | Telas de projetos: progresso medido contra a WBS, registro de sessões, capa "como estou hoje", Objetivo SMART redesenhado, avisos do app, ações nos alertas da jornada e respostas aos riscos. Requisitos 113–116 adicionados.                                                                                                                                                                                                                                                                                                                                                                                                         |
| 28/11/2026 | Refinamento da timeline Rolling Wave (requisito 20): linha de foco, linhas compactas de até cinco ondas, distinção visual entre ondas com/sem tarefas e conectores ondulados. Botões de replanejamento lado a lado e remoção do subtítulo descritivo da WBS.                                                                                                                                                                                                                                                                                                                                                                           |
| 23/11/2026 | Mural de Contratos: zoom da folha com véu e palco centralizado, chamas animadas, folha ampliada, abas de edição com fonte 1.2x, botão de madeira; selo de cera e adaga removidos a pedido do usuário. Requisitos 96–100 adicionados e STAND-BY 48–49 removidos. Resumo da Fase 4 recalculado (45/98).                                                                                                                                                                                                                                                                                                                                  |
| 19/11/2026 | Atualização da Fase 4 com a implementação do Mural de Contratos em `feat/tasks-mural`: cena responsiva, três colunas, acentos diegéticos, abas mobile, drag-and-drop com SFX e livro-caixa; 29 testes unitários específicos foram validados.                                                                                                                                                                                                                                                                                                                                                                                           |
| 06/09/2026 | Inversão da Fase 4 e Fase 5: Fase 4 agora é "Refatoração & Interface RPG (Frontend)" e Fase 5 agora é "Produtividade Avançada", atualizando tabela de resumo, ordem de seções e referências cruzadas.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 06/09/2026 | Reorganização da numeração de fases para números inteiros (Fase 0 a Fase 16), convertendo fases intermediárias decimais (2.5, 3.5 e 4.5) em fases inteiras sequenciais (Fases 3, 5 e 7) e sincronizando todas as referências cruzadas.                                                                                                                                                                                                                                                                                                                                                                                                 |
| 06/07/2026 | Adicionada Fase 13 - Agentes Tutores e Aprendizado Acelerado (Estudos Sem Fricção) contendo 15 requisitos detalhados para tutoria inteligente baseada em IA e redução de fricção.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 18/05/2026 | Requisitos do relatório analítico convertidos e inseridos nas fases 4 (Octalysis/anti-gaming), 7 (skill trees/meta-progressão) e 10 (state-driven generation/knowledge graph/agendamento procedural) + atualização dos totais no resumo.                                                                                                                                                                                                                                                                                                                                                                                               |
| 13/05/2026 | Adicionados requisitos de Periodização da Produtividade/Autorregulação (readiness, DAPRE, CTL/ATL/TSB) na Fase 11 e de RL/Nivelamento Dinâmico (Flow) na Fase 10.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 13/05/2026 | Fase 2 (Micro-Tarefas) sincronizada para 100% (requisitos + resumo). Ideias de Mestre/PTI, Rotina de Elite, Playbook/Zettelkasten e Arcos Narrativos foram encaixadas como novos requisitos nas fases 6, 7, 10 e 11.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 07/05/2026 | Reordenar roadmap: mover “Rotina Invisível/Âncoras/Desligamento” para logo após a Fase 5 e renumerar fases subsequentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 06/03/2026 | Reposicionar Fase 9 "Narrativa e Motor RPG" para Fase 5 (logo após Gamificação Essencial) para consolidar gamificação; renumerar fases subsequentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 04/03/2026 | Adicionar nova Fase 9 (Rotina Invisível/Âncoras/Timeboxing/Taverna/Durabilidade) e renumerar “Polimento e Segurança” para Fase 10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 22/02/2026 | Reorganização das fases: dividir a antiga Fase 4 em Fase 4 (Gamificação Manual-First) + Fase 5 (Monitoramento/IA) e renumerar fases seguintes até Fase 9                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 28/01/2026 | Documento criado com status atual do MVP                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

---

## 🔗 Links Úteis

- [Documentação da API (Swagger)](http://localhost:3000/api)
- [Repositório do Projeto](https://github.com/joao-felipe3/SecondBrain)
- [Pendências da Fase 10](FASE-10-PENDENCIAS.md)
- [Pendências e QA das Fases 13 a 16](PENDENCIAS-QA-FASES-13-A-16.md)
- [Checklist da Fase 17B](FASE-17B-CHECKLIST.md)
