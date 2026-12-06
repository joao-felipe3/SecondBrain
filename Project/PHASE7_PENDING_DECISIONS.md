# Fase 7: decisões pendentes (rodada da noite de 06/12/2026)

A rodada da noite fez as Ondas D, E e F sem decidir nada de produto. O que dependia de escolha ficou aqui, com o
contexto e as opções. A recomendação vem primeiro em cada lista. O relatório da noite está em
[PHASE7_OVERNIGHT_REPORT.md](PHASE7_OVERNIGHT_REPORT.md).

## D-01. ESLint no Frontend (feito)

Escolhida a opção 1. O `typescript-eslint` foi instalado, o `Frontend/eslint.config.mjs` usa o `eslint-plugin-vue` e o
`max-lines` (400) como aviso, e o `lint.yml` ganhou o job `lint-frontend`. Primeira rodada: 0 erros e 784 avisos
(548 `any`, 49 arquivos acima de 400 linhas, 43 props sem tipo…). Cinco regras que dariam erro no código antigo ficaram
como aviso, e três de estilo ficaram desligadas. Dá para virar `error` aos poucos, começando por `vue/no-mutating-props`
(35 casos, props alteradas dentro do filho). O `npm run lint:size` continua existindo e pode sair quando quiser.

## D-02. Carga contra uma cópia do Atlas (pronto para rodar: falta só a URI no seu terminal)

O teste de carga agora aceita `LOAD_TEST_MONGODB_URI`. Travas: o nome do banco na URI precisa ter "test" ou "load", o
`.env` nunca é lido, e no fim o banco inteiro é apagado. Os números saem em `Backend/tests/load/results.json` com
`target: atlas:<banco>`. Para rodar (a URI fica só no seu terminal, não cole no chat):

```powershell
cd C:\Users\GILSON\Documents\Projetinho\SecondBrain\Backend
$env:LOAD_TEST_MONGODB_URI = '<uri do banco de teste, com o nome do banco no caminho>'
$env:NODE_ENV = 'test'
npm run test:load
```

Cuidado: a rajada cria cerca de 600 tarefas e é pesada para um cluster gratuito. Se ficar lento demais, reduza `BURST`
no topo do arquivo.

## D-03. Recálculo do progresso com mais de uma instância (decidido: opção 1)

Decidido em 06/12: deixar como está. A gravação condicional do percentual ficou anotada para a Fase 10, quando houver
mais de uma instância (item no plano, seção 10).

**Contexto.** O teste de carga achou horas perdidas em conclusões simultâneas. O conserto tem duas partes. A soma das
horas é atômica no banco e vale sempre. O recálculo do progresso roda um por vez por projeto, mas essa fila fica na
memória do processo. Hoje o app roda numa instância só, então basta. Com duas instâncias (o Redis da Fase 10 abre esse
caminho), dois recálculos do mesmo projeto poderiam voltar a se cruzar. O efeito seria só o percentual: as horas
continuariam certas.

**Opções:**

1. **Deixar como está** e anotar na Fase 10: quando houver mais de uma instância, gravar o percentual com condição
   (só se as horas lidas ainda forem as do banco).
2. Fazer agora a gravação condicional.

## D-04. "Equipar" na biblioteca de loot (decidido: opção 1)

Decidido em 06/12: "equipar" saiu do plano e da análise (foi engano). O requisito 17 do `REQUISITOS.md` ainda usa a
palavra, mas já está entregue com "usar numa tarefa"; o texto do requisito é seu, então não mexi.

**Contexto.** O plano mandava dividir o `LootLibrary.vue` em "lista, filtros, detalhe e equipar". A biblioteca não tem
equipar: as ações são "usar numa tarefa nova" e "apagar". A divisão seguiu o que existe (casca, busca e etiquetas,
baú vazio, card). Equipar loot seria funcionalidade nova, e a fase está congelada.

**Opções:**

1. **Tirar "equipar" do plano** (foi um engano na análise).
2. Levar "equipar loot" para a Fase 10 (motor RPG), como funcionalidade.

## D-05. Nova tentativa genérica no plano do dia (feito: opção 1)

Feito em 06/12 com a sua liberação para mexer no spec. O plano do dia agora usa `generateValidated`: resposta sem JSON
ganha uma nova tentativa com o problema anexado, e duas ruins seguidas viram `ai-error`. O erro de crédito e o limite de
uso continuam sem repetição. O spec ganhou o caso da nova tentativa e o da falha dupla; as suas edições (tirar os `!`
dos acessos) ficaram no arquivo e foram para o mesmo commit.

## Conferências que só você pode fazer

Não são decisões, mas a noite não conseguia fazer:

- ~~Rodada de fumaça com a IA de verdade~~ **cancelada**: você não quer gastar crédito do Gemini com testes. O
  `id@versão` aparece no log no uso normal do app, e a nova tentativa é coberta pelos testes com o executor
  simulado. O teste de carga também usa sempre uma chave falsa.
- **QA visual da Onda F.** A biblioteca de loot foi dividida em quatro componentes e o CSS foi repartido por seção. O
  saguão e o quadro de tarefas tiveram o CSS e a lógica movidos de lugar. Os testes e o `nuxt build` passaram, mas a
  tela sem o backend fica no "Preparando a Guilda". Vale abrir a Taverna (biblioteca com e sem loot, busca,
  etiquetas, "ver os passos"), o saguão e o mural (rolagem longa numa coluna, diário no celular).
- **QA visual do SSE** (item 8): o app aberto em duas janelas; conclua uma tarefa numa e veja a outra se atualizar.
