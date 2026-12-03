# 🌙 Fase 5 — execução durante a noite (Ondas A a D)

> Criado em 03/12/2026. Roteiro para um agente autônomo executar sem supervisão via `/goal`.
> A referência técnica é `Project/PHASE5_PRODUCTIVITY_PLAN.md` (leia inteiro antes de começar). Este arquivo diz
> **como trabalhar à noite**: o que fazer, em que ordem, o que nunca fazer e como registrar as decisões.

## Objetivo

Implementar as Ondas **A, B, C e D** da Fase 5, na ordem abaixo, em branches empilhadas, com testes, commits locais e
dois documentos de saída para a manhã: `Project/PHASE5_DECISIONS.md` e `Project/PHASE5_OVERNIGHT_REPORT.md`.

**O usuário não está disponível. Nada pode ficar esperando resposta.** Toda decisão que o plano não resolve é tomada
por você, na opção **mais simples e reversível**, e registrada em `PHASE5_DECISIONS.md` para o usuário revisar ao
acordar. Não pare para perguntar.

## Ponto de partida

- Branch `feat/phase5-wave-0` (a Onda 0 está pronta: `useSettings`, `browserNotify`, `getUserId`, configurações
  de produtividade no Backend). Ela **não foi mergeada na `main`**; suas branches partem dela.
- Leia também: `CLAUDE.md` (use o grafo `graphify` para perguntas de estrutura e busca de texto para o resto), a seção
  "Fase 5" de `Project/REQUISITOS.md` e `Frontend/README.md`.
- **Antes de mexer em qualquer coisa:** confirme a branch, `git status` limpo, rode as suítes inteiras e anote as
  contagens de testes (Frontend e Backend) para o relatório. Se a base já estiver vermelha, pare e relate.

## Regras (valem para tudo)

1. **Git.** Nunca trabalhe na `main`. **Sem push, sem PR, sem merge**, sem `--force`, sem apagar branches, sem
   `git reset --hard` nem `checkout --` em arquivos que não sejam seus. Não pule os hooks (`--no-verify`). Use
   `git add` com caminhos explícitos, **nunca** `git add -A` nem `git add .`. O usuário revisa e envia de manhã.
2. **Branches empilhadas**, uma por onda, cada uma partindo da anterior: `feat/phase5-wave-a` (de
   `feat/phase5-wave-0`), `feat/phase5-wave-b` (de A), `feat/phase5-wave-c` (de B), `feat/phase5-wave-d` (de C).
3. **IA real: proibido.** Os créditos do Gemini são finitos e já acabaram uma vez (HTTP 402). Nenhum teste nem
   comando chama o Gemini (o executor já lança erro em ambiente de teste: sempre simule `GeminiExecutorService`).
   Não suba o Backend com a chave real. Se algo responder 402, pare aquela parte, registre e siga; **nunca contorne**.
4. **Não tocar em:** `Backend/.env`, `Frontend/.env`, `.husky/`, `.github/`, `Frontend/art-source/`, `Frontend/public/`
   (nenhuma arte nova), versões do Nuxt, dos lockfiles e de dependências. **Não adicione dependências.** Não rode
   `npm install` completo no Frontend (o Nuxt instalado é o 4.5.2 e o lock pede o 4.6.4). Se um item exigir
   dependência nova, **pule o item** e registre.
