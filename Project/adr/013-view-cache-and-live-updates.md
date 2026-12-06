# ADR-013: Cache das leituras e avisos ao vivo, sem projeções gravadas

## Contexto

A Onda C da Fase 7 previa projeções de leitura (CQRS): coleções `read_*` mantidas por ouvintes dos eventos de domínio,
um comando para reconstruí-las e um fluxo SSE para a tela se atualizar sozinha. A regra do plano era medir antes.

O que a medição mostrou:

- **Ficha do personagem** (a leitura mais lenta da linha de base, 650 ms no Atlas): a ficha faz 32 consultas em
  sequência, e a leitura também grava. Ela acerta HP, streak, missões e conquistas a cada abertura, conforme o dia
  e a hora. Uma cópia gravada mostraria HP e streak velhos. O custo era o número de idas ao banco, não o cálculo.
- **Gantt, diagrama PERT e caminho crítico** são cálculo puro sobre tarefas, dependências, ondas e projeto. Mas os
  eventos de domínio não cobrem toda gravação dessas coleções: as ondas, por exemplo, são gravadas direto por dez
  serviços, e as dependências e o projeto não publicam evento. Uma projeção mantida por ouvintes ficaria velha
  sem aviso.
- O Frontend de hoje não chama as rotas do Gantt, do diagrama PERT e do caminho crítico: só o script de carga as usa.
  As telas de projeto leem `/pace`, `/schedule` e afins.

## Decisão

1. **Ficha: menos idas ao banco, sem cópia.** O que não depende um do outro passa a ser lido em paralelo: as
   métricas das missões, das conquistas e das vitórias pequenas, e o acerto do HP junto com o do streak. Os
   pagamentos seguem um a um, na ordem de antes. Com 20 ms por consulta num Mongo local, a ficha caiu de
   ~1.050 ms para ~355 ms.
2. **Cache por etiqueta no lugar das coleções `read_*`.** O `CacheService` foi para `shared/cache/` (Redis opcional,
   reserva em memória, P-01). O `ViewCache` guarda a leitura com etiquetas (`view:gantt`…). Invalidar uma etiqueta
   sobe um contador em memória, então a próxima leitura já recalcula, sem esperar o Redis. O que muda durante o
   cálculo já sai velho, e um id por processo impede o Redis de servir o que outra subida guardou. Gantt, diagrama
   PERT e caminho crítico passam por ele.
3. **A gravação avisa, não o evento de domínio.** O plugin `trackChanges` nos schemas de tarefa, dependência, onda,
   projeto, razão do jogo, estado do personagem e sessão de pomodoro avisa toda gravação feita pelo Mongoose que
   mudou algo, venha do serviço que vier. Os eventos de domínio continuam sendo o meio de um módulo reagir ao outro
   (ADR-011). O aviso de gravação só serve ao cache e à tela.
4. **SSE só com o nome da visão.** `GET /events/stream` manda `ready` ao conectar, `view.updated` (visão, projeto
   quando dá para saber, aba de origem) e um batimento a cada 25 s. As gravações de 150 ms são juntadas num aviso
   por visão. O Frontend busca de novo o que precisa.
5. **A aba que gravou não busca de novo.** O Frontend manda `X-Client-Id` nas gravações (nos dois clientes HTTP),
   o `AsyncLocalStorage` leva o id até o aviso, e a aba de origem o ignora. Depois de reconectar (espera de 1 s a
   30 s), o Frontend busca tudo uma vez, porque pode ter perdido avisos.

## Drivers

- Congelamento de funcionalidades: nada pode mostrar dado velho que antes saía certo.
- Medir antes de criar projeção (seção 1 do plano).
- Um processo só no Backend (P-01): contador em memória basta para invalidar.

## Onde no código

- `Backend/src/shared/cache/`: `CacheService`, `ViewCache`, `CacheModule` (global).
- `Backend/src/shared/live/`: `change-feed.ts` (plugin), `views.ts` (que gravação derruba que visão),
  `live-updates.service.ts`, `live-updates.controller.ts`, `request-context.ts`.
- `Backend/src/gamification/services/{character,consistency}.service.ts`: as leituras em paralelo.
- `Frontend/composables/live/`: `useLiveUpdates.ts`, `clientId.ts`, `liveStores.ts`; `plugins/live-updates.client.ts`.

## Consequências

- **Positivas:**
  - A ficha ficou cerca de 3 vezes mais rápida sem mudar o que mostra.
  - Gravação nenhuma escapa do cache, porque a fonte é a camada de persistência.
  - Não há coleção nova para migrar nem para reconstruir: não existe `projections:rebuild`.
  - Mural, lista de projetos e ficha se atualizam sozinhos quando outra aba ou janela muda algo.
- **Trade-offs:**
  - A invalidação é larga: qualquer gravação de tarefa derruba o Gantt de todos os projetos. Com um usuário só,
    recalcular uma vez é barato; com login, vale etiquetar por usuário.
  - Gravação feita por outro processo (um script rodando com o servidor no ar) não sobe o contador do servidor. O
    cache tem validade de 10 min como rede de segurança.
  - Gravação fora do Mongoose (driver puro, Compass) não avisa.
  - Abrir a ficha grava (acertos do dia) e por isso avisa as outras abas. Depois do primeiro acerto do dia, as
    leituras seguintes não mudam nada e não avisam.
  - Gantt e PERT usam a hora atual como reserva para tarefa sem data. Guardados, mostram a hora do cálculo (até
    10 min, ou até a próxima gravação).

## Validação

- `tests/unit/gamification/**`: a ficha com as leituras em paralelo dá o mesmo resultado.
- `tests/unit/shared/cache/view-cache.service.spec.ts`: etiqueta, corrida com a gravação, erro não guardado,
  outro processo.
- `tests/unit/shared/live/live-updates.spec.ts`: o plugin sobre o Mongo em memória (criar, mudar, apagar, em lote,
  gravação que não muda nada), a junção dos avisos e o fluxo SSE.
- `tests/e2e/live-updates.e2e-spec.ts`: o fluxo de verdade com o Nest, a aba de origem no aviso e o Gantt guardado
  igual ao calculado na hora, antes e depois de uma gravação.
- `Frontend/tests/unit/live-updates.spec.ts`: reconexão com espera crescente, busca única ao voltar, aba de origem
  ignorada e qual store busca de novo.
- Falta o QA visual (duas janelas, concluir uma tarefa numa e ver a outra mudar), que usa o banco de verdade.

## ADRs relacionadas

- [ADR-011: Eventos de domínio tipados](011-domain-events-bus.md)
- [ADR-012: Repositórios com tipos do domínio e fronteiras entre contextos](012-repositories-and-context-boundaries.md)
