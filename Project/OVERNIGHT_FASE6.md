# 🌙 Fase 6 — execução durante a noite (Ondas 0 a D)

> Criado em 04/12/2026. Roteiro para um agente autônomo executar sem supervisão via `/goal`.
> A referência técnica é `Project/PHASE6_GAMIFICATION_PLAN.md` (leia inteiro antes de começar). Este arquivo diz
> **como trabalhar à noite**: o que fazer, em que ordem, o que nunca fazer e como registrar o que ficou de fora.

## Objetivo

Implementar as Ondas **0, A, B, C e D** da Fase 6, nesta ordem, em branches empilhadas, com testes e commits locais.
De manhã devem existir dois documentos: `Project/PHASE6_PENDING_DECISIONS.md` e `Project/PHASE6_OVERNIGHT_REPORT.md`.

**O usuário não está disponível, e nada pode ficar parado esperando resposta.** Desta vez a regra muda em relação à
Fase 5: **você não toma decisões de produto no lugar do usuário.** Quando um item depende de uma escolha que o plano
não resolve, **implemente tudo o que não depende dela, deixe de fora só a parte que depende e registre essa parte em
`PHASE6_PENDING_DECISIONS.md`**. Depois siga para o próximo item. O documento de pendências é a lista do que ainda
não foi implementado e do que o usuário precisa decidir para terminar.

## Ponto de partida

- Parta da branch `docs/phase6-plan`, que tem o plano e este roteiro e **ainda não foi mergeada na `main`**.
- Leia também: `CLAUDE.md` (use o grafo `graphify` para perguntas de estrutura e busca de texto para o resto), a seção
  "Fase 6" de `Project/REQUISITOS.md`, `Frontend/README.md` e o `Project/PHASE5_PRODUCTIVITY_PLAN.md` (padrões de
  configurações, eventos e testes que a Fase 6 repete).
- **Mudanças conhecidas na árvore de trabalho.** O `git status` pode mostrar só isto: 4 specs do Backend modificadas
  (`day-plan-explain-ai.service.spec.ts`, `day-plan.service.spec.ts`, `day-plan.util.spec.ts`,
  `settings.service.spec.ts`) e 4 documentos apagados em `Project/` (`FRONTEND_REFACTORING_PLAN.md`,
  `OVERNIGHT_FASE5.md`, `PHASE5_DECISIONS.md`, `PHASE5_OVERNIGHT_REPORT.md`). **Não os toque, não os adicione e não os
  restaure.** Se aparecer qualquer outra mudança, pare e relate.
- **Antes de mexer em qualquer coisa:** confirme a branch, rode as suítes inteiras e anote as contagens de testes
  (Frontend e Backend) para o relatório. Se a base já estiver vermelha, pare e relate.

## Regras (valem para tudo)

1. **Git.** Nunca trabalhe na `main`. **Sem push, sem PR e sem merge**, sem `--force`, sem apagar branches, sem
   `git reset --hard` e sem `checkout --` em arquivos que não sejam seus. Não pule os hooks (`--no-verify`). Use
   `git add` com caminhos explícitos, **nunca** `git add -A` nem `git add .`. O usuário revisa e envia de manhã.
2. **Branches empilhadas**, uma por onda, cada uma partindo da anterior:
   - `feat/phase6-wave-0` (de `docs/phase6-plan`)
   - `feat/phase6-wave-a` (da 0)
   - `feat/phase6-wave-b` (da A)
   - `feat/phase6-wave-c` (da B)
   - `feat/phase6-wave-d` (da C)
3. **IA real: proibido.** Os créditos do Gemini são finitos e já acabaram uma vez (HTTP 402). A economia do jogo é
   só regra; nenhum teste nem comando chama o Gemini (sempre simule `GeminiExecutorService`). Não suba o Backend com
   a chave real. O relatório de legado (item 14) é montado por regras, sem IA.