5. **Servidores.** Não mexa na porta 3000. Se precisar ver a interface, suba o Nuxt na **3015** e encerre ao terminar.
6. **Não commitar:** `.env`, `*.lnk`, `*-expandido.png`, nada gerado (`.output`, `dist`, `coverage`).
7. **Verificação antes de cada commit** (deixe tudo passando):
   - Backend: `npx jest --silent` (suíte inteira), `npx tsc --noEmit` e `npx eslint` nos arquivos alterados.
   - Frontend: `npx vitest run` (suíte inteira), `npx vue-tsc --noEmit` olhando só os arquivos que você tocou (existem
     erros antigos em outros arquivos, como `ref(null)` no `TasksMural.vue`; não os "conserte" de carona) e, ao
     **fechar cada onda**, `npx nuxt build` com saída 0.
   - **Rode o vitest e a mutação pelo PowerShell**, com o diretório começando em `C:\` maiúsculo. Pelo Git Bash o
     caminho vira `c:` minúsculo e o vitest falha com "failed to find the runner", o que faz **todo mutante parecer
     "morto"**. Todo script de mutação precisa de um teste de base que passe antes.
8. **Testes primeiro nas regras** (parser, pontuação, máquina do pomodoro, limites): função pura primeiro, depois a
   tela. Nos pontos de regra, **quebre o código de propósito** (inverta uma comparação, tire um limite) e confirme
   que algum teste falha; restaure o arquivo. Respeite CRLF ao aplicar a quebra por script.
9. **Commits pequenos**, um por item ou etapa, mensagem em inglês no padrão do repositório (`feat(tasks): ...`),
   linhas de até 100 caracteres, terminando com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. O hook
   de commit roda o Prettier (3.9.6); deixe-o formatar e confira que não sobrou arquivo modificado.
10. **Formatação.** Se o Prettier do editor reformatar arquivos que você não tocou, descarte essas mudanças.
11. **Interface:** textos em **português**, no estilo da guilda; reaproveite os componentes existentes (pergaminho,
    `NoticeHost`, `ConfirmHost`, selos) e **não crie arte**. Comentários de código em português, como no resto do
    projeto. Cada tela nova precisa de layout móvel onde a sala já tenha versão móvel; a janela do usuário é mais
    larga que 16:9, então não presuma palco 16:9 nem use `overflow: hidden` que corte a arte.
12. **Disco.** O disco C vive quase cheio. Antes de cada build confira o espaço livre. Abaixo de **5 GB**, apague só
    o que você gerou (`Frontend/.output`, `Backend/dist`) e confira de novo; se continuar abaixo, **pare** e relate.
13. **Travou?** Três tentativas de correção por problema. Depois disso, desfaça só o que você deixou pela metade,
    registre o que descobriu e siga para o próximo item (ou para a próxima onda, se nada nela depender do que travou).
14. Mantenha o repositório **consistente a cada commit**: se faltar contexto ou tempo, pare na fronteira de um item,
    deixe tudo passando, escreva o relatório e termine. Parar cedo e bem vale mais que terminar quebrado.

## Como decidir sem perguntar

Para cada escolha não trivial, nesta ordem: (1) o que o plano ou este roteiro já diz; (2) a opção mais simples e
reversível; (3) a que menos mexe em contratos existentes. **Registre em `Project/PHASE5_DECISIONS.md`** (crie o
arquivo no início) no formato:

```
### D-NN · Onda X · item Y — título curto
- **Pergunta:** o que estava em aberto.
- **Escolhi:** a opção aplicada (e o commit).
- **Alternativas:** as outras opções.
- **Como reverter:** passos curtos.
- **Impacto se estiver errado:** o que o usuário perde.
```

**Nunca decida sozinho** (pule o item e marque "bloqueado" no relatório): mudança destrutiva de dados ou de schema
existente, alteração de rota ou contrato já em uso sem compatibilidade, dependência nova, mudança de CI/hooks, gasto de
crédito, arte nova.

### Respostas prontas para as perguntas em aberto do plano

- **Busca:** só no cliente (`useSearch` sobre os stores). **Não** criar endpoint de busca no servidor.
- **Onde mora a busca:** campo no mural (`TasksMural`) e atalho global `/`. **Revisão semanal:** diálogo aberto por um
  botão na sala de campanhas (`/calendar`). Registre ambas como decisões.
- **Modelos (item 6):** **globais** (não por projeto), com `projectId` opcional guardado para o futuro.
- **Quick Add com IA:** modo "automático" por padrão; limite diário `quickAddAiMaxPerDay` (padrão 30, faixa 0 a 500,
  nas configurações do Backend, com contador por usuário e por dia); modelo padrão do executor. **Faça só as etapas 1,
  2 e 3** do plano; **não faça a etapa 4** (passos no checklist, recorrência, várias tarefas numa linha).
- **"Explicar com IA" do Top do dia (item 10):** **não implementar**; registre como decisão adiada.
- **Visões salvas:** `savedViews` nas configurações do Backend (no máximo 20 visões, nome de até 40 caracteres,
  filtros e ordenação como objeto simples), com as 3 visões de fábrica no cliente.
- **Prazo:** continua só data. Use as funções de `taskDates.ts` (A.0) em tudo que usar prazo; nada compara datas em
  UTC; endpoints novos recebem `date` (dia local do cliente).

## Ordem de execução

### 0. Preparação

- [ ] Confirmar branch e `git status` limpo; rodar as suítes e anotar as contagens (Frontend e Backend).
- [ ] Criar `Project/PHASE5_DECISIONS.md` e `Project/PHASE5_OVERNIGHT_REPORT.md` (esqueletos) e commitar na branch
      da primeira onda.

### 1. Onda A — Capturar e achar (`feat/phase5-wave-a`)

Siga a seção "Onda A" do plano, nesta ordem: **A.0** (datas do prazo), **item 8** (filtros e ordenação), **item 7**
(busca), **item 9** (visões salvas), **itens 4 e 5** (Quick Add: etapas 1, 2 e 3), **item 6** (modelos).

### 2. Onda B — Executar (`feat/phase5-wave-b`, a partir da A)

**Item 13** (sessões de pomodoro: Backend e `usePomodoro`), **item 14** (modo foco), **item 12** (limite de WIP),
**item 19** (razão de troca), **item 20** ("Começar em 2 minutos"). Inclua os controles de WIP e de duração do
pomodoro na tela de configurações.

### 3. Onda C — Decidir (`feat/phase5-wave-c`, a partir da B)

**Item 10** (Top do dia, regras apenas), **item 21** (hoje minimalista), **item 11** (risco e replanejamento, por
dias), **item 22** (blocos em pomodoros por dia). Inclua o controle de capacidade diária.

### 4. Onda D — Lembrar e rever (`feat/phase5-wave-d`, a partir da C)

**Item 15** (lembretes de prazo por dia, com `deadlineReminderHour` e `deadlineReminderLeadDays` e os controles),
**item 16** (inatividade), **item 17** (revisão semanal). Inclua o botão que pede a permissão do navegador.

### 5. Fechamento de **cada** onda

- [ ] Suítes inteiras verdes e `nuxt build` com saída 0.
- [ ] No `REQUISITOS.md`, marque os itens da onda com Protótipo ✅, Frontend ✅ e Backend ✅ (ou `—`), **mas deixe o
      QA em ⬜**: a conferência visual é do usuário. Recalcule o resumo da Fase 5.
- [ ] No `PHASE5_PRODUCTIVITY_PLAN.md`, marque os `[x]` feitos e anote o que ficou de fora.
- [ ] Commit de documentação na branch da onda.

### 6. Relatório da manhã

Preencha `Project/PHASE5_OVERNIGHT_REPORT.md` e commite na branch da última onda. Conteúdo:

- Tabela por item: situação (feito, parcial, pulado, bloqueado), commit e testes novos.
- Contagem de testes antes e depois (Frontend e Backend) e o resultado dos builds.
- Branches criadas, na ordem, e os comandos para enviar e abrir os PRs empilhados.
- **O que testar à mão**, passo a passo (a interface não foi vista por olhos): o Quick Add com e sem IA, a busca e o
  atalho, as visões salvas, o pomodoro com a aba em segundo plano, o modo foco, o limite de WIP, o Top do dia, os
  lembretes (precisam da permissão do navegador), a inatividade e a revisão semanal.
- Decisões tomadas (resumo e ponteiro para `PHASE5_DECISIONS.md`) e **itens bloqueados** que precisam do usuário.
- Chamadas reais ao Gemini feitas: deve ser **zero**. Se não for, diga quantas e por quê.

## Condição de término

Termine quando **todas** forem verdade, ou quando uma regra de parada (disco, base vermelha, 402, falta de contexto)
mandar parar, **sempre depois de escrever o relatório**:

1. Cada onda (A, B, C e D) está implementada conforme o plano, ou cada item não feito está listado no relatório com o
   motivo (pulado ou bloqueado).
2. Cada onda tem sua branch com todos os commits, e a última contém os documentos.
3. Na ponta da última branch: suítes inteiras do Frontend e do Backend verdes, `nuxt build` com saída 0 e `git status`
   limpo.
4. `PHASE5_DECISIONS.md` e `PHASE5_OVERNIGHT_REPORT.md` escritos e commitados.
5. Nenhum push, nenhum PR, nenhuma mudança na `main` e nenhuma chamada real ao Gemini.
