# Fase 7: decisões pendentes (rodada da noite de 06/12/2026)

A rodada da noite fez as Ondas D, E e F sem decidir nada de produto. O que dependia de escolha ficou aqui, com o
contexto e as opções. A recomendação vem primeiro em cada lista. O relatório da noite está em
[PHASE7_OVERNIGHT_REPORT.md](PHASE7_OVERNIGHT_REPORT.md).

## D-01. ESLint no Frontend

**Contexto.** O F-04 pedia `max-lines` como aviso "no lint". Só que o Frontend não tem configuração de ESLint. O
`eslint` e o `eslint-plugin-vue` estão no `package.json`, mas falta o parser de TypeScript (`typescript-eslint`), que
os `<script lang="ts">` exigem. Por isso o aviso saiu como script, `npm run lint:size`, que lista os arquivos acima
de 400 linhas e nunca falha.

**Opções:**

1. **Ligar o ESLint de verdade:** instalar `typescript-eslint`, criar `Frontend/eslint.config.mjs` com o
   `eslint-plugin-vue`, o `max-lines` como aviso e o `prettier` no fim, e pôr `npm run lint` no CI. Na primeira
   rodada devem aparecer muitos avisos antigos (o `vue-tsc` já mostra 171 erros de tipo). Então as regras entrariam
   como aviso e virariam erro aos poucos.
2. Ficar só com o `lint:size` e ligar o ESLint numa fase de polimento (Fase 15).
3. Pôr o `lint:size` no CI como aviso (sem falhar), sem ESLint.

## D-02. Carga contra uma cópia do Atlas

**Contexto.** O item 13 pede para comparar com a linha de base. A linha de base (`PHASE7_BASELINE.md`) mediu GETs
contra o Atlas, e os testes de carga rodam contra um Mongo em memória. A rodada da noite não pode apontar testes para
o Atlas, então os números não se comparam direto.

**Opções:**

1. **Criar um banco de teste no Atlas** (um cluster ou um banco separado, nunca o de uso), apontar
   `MONGODB_URI` para ele e rodar `npm run test:load`. Mede o efeito da rede no p50 e no p95.
2. Aceitar os números em memória como medida do código e deixar a rede para o monitoramento da Fase 11.

## D-03. Recálculo do progresso com mais de uma instância

**Contexto.** O teste de carga achou horas perdidas em conclusões simultâneas. O conserto tem duas partes. A soma das
horas é atômica no banco e vale sempre. O recálculo do progresso roda um por vez por projeto, mas essa fila fica na
memória do processo. Hoje o app roda numa instância só, então basta. Com duas instâncias (o Redis da Fase 10 abre esse
caminho), dois recálculos do mesmo projeto poderiam voltar a se cruzar. O efeito seria só o percentual: as horas
continuariam certas.

**Opções:**

1. **Deixar como está** e anotar na Fase 10: quando houver mais de uma instância, gravar o percentual com condição
   (só se as horas lidas ainda forem as do banco).
2. Fazer agora a gravação condicional.

## D-04. "Equipar" na biblioteca de loot

**Contexto.** O plano mandava dividir o `LootLibrary.vue` em "lista, filtros, detalhe e equipar". A biblioteca não tem
equipar: as ações são "usar numa tarefa nova" e "apagar". A divisão seguiu o que existe (casca, busca e etiquetas,
baú vazio, card). Equipar loot seria funcionalidade nova, e a fase está congelada.

**Opções:**

1. **Tirar "equipar" do plano** (foi um engano na análise).
2. Levar "equipar loot" para a Fase 10 (motor RPG), como funcionalidade.

## D-05. Nova tentativa genérica no plano do dia

**Contexto.** O plano do dia (`day-plan`) só passa o `promptId`; não usa `generateValidated`. O teste dele
(`day-plan-explain-ai.service.spec.ts`) está entre as suas mudanças locais, que a rodada da noite não podia tocar.

**Opções:**

1. **Quando você fechar essas mudanças**, ligar o caminho validado no plano do dia e ajustar o teste. São uns 20
   minutos.
2. Deixar como está: o plano do dia já tem parser próprio e uma regra local de reserva.

## Conferências que só você pode fazer

Não são decisões, mas a noite não conseguia fazer:

- **Rodada de fumaça com a IA de verdade** (Quick Add, PERT, Catchball, WBS, rascunhos, wiki). Serve para ver no log o
  `id@versão` e se a nova tentativa aparece. Gasta créditos do Gemini.
- **QA visual da Onda F.** A biblioteca de loot foi dividida em quatro componentes e o CSS foi repartido por seção. O
  saguão e o quadro de tarefas tiveram o CSS e a lógica movidos de lugar. Os testes e o `nuxt build` passaram, mas a
  tela sem o backend fica no "Preparando a Guilda". Vale abrir a Taverna (biblioteca com e sem loot, busca,
  etiquetas, "ver os passos"), o saguão e o mural (rolagem longa numa coluna, diário no celular).
- **QA visual do SSE** (item 8): o app aberto em duas janelas; conclua uma tarefa numa e veja a outra se atualizar.
