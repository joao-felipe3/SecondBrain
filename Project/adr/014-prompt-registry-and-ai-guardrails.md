# ADR-014: Registro de prompts, guardrails da saída da IA e janela de contexto

## Contexto

A Onda D da Fase 7 tratava da camada de IA. O que havia antes:

- 17 arquivos em `ai/prompts/` com cerca de 40 funções que montam o texto. Nenhum id, nenhuma versão: pelo log não dava
  para saber qual texto gerou um resultado.
- Cada serviço lia a resposta do seu jeito. Só 2 saídas tinham esquema Zod. Algumas aceitavam qualquer coisa e
  limpavam campo a campo, outras faziam `JSON.parse` e caíam no plano B na primeira falha.
- O wiki do projeto tinha cliente e prompt próprios, sem as novas tentativas de quota do executor.
- O chat de definição de projeto (Catchball) mandava todas as respostas anteriores, sem limite.
- A camada `ai/` importava o domínio em 23 lugares (B-03): DTO da WBS, interfaces e validação dos rascunhos,
  normalizadores, o parser de JSON. E o domínio importava a IA de volta.

## Decisão

1. **Registro de prompts** (`src/ai/registry/`). Cada prompt tem id (`contexto.nome`), versão, modelo preferido,
   formato da saída (objeto, lista ou texto), esquema Zod e orçamento de tokens. A montagem do texto continua nas
   funções puras de `ai/prompts/`, que não mudaram: tudo está na versão 1. Mudou o texto, sobe a versão.
2. **O executor recebe o `promptId`.** Toda chamada grava `id@versão` e o modelo usado no log. Também avisa o prompt
   acima do orçamento, e usa o modelo forte para prompts `strong` quando quem chama não pede outro. Um teste varre o
   código e falha se alguma chamada à IA não levar o id.
3. **Guardrails da saída** (`src/ai/guardrails/`). Primeiro vem o saneamento: tira HTML (só as etiquetas
   conhecidas, então "componente `<Header>`" fica), caracteres de controle e chaves perigosas, e corta textos e listas
   grandes demais. Depois, o esquema do registro: número escrito como texto vale, texto no lugar de número não, e campo
   a mais é descartado. A saída inválida ganha **uma** nova tentativa com o problema anexado ao fim do prompt original.
   Se falhar de novo, sai `AiOutputInvalidError` e a funcionalidade usa a regra local que já tinha. Falha da chamada
   em si (crédito, limite de uso) não ganha tentativa aqui: o executor já cuida delas.
4. **Onde a nova tentativa entra.** Quick Add, estimativa PERT, próximos passos, objetivos das fatias, metas anuais e
   riscos usam o caminho validado, e o plano do dia também. Os outros (checklists, rascunhos de micro-tarefa, WBS,
   dependências, RTM) só passam o id: já têm parser tolerante (lista em texto, conserto de JSON cortado) ou a própria nova tentativa
   com outros parâmetros. Somar a genérica dobraria as chamadas. O esquema deles fica no registro, documentado e
   testado.
5. **Janela de contexto** (`src/ai/context/`). A conta é de ~4 caracteres por token, com o `countTokens` do SDK como
   conferência opcional. Nas chamadas com histórico, o `ContextWindowManager` corta o histórico para caber no orçamento
   do prompt: primeiro troca as respostas mais antigas por um marcador (a numeração continua certa), depois encurta
   cada uma. As instruções nunca são cortadas. Ele entra no Catchball (sugestão de resposta, objetivo SMART e
   estimativa de esforço).
6. **A IA não importa o domínio (B-03).** O parser de JSON foi para `ai/guardrails/json-output.ts`. Os casos de uso de
   IA que aplicam regra de projeto (rascunhos, construtor de prompts, WBS, ondas) foram para `projects/` e são
   providos pelo `ProjectsModule`. Os prompts declaram as próprias entradas (`prompt-inputs.types.ts`), e os tipos do
   domínio servem pela forma. O texto puro que os dois lados usam (chaves de título, tipos de fluxo, `truncateText`)
   foi para `shared/text/`. A regra `ai-not-to-domain` do dependency-cruiser trava isso como erro.

