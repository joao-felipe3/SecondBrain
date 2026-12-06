# Fase 7: relatório da rodada da noite (06/12/2026)

Branch `feat/phase7-wave-b`, sem push. Pedido: Ondas D, E e F do
[PHASE7_ARCHITECTURE_PLAN.md](PHASE7_ARCHITECTURE_PLAN.md), nessa ordem, sem mudar nada para o usuário e sem chamar a
IA de verdade nem o Atlas. O que dependia de escolha está em
[PHASE7_PENDING_DECISIONS.md](PHASE7_PENDING_DECISIONS.md).

**Antes de começar:** o F-02 da Onda C já estava commitado (`04e3be9`). Não havia nada a terminar.

## Resumo

- **Onda D (IA):** feita. Cada prompt agora tem registro com id e versão, a saída da IA passa por guardrails com Zod
  e uma nova tentativa, e o Catchball ganhou janela de contexto. A camada `ai/` não importa mais o domínio (B-03).
  Decisões na [ADR-014](adr/014-prompt-registry-and-ai-guardrails.md).
- **Onda E (qualidade e documentação):** feita.
  - Cobertura: o limite agora também vale para funções.
  - Testes de carga: acharam um bug de concorrência, que foi consertado.
  - `ARCHITECTURE.md`: ganhou os diagramas C4, o catálogo de eventos e o mapa de contextos.
  - `REQUISITOS.md`: atualizado.
- **Onda F (Frontend):** feita.
  - 16 componentes saíram de `components/shared` para as suas features.
  - A biblioteca de loot foi dividida em quatro componentes e a store de tarefas em três arquivos.
  - O quadro de tarefas e o saguão encolheram.
  - O ciclo da árvore da WBS acabou.
  - Há um aviso de tamanho (`npm run lint:size`).

## O que mudou para o usuário

Nada de propósito, com uma exceção, que é conserto de bug:

- **Progresso do projeto com conclusões simultâneas.** O teste de carga mostrou que concluir várias tarefas ao mesmo
  tempo perdia horas trabalhadas: 500 conclusões deixavam o projeto em 2,6% em vez de 100%. No teste de 20 pares de
  conclusões simultâneas, nem todos os projetos chegaram a 100%.
  - A causa: `incrementHoursWorked` lia, somava e gravava.
  - O conserto: a soma agora é feita no banco num passo só (`ProjectRepository.addHoursWorked`), e o recálculo do
    progresso roda um por vez por projeto.
  - Com uso normal (uma conclusão por vez), o resultado é o mesmo de antes.

## Commits da noite

| Commit    | O quê                                                                                                      |
| :-------- | :--------------------------------------------------------------------------------------------------------- |
| `89dd6e2` | Onda D, itens 9 a 11: registro de prompts, guardrails da saída, janela de contexto                         |
| `0f5c24e` | B-03: a camada de IA não importa o domínio (regra `ai-not-to-domain`)                                      |
| `f1be0f2` | ADR-014 e a Onda D no plano                                                                                |
| `a3e6421` | Item 12: cobertura de funções travada em 85%, `analyze.yml` com os mesmos limites                          |
| `9abc575` | Item 13: testes de carga (`npm run test:load`) e o conserto das horas perdidas                             |
| `967e770` | Item 14: C4, catálogo de eventos e mapa de contextos; `REQUISITOS.md`; ADRs 007 a 010 do plano = 011 a 014 |
| `e981ff3` | F-03: componentes de feature saem de `components/shared`                                                   |
| `ecc26e3` | F-05: o nó da árvore da WBS não importa mais o pai                                                         |
| `8a3b613` | F-04: biblioteca de loot dividida em casca, busca, baú vazio e card                                        |
| `22519dd` | F-04: store de tarefas dividida em leitura, auxiliares e ações (mesmo `useTaskStore`)                      |
| `d43458e` | F-04: aviso de tamanho, `useKanbanColumns`, CSS do saguão em arquivo próprio                               |

Cada commit leva só os arquivos da rodada (`git add` com caminhos explícitos). As suas mudanças locais ficaram
intocadas:

- os três specs do Backend que você alterou;
- as exclusões em `Project/` e em `scripts/`.