4. **Não tocar em:** `Backend/.env`, `Frontend/.env`, `.husky/`, `.github/`, `Frontend/art-source/` e
   `Frontend/public/` (nenhuma arte nova: a ficha usa selos, medalhas, pergaminhos e ícones existentes). Também não
   mude versões do Nuxt, dos lockfiles e de dependências. **Não adicione dependências** e não rode `npm install`
   completo no Frontend. Se um item exigir dependência nova, deixe-o de fora e registre nas pendências.
5. **Dados reais.** Não rode migração, `rebuild` nem script contra o banco de verdade. A migração retroativa (Onda 0)
   é escrita e testada com `mongodb-memory-server`, mas **não é executada**. Não altere nem apague campos de
   esquemas existentes; só acrescente campos com padrão.
6. **Servidores.** Não mexa na porta 3000. Se precisar ver a interface, suba o Nuxt na **3015** e encerre ao terminar.
7. **Não commitar:** `.env`, `*.lnk`, `*-expandido.png` nem nada gerado (`.output`, `dist`, `coverage`).
8. **Verificação antes de cada commit** (deixe tudo passando):
   - **Backend:**
     - `npx jest --silent` (suíte inteira);
     - `npx tsc --noEmit`;
     - `npx eslint` nos arquivos alterados.
   - **Frontend:**
     - `npx vitest run` (suíte inteira);
     - `npx vue-tsc --noEmit`, olhando só os arquivos que você tocou. Existem erros antigos em outros arquivos; não
       os "conserte" de carona;
     - ao **fechar cada onda**, `npx nuxt build` com saída 0.
   - **Rode o vitest pelo PowerShell**, com o diretório começando em `C:\` maiúsculo. Pelo Git Bash o caminho vira
     `c:` minúsculo e o vitest falha com "failed to find the runner".
9. **Módulos Nest:** todos os `import` no topo do arquivo, antes de qualquer `const`. Um import depois de
   `const ...Feature = [...]` derruba o servidor com "Cannot access ... before initialization", e os testes unitários
   não pegam isso. Cada módulo novo ganha um teste que carrega o módulo, como
   `tests/unit/projects/projects.module.load.spec.ts`. Ao fechar cada onda, suba o app inteiro contra
   `mongodb-memory-server` e confirme que ele inicia.
10. **Testes primeiro nas regras** (pontuação, curva de nível, HP, streak, congelamento, sorteio, decaimento): função
    pura primeiro, depois serviço, depois tela. Nos pontos de regra, **quebre o código de propósito** (inverta uma
    comparação, tire um limite) e confirme que algum teste falha. Depois restaure o arquivo, respeitando CRLF ao
    aplicar a quebra por script.
11. **Commits pequenos**, um por item ou etapa, com mensagem em inglês no padrão do repositório
    (`feat(gamification): ...`). Linhas de até 100 caracteres, incluindo o corpo (o commitlint barra). A mensagem
    termina com a linha `Co-Authored-By` do seu modelo. O hook de commit roda o Prettier: deixe-o formatar e confira
    que não sobrou arquivo modificado. Se o editor reformatar arquivos que você não tocou, descarte essas mudanças.
12. **Interface:**
    - textos em **português**, no estilo da guilda;
    - reaproveite os componentes existentes (`ScrollPanel`, `NoticeHost`, `ConfirmHost`, `UiWaxSeal`,
      `UiRibbonMedal`, som de moedas);
    - comentários de código em português;
    - cada tela nova precisa de layout móvel onde a sala já tenha versão móvel;
    - a janela do usuário é mais larga que 16:9: não presuma palco 16:9 nem use `overflow: hidden` que corte a arte;
    - nada de brilho de contorno em objeto que não é clicável.
13. **Disco.** O disco C vive quase cheio. Antes de cada build confira o espaço livre. Abaixo de **5 GB**, apague só
    o que você gerou (`Frontend/.output`, `Backend/dist`) e confira de novo; se continuar abaixo, **pare** e relate.
14. **Travou?** Faça no máximo três tentativas de correção por problema. Depois disso, desfaça só o que ficou pela
    metade e registre o que descobriu no relatório (é problema técnico, não pendência de decisão). Siga para o
    próximo item.
15. Mantenha o repositório **consistente a cada commit**. Se faltar contexto ou tempo, pare na fronteira de um item,
    deixe tudo passando, escreva os documentos e termine. Parar cedo e bem vale mais que terminar quebrado.

## Decidir, adiar ou deixar provisório

Classifique cada escolha que aparecer. **Na dúvida entre duas categorias, use a mais restritiva** (C acima de B, B
acima de A).

### A · Decida sozinho, sem registrar

Detalhes técnicos internos que o usuário não vê e que seguem um padrão já existente no código: nomes de arquivos,
classes e campos; pastas; índices; formato de DTO; divisão em funções; como testar. Siga os padrões da Fase 5
(`settings.defaults.ts` espelhado no `useSettings.ts`, eventos em `*.events.ts`, listeners com `@OnEvent`).

### B · Implemente com valor provisório e registre

São números de balanceamento que o plano deixa em aberto e sem os quais o mecanismo não roda nem pode ser testado:

- a curva de nível;
- XP e moedas por tarefa e por pomodoro;
- o multiplicador de foco profundo;
- a chance e o tamanho do bônus por faixa;
- o limiar da "rajada de triviais" e o decaimento;
- os dias de baixa conclusão do modo vitórias pequenas;
- o HP máximo e a recuperação;
- os critérios numéricos das conquistas.

Regras para eles:

- Todos ficam **num único lugar** (`reward-rules.util.ts` ou as configurações), nunca espalhados.
- Os testes de tabela não podem depender do valor exato da constante, e sim do comportamento: "difícil rende mais que
  fácil", "nível sobe na virada".
- Recursos de sorte, escassez ou perda que o plano não manda ligar **nascem desligados**: a recompensa variável é
  `off`. Isso não vale para o HP: as penalidades leves já foram decididas como **ligadas**.
- Liste cada valor na seção "Valores provisórios" das pendências, com o valor usado, o arquivo e a linha.

### C · Não implemente a parte que depende; registre

São escolhas de produto e de tela que mudam o que o usuário vê ou como ele usa o app e que o plano não resolve. As já
conhecidas estão na seção 11 do plano:

- **Onde fica a loja no saguão.** Faça o Backend, o composable e o componente da loja com testes, mas **não crie um
  ponto de entrada novo no saguão**.
- **Se o check-in aparece fora do saguão** (mural, tela de foco). Faça o check-in no saguão e no painel do pomodoro,
  como o plano manda; o resto fica pendente.

Também entram aqui:

- qualquer leitura ambígua do plano em que duas interpretações razoáveis dão telas ou regras diferentes;
- remover ou mudar o comportamento de algo que o usuário já usa e que o plano não manda mudar;
- qualquer texto que prometa algo ao usuário (por exemplo, o que acontece quando ele "perde");
- tudo da lista "nunca decida sozinho" abaixo.

Ao registrar, deixe o que já ficou pronto **funcionando e testado**, sem código morto quebrado. Uma peça sem entrada
na tela é aceitável; uma tela pela metade, não.

### Nunca decida sozinho (sempre categoria C)

- Mudança destrutiva de dados ou de esquema existente.
- Rota ou contrato já em uso alterado sem compatibilidade.
- Dependência nova.
- Mudança de CI ou de hooks.
- Gasto de crédito.
- Arte nova.
- Rodar algo contra o banco real.

### Formato de `Project/PHASE6_PENDING_DECISIONS.md`

Crie o arquivo no início, com estas seções:

```
# Fase 6 — pendências que precisam de decisão