## Drivers

- Congelamento de funcionalidades: nenhum texto de prompt mudou e nenhuma regra local de plano B mudou.
- Créditos do Gemini são finitos: a nova tentativa genérica fica só onde a resposta é pequena e o serviço não
  repetia, e falha de crédito nunca é repetida.
- Saber qual versão do prompt gerou cada resultado (pedido do plano, item 9).

## Onde no código

- `Backend/src/ai/registry/`: `prompt-definition.ts`, `output-schemas.ts`, `prompt-catalog.ts` (37 prompts),
  `prompt-registry.ts`.
- `Backend/src/ai/guardrails/`: `sanitize-output.ts`, `validated-generation.ts`, `json-output.ts`.
- `Backend/src/ai/context/context-window.ts`.
- `Backend/src/ai/services/core/gemini-executor.service.ts`: `promptId`, log, orçamento, `countTokens`.
- `Backend/src/ai/services/wiki/ai-wiki.service.ts`: agora pelo executor; `ai/prompts/wiki/wiki.prompts.ts`.
- `Backend/src/projects/services/{drafts,wbs/core,strategy}/`: os serviços de IA do projeto.
- `Backend/src/shared/text/` e `Backend/.dependency-cruiser.js` (`ai-not-to-domain`).

## Consequências

- **Positivas:**
  - Cada resultado da IA tem a versão do prompt no log.
  - Resposta malformada nos fluxos curtos ganha uma segunda chance antes do plano B, em vez de cair direto nele.
  - Texto de IA com HTML ou caracteres de controle não chega ao banco pelos fluxos validados.
  - O histórico do Catchball não estoura o limite do modelo.
  - A camada de IA ficou infraestrutura: domínio → IA, nunca o contrário.
- **Trade-offs:**
  - A nova tentativa gasta uma chamada a mais quando a primeira resposta vem fora do formato (Quick Add, PERT,
    próximos passos, fatias, metas anuais, riscos). Antes ia direto para a regra local.
  - Os esquemas das saídas grandes (WBS, rascunhos, RTM) são de forma, frouxos. A regra de negócio segue nos serviços
    do domínio (`drafts-validation.schema.ts`…).
  - O wiki agora usa os padrões do executor (temperatura 0,8, novas tentativas de quota) e não os do SDK. A resposta
    pode variar um pouco mais.
  - O plano do dia entrou no caminho validado depois (06/12), junto com Quick Add e os outros fluxos curtos.
  - O orçamento dos prompts sem histórico só avisa no log; não corta nada.

## Validação

- `tests/unit/ai/registry/prompt-registry.spec.ts`: esquema, formato, versão e orçamento em todo prompt; ids únicos;
  toda função de montagem registrada; toda chamada à IA com `promptId`.
- `tests/unit/ai/guardrails/validated-generation.spec.ts`: saídas quebradas de verdade (JSON cortado, campo a mais,
  texto no lugar de número, fora da faixa, enum errado, lista no lugar de objeto), saneamento, nova tentativa com o
  erro anexado, `AiOutputInvalidError` depois da segunda falha, falha de crédito sem nova tentativa.
- `tests/unit/ai/context/context-window.spec.ts`: histórico longo nunca passa do orçamento, as instruções nunca são
  cortadas, o marcador mantém a numeração, e o Catchball de verdade com 40 respostas enormes cabe.
- `tests/unit/ai/services/core/gemini-executor.service.spec.ts`: `id@versão` no log, aviso de orçamento, modelo forte.
- `npm run lint:deps`: zero erros com a regra `ai-not-to-domain`.
- Não há rodada de fumaça com a IA de verdade, de propósito: os testes usam o executor falso, o Gemini fica bloqueado em teste e não se gasta crédito com teste.

## ADRs relacionadas

- [ADR-012: Repositórios com tipos do domínio e fronteiras entre contextos](012-repositories-and-context-boundaries.md)
- [ADR-013: Cache das leituras e avisos ao vivo](013-view-cache-and-live-updates.md)