## Números

**Backend.** Rodado antes de cada commit, com o cwd em `C:\` maiúsculo:

- `jest`: 177 suítes e **1.741 testes** passando (eram 1.737 antes do item 13).
- `tsc` e `eslint`: limpos.
- `npm run lint:deps`: 0 erros e os mesmos 3 avisos de órfãos de antes.
- Cobertura (medida no item 12): linhas 95,1%, instruções 93,8%, funções 91,8%, ramos 79,2%.
- e2e em memória (`live-updates` e `player`): 7 de 7 passando. Rodaram de novo depois da mudança nas estatísticas.

**Testes de carga** (`npm run test:load`, Mongo em memória, 3 de 3 passando):

| Cenário                        | Antes do conserto                                      | Depois                                                                                                        |
| :----------------------------- | :----------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| 500 conclusões, 50 em paralelo | 9 req/s, p50 6.143 ms, p95 6.720 ms; progresso em 2,6% | 79 req/s, p50 553 ms, p95 680 ms; 500 eventos tratados em 10,2 s; progresso 100%                              |
| 20 pares simultâneos           | nem todos os projetos chegavam a 100%                  | todos em 100%, sem falha de ouvinte                                                                           |
| SSE com 100 clientes           | aviso em ~210 ms                                       | aviso em ~195 ms (p95 199 ms); 100 gravações viram 2 avisos por cliente; nenhum assinante pendurado ao fechar |

**Frontend:**

- `vitest`: 120 arquivos e **1.401 testes** passando, antes e depois da Onda F.
- `vue-tsc`: 171 erros, os mesmos de antes (antigos, em arquivos que a noite não tocou ou em linhas que não mudaram).
  Nenhum erro novo, nenhum import quebrado.
- `nuxt build`: passa.
- `npm run lint:size`: 56 arquivos acima de 400 linhas.

**Tamanhos:**

| Arquivo           | Antes        | Depois                                                         |
| :---------------- | :----------- | :------------------------------------------------------------- |
| `LootLibrary.vue` | 1.407 linhas | 250 linhas, mais três filhos de 165 a 414 linhas               |
| `stores/task.ts`  | 649 linhas   | 471 linhas, mais `task.read.ts` (159) e `task.helpers.ts` (54) |
| `KanbanBoard.vue` | 652 linhas   | 494 linhas                                                     |
| `pages/index.vue` | 709 linhas   | 478 linhas                                                     |

## O que ficou de fora, e por quê

- **Nova tentativa genérica no plano do dia.** O teste dele está entre as suas mudanças locais (D-05).
- **`isJsonishError` nos rascunhos (resto do B-07).** Trocar a decisão pelo texto do erro por uma decisão por tipo
  pede mudar a validação dos rascunhos. Ficou anotado no plano para quando os rascunhos forem tocados.
- **Rodada de fumaça com a IA de verdade.** Cancelada depois: você não quer gastar crédito com testes.
- **Carga contra o Atlas.** A noite não aponta testes para o Atlas (D-02).
- **ESLint no Frontend.** Falta o parser de TypeScript, e instalar dependência nova é escolha sua (D-01). O aviso de
  tamanho saiu como script.
- **Quebrar os outros arquivos acima de 600 linhas.** São `PomodoroWidget`, `ProjectWavesTimeline`,
  `WeeklyReviewDialog`, `FiltersPanel`, `RTMMatrix` e outros. O plano manda ir aos poucos e começar pelo
  `KanbanBoard` e pelo `pages/index`, que foram feitos.
- **QA visual da Onda F e do SSE.** Sem o backend, a tela não passa do "Preparando a Guilda", e a noite não sobe o
  backend com o `.env`. A lista do que olhar está no fim do documento de pendências.

## Para você saber

- Um processo seu escutava na porta 3000 durante a noite (PID 18988). Quando servi o build do Frontend por um minuto
  na porta 4173 para checar o saguão, a página tentou ler `GET /tasks` nele. O navegador barrou por CORS, e nada foi
  gravado. O processo continua lá, sem ser mexido.
- `Backend/.gitignore` é novo e só ignora `tests/load/results.json`, o arquivo onde o teste de carga grava os números
  de cada rodada.
