# ADR-012: Repositórios com tipos do domínio e fronteiras entre contextos

## Contexto

O levantamento da Fase 7 (`PHASE7_CODE_ANALYSIS.md`) achou estes problemas no Backend:

- 36 arquivos (serviços e controllers) injetavam `Model<TaskDocument>` ou `Model<ProjectDocument>` e devolviam documentos Mongoose. Os
  testes simulavam a corrente `find().sort().lean().exec()`, e uma mudança de consulta quebrava dezenas de mocks.
- Os documentos traziam campos legados (`experience`, `prize`, `reward`) que a P-06 tirou da regra.
- O `cpm.controller.ts` tinha 1.368 linhas de regra (inferência de dependências, ciclos, caminho crítico), e o
  `rtm.controller.ts` e o `wave-and-risk.controller.ts` iam pelo mesmo caminho (B-01).
- O `TasksModule` registrava coleções de projetos (`WBSNode`, `ProjectWave`, `ProjectProgress`) para a RTM, e o
  `ProjectsModule` registrava `TaskDependency` (B-02).
- Os controllers chamavam a fachada `TasksService`, que só repassava (B-04).
- O status de erro saía de `message.includes('não encontrada')` (B-07).

## Decisão

1. **Tipos do domínio por contexto.** `TaskRecord` e `ProjectRecord` são objetos puros, montados por contextos
   (núcleo, planejamento, rastreabilidade ou análise). A divisão está em [ARCHITECTURE.md](../ARCHITECTURE.md). A
   coleção continua uma só (P-02).
2. **Mapeadores estritos** (`*-record.mapper.ts`): leem documento novo ou antigo (ObjectId, valor solto em campo de
   lista, checklist misto) e escrevem só campos conhecidos. Legado da P-06 não entra nem sai.
3. **Repositórios como porta.** `TaskRepository` e `ProjectRepository` são classes abstratas usadas como token de
   injeção. A implementação Mongoose usa `lean()` mais o mapeador, e os testes usam as versões em memória. Uma suíte
   de contrato roda os mesmos cenários nas duas.
4. **Regras de lint**: `InjectModel('Task' | 'Project')` só em `repositories/`, e controller não injeta Model.
5. **Controllers finos (B-01).** A regra saiu para serviços sem mudar as respostas:
   - do `CPMController`: `DependencyInferenceOrchestrator`, `DependencyCycleService` e `CriticalPathReportService`;
   - do `RTMController`: `RTMWorkflowService`;
   - do `WaveAndRiskController`: `WaveSliceTasksService`.
6. **Rastreabilidade é um contexto (B-02).** A RTM foi para `src/traceability/` (`TraceabilityModule`), dona só de
   `Requirement`, e importa tarefas e projetos. Cada coleção é registrada só pelo módulo dono: `PomodoroModule`
   exporta as sessões a quem as lê. Fica uma exceção, documentada no mapa (`XpEntry`/`Checkin` na importação antiga
   do XP).
7. **Casos de uso direto (B-04).** Os controllers injetam o serviço que faz o trabalho. A fachada perdeu os 22 métodos
   que só repassavam e ficou com os que têm regra.
8. **Erros do domínio (B-07).** `NotFoundError`, `InvalidInputError`, `ConflictError` e `AiRateLimitError`, sem
   nada de HTTP, mais o `DomainErrorFilter` global. O 429 da IA manteve o corpo que o Frontend lê.
9. **Configuração por módulo.** `registerAs` sobre `config/env.ts`, começando por `tasks.config.ts`.

## Drivers

- Testar serviço sem simular Mongoose, e trocar consulta sem quebrar testes.
- Preparar as projeções da Onda D, que leem os mesmos tipos do domínio.
- Deixar o limite de cada módulo visível no código e checado por ferramenta (lint e `lint:deps`).
- Congelamento de funcionalidades: nada muda para o usuário.

## Onde no código

- `Backend/src/tasks/domain/` e `Backend/src/projects/domain/`: tipos e mapeadores.
- `Backend/src/tasks/repositories/` e `Backend/src/projects/repositories/`: portas, implementações Mongoose e os
  módulos `TaskStoreModule` e `ProjectStoreModule`.
- `Backend/src/shared/persistence/plain.ts`: conversão de documento em objeto puro.
- `Backend/src/traceability/`: o módulo da RTM.
- `Backend/src/shared/errors/` e `Backend/src/common/filters/domain-error.filter.ts`.
- `Backend/eslint.config.mjs`: as duas regras de `no-restricted-syntax`.
- `Backend/tests/unit/helpers/repositories.ts`: os repositórios em memória.

## Consequências

- **Positivas:**
  - Os testes de serviço preparam dados (`tasks.seed(...)`) em vez de simular consultas.
  - O compilador acusa campo desconhecido.
  - Os controllers grandes caíram para 250 a 320 linhas. O de ondas perdeu os `try/catch` por rota, que viravam
    todo erro em 500: agora o filtro global dá o status certo.
  - O mapa de contextos tem dono para cada coleção e para cada campo.
- **Trade-offs:**
  - Os repositórios só falam a língua dos critérios que já existem (`TaskCriteria`). Consulta nova pede critério novo
    nas duas implementações e um cenário na suíte de contrato.
  - O mapeador lê o documento inteiro; quem precisava de poucos campos lê um pouco mais.
  - O `findByProjectId` da fachada e do `TaskQueryService` mantém o 400 de "id inválido" do jeito antigo
    (`BadRequestException`). Migrar para os erros do domínio fica para quando o caminho for tocado.
  - Erro inesperado que antes virava 400 no salvar PERT agora é 500: só a estimativa fora de ordem
    (`InvalidInputError`) e a tarefa inexistente continuam 400 e 404.

## Validação

- `tests/unit/tasks/repositories/task-repository.contract.spec.ts` e
  `tests/unit/projects/repositories/project-repository.contract.spec.ts`: os mesmos cenários contra o Mongo em
  memória e o repositório em memória.
- `tests/unit/*/domain/*-record.mapper.spec.ts`: documentos antigos e novos, hidratados e `lean()`, inserção e
  mudança parcial.
- `tests/unit/traceability/traceability.module.integration.spec.ts`: sobe o módulo e confere que o `TasksModule` não
  registra coleção alheia.
- `tests/unit/common/filters/domain-error.filter.spec.ts`: status e corpo de cada erro.
- `npm run lint` e `npm run lint:deps` sem erro.

## ADRs relacionadas

- [ADR-002: Separação de Módulos por Domínio](002-module-separation.md)
- [ADR-004: Estratégia de Validação em 3 Camadas](004-validation-strategy.md)
- [ADR-011: Eventos de domínio tipados](011-domain-events-bus.md)