> O que ainda não foi implementado porque depende de uma escolha do usuário, e os valores provisórios para revisar.
> Em cada pendência: o que falta, a pergunta, as opções, a recomendação e o que já está pronto.

## Resumo
| #   | Onda · item | Pendência (curta) | Bloqueia o quê | Esforço para terminar |

## Pendências (não implementado)

### P-NN · Onda X · item Y — título curto
- **O que ficou de fora:** a parte exata que não foi feita (o que o usuário não vai encontrar no app).
- **Pergunta:** a decisão que falta, numa frase.
- **Opções:** 2 a 4 opções, cada uma com a consequência para o usuário.
- **Recomendação:** a opção que você escolheria e por quê (só sugestão: **não implementada**).
- **O que já está pronto:** arquivos, endpoints e componentes que esperam a decisão (com caminhos).
- **Para terminar:** passos curtos depois da decisão e uma estimativa (P, M ou G).

## Valores provisórios (implementados, revise os números)
| Valor | Usado | Onde (arquivo:linha) | Efeito de aumentar ou diminuir |

## Ambiguidades resolvidas por padrão técnico (categoria A relevante)
Só as que o usuário talvez queira saber; uma linha cada.
```

Comece com as duas pendências já conhecidas (loja e check-in fora do saguão) e acrescente as que surgirem.

## Respostas prontas (não são pendências)

- **Login:** fora da fase. Tudo novo é por `userId`, vindo de `getUserId()`.
- **Personagem:** ficha no balcão (`GuildReceptionDesk.vue`), sem arte nova; acaba o XP falso (`concluídas × 100`).
- **Penalidades leves:** ligadas por padrão (`penaltiesEnabled: true`), com graça (`hpGraceHours`), perda pequena
  (`hpLossPerDay`) e HP nunca abaixo de 1. O modo Gentil e o interruptor desligam as perdas sem apagar o histórico.
- **Escopo de ciclos e loot:** versão enxuta, como está na Onda D do plano.
- **Dia local:**
  - HP, streak, missões e congelamento usam o dia local do cliente (`date` + `tzOffsetMinutes`, como os endpoints
    da Fase 5);
  - calcule sob demanda, ao ler o snapshot ou ao receber um evento, **sem cron nem agendador novo**;
  - o deslocamento de fuso pode ficar guardado nas configurações quando o cliente o envia.
- **Sorteio:** determinístico, com semente derivada da `idempotencyKey`, para o rebuild dar o mesmo resultado.
- **Migração retroativa:** endpoint ou script idempotente, testado em memória, **não executado**. Fica como pendência
  só a pergunta "rodar ou não nos dados reais".
- **Missões:** evoluem as "Missões do Dia" do balcão (`useDailyMissions.ts`), como o plano diz. Mantenha o que elas
  já mostram e acrescente recompensa e a versão semanal.
- **Loot:** reaproveita `templates` (um loot vira modelo) e liga a animação de loot já existente em
  `CompletionFeedbackModal.vue`.

## Ordem de execução

### 0. Preparação

- [ ] Confirmar a branch `docs/phase6-plan` e que o `git status` só tem as mudanças conhecidas; rodar as suítes e
      anotar as contagens.
- [ ] Criar `feat/phase6-wave-0`.
- [ ] Criar `Project/PHASE6_PENDING_DECISIONS.md` (com as duas pendências conhecidas) e
      `Project/PHASE6_OVERNIGHT_REPORT.md` (esqueleto), e commitar.

### 1. Onda 0 — Fundação (`feat/phase6-wave-0`)

Siga a seção 4 do plano, nesta ordem:

1. Módulo `gamification` registrado, com o teste que carrega o módulo.
2. Esquemas `game_ledger` e `character_state`.
3. `reward-rules.util.ts`, com testes de tabela.
4. Eventos `pomodoro.session_logged` e `task.recurring_skipped`.
5. Listeners idempotentes.
6. Snapshot `GET /character/:userId` e `rebuild`.
7. Configurações novas (Back e Front) e a seção "Gamificação" no diálogo de configurações.
8. Pausa e opt-in.
9. Migração retroativa (sem executar).
10. `motivation-map.ts` e a página "Como o jogo funciona".
11. `useCharacter`, com o balcão lendo o snapshot.

### 2. Onda A — Personagem (`feat/phase6-wave-a`, a partir da 0)

Seção 5 do plano: check-in (item 2), Ficha do Aventureiro (item 3), curva e aviso de nível (item 9), HP com graça
(item 4), modo Gentil e desligar penalidades (item 5), falas do NPC.

### 3. Onda B — Recompensas (`feat/phase6-wave-b`, a partir da A)

Seção 6 do plano: CRUD de recompensas (item 6), loja sem ponto de entrada novo (item 7, veja a pendência),
recompensa surpresa e faixas desligadas por padrão (itens 11 e 18), foco profundo (item 25), anti-gaming (item 24).

### 4. Onda C — Consistência (`feat/phase6-wave-c`, a partir da B)

Seção 7 do plano: streak diário do usuário (fonte única), missões diárias e semanais (item 10), congelar streak
(item 19), modo vitórias pequenas (item 20), conquistas (item 8).

### 5. Onda D — Ciclos e loot (`feat/phase6-wave-d`, a partir da C)

Seção 8 do plano: encerrar ciclo (item 13), relatório de legado por regras (item 14), preservar XP (item 15), loot
de conhecimento (item 16), lista de loot (item 17).

### 6. Fechamento de **cada** onda

- [ ] Suítes inteiras verdes, `nuxt build` com saída 0 e o app inteiro subindo contra `mongodb-memory-server`.
- [ ] No `REQUISITOS.md`, marque com Protótipo ✅, Frontend ✅ e Backend ✅ (ou `—`) **só os itens completos**. Um
      item com pendência fica 🔄, com uma nota que aponta a pendência (`P-NN`). **Deixe o QA em ⬜**: a conferência
      visual é do usuário. Recalcule o resumo da Fase 6.
- [ ] No `PHASE6_GAMIFICATION_PLAN.md`, marque os `[x]` feitos e anote ao lado do que ficou de fora "(pendente:
      P-NN)".
- [ ] Atualize `PHASE6_PENDING_DECISIONS.md` e faça um commit de documentação na branch da onda.

### 7. Relatório da manhã

Preencha `Project/PHASE6_OVERNIGHT_REPORT.md` e commite na branch da última onda. Conteúdo:

- Tabela por item: situação (feito, parcial por pendência, pulado por problema técnico), commit e testes novos.
- Contagem de testes antes e depois (Frontend e Backend), resultado dos builds e da subida do app.
- Branches criadas, na ordem, e os comandos para enviar e abrir os PRs empilhados.
- **O que testar à mão**, passo a passo, porque ninguém viu a interface:
  - a ficha no balcão e a subida de nível;
  - o check-in;
  - o HP depois da graça e o modo Gentil;
  - a pausa;
  - o CRUD de recompensas;
  - as missões, o streak e o congelamento;
  - as conquistas;
  - encerrar um ciclo e o legado;
  - guardar e usar um loot.
- **Pendências:** só o resumo, com um ponteiro para `PHASE6_PENDING_DECISIONS.md` e as 3 que mais travam.
- Problemas técnicos não resolvidos (regra 14), com o que foi descoberto.
- Chamadas reais ao Gemini feitas: deve ser **zero**. Se não for, diga quantas e por quê.

## Condição de término

Termine quando **todas** as condições abaixo forem verdade, ou quando uma regra de parada (disco, base vermelha,
mudança desconhecida na árvore, falta de contexto) mandar parar. Em qualquer caso, termine **sempre depois de
escrever os documentos**.

1. Cada onda (0, A, B, C e D) está implementada conforme o plano. Cada parte não feita está em
   `PHASE6_PENDING_DECISIONS.md` (por depender de decisão) ou no relatório (por problema técnico).
2. Cada onda tem sua branch com todos os commits, e a última contém os documentos.
3. Na ponta da última branch:
   - suítes inteiras do Frontend e do Backend verdes;
   - `nuxt build` com saída 0;
   - o app sobe contra `mongodb-memory-server`;
   - `git status` só com as mudanças conhecidas do início.
4. `PHASE6_PENDING_DECISIONS.md` e `PHASE6_OVERNIGHT_REPORT.md` escritos e commitados.
5. Nenhum push, nenhum PR, nenhuma mudança na `main`, nenhuma execução contra o banco real e nenhuma chamada real ao
   Gemini.
