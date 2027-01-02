# ADR-040: Chaves de fora, uma para cada entrada, e o que o Claude pode fazer

- **Status**: ✅ Aceito (25/12/2026), revisto em 31/12/2026 (o Claude também edita e apaga tarefas) e em 01/01/2027 (cria e edita projetos, e escreve na Academia)
- **Domínio**: Backend, Frontend e Desktop

## Contexto

A Fase 17B pede entradas de fora do app: anotar de qualquer programa do Windows (item 13) e conversar com o app pelo Claude (item 25).
Quem entra assim não passa pela tela de login, e a credencial do Guardião ([ADR-025](025-single-owner-session.md)) não serve: ela abre o
que o Guardião usa, e cancelá-la pararia o Guardião junto.

## Decisão

### Uma chave para cada entrada

| Chave          | Abre                       | Permite                                                      |
| -------------- | -------------------------- | ------------------------------------------------------------ |
| Captura rápida | `POST /outside/brain-dump` | Pôr um item na Descarga. Não lê nada, nem o que ela criou    |
| Claude         | `/mcp`                     | Consultar e criar; editar tarefas e projetos; apagar tarefas |

- A pessoa cria e cancela cada uma em Configurações, Vigília e privacidade. Cancelar uma não mexe nas outras.
- O segredo aparece uma vez, e o servidor guarda só o hash. Trocar a senha do dono cancela todas.
- **A rota de fora sempre pede a chave dela**, mesmo no computador, onde a API não pede sessão. Sem isso, cancelar a chave ou desligar a
  leitura das notas não teria efeito no uso local. A sessão do navegador também não abre essas rotas.
- **Chave criada com a API aberta deixa de valer quando ela passa a pedir sessão.** Antes disso, qualquer um na mesma rede poderia ter
  criado uma. A tela diz que ela venceu.

### O que o Claude vê

- Consulta o dia, as tarefas, os projetos e a Descarga. Cria tarefa, projeto, nota e item da Descarga.
- Edita e apaga tarefas (31/12/2026): sem isso, um erro do próprio Claude só se corrigia à mão, tarefa por tarefa. Apagar manda para a
  lixeira (30 dias), hábito não se apaga por aqui, e não há ferramenta para concluir nem para mudar notas ou a Descarga.
- Cria projeto (01/01/2027), para um grupo de tarefas que cresceu virar projeto. Nasce vazio, com prazo obrigatório, e nome repetido é
  recusado.
- Cria projeto de estudo (01/01/2027, Fase 18, item 31): com os capítulos e as horas por semana, `criar_projeto` cria as tarefas e a
  trilha ligada a elas, com as chaves de privacidade padrão, que voltam na resposta para a pessoa ver. O que dá para recusar é
  recusado antes de criar. `listar_projetos` mostra a trilha e `ver_trilha` mostra o prazo e o ritmo do projeto, sempre pelas chaves da
  trilha. Mudança feita depois no plano só entra na trilha pelo app, com a prévia.
- Liga o estudo a um projeto que já existe (02/01/2027, Fase 18, item 31): `ligar_estudo` recebe todos os capítulos, aproveita a tarefa de
  mesmo nome sem mudá-la e cria as que faltam. Só os capítulos viram módulo: as outras tarefas e as etapas da EAP ficam fora da trilha,
  e a pessoa as traz de volta no app se quiser. Com a trilha pronta, é recusado. Se falhar no meio, chamar de novo não repete tarefas.
- Edita projeto (01/01/2027): nome, descrição, início, prazo, área e a situação, só entre pendente e em andamento. Concluir pede o
  desfecho nas Crônicas e arquivar tira as tarefas do mural, então os dois ficam no app. Apagar também: pode levar as tarefas junto, sem
  passar pela lixeira. O Cotidiano não muda por aqui.
- Escreve na Academia (01/01/2027, Fase 18, item 25): cria trilhas e módulos, guarda resumos, e cria e corrige flashcards, para o que a
  pessoa anota virar revisão. Apagar, revisar e concluir ficam no app. Valem as chaves da trilha: com a IA desligada ela não existe para o
  Claude, e a situação dos módulos só sai com o histórico liberado. As anotações do módulo são notas e seguem a regra abaixo.
- **Ler as notas começa desligado.** A pessoa liga na chave, e a mudança vale no pedido seguinte. Desligado, as ferramentas de leitura nem
  aparecem.
- **A nota particular nunca sai.** A consulta ao banco já a deixa de fora, e pedir pelo id responde como se ela não existisse.
- O que ele consulta vai para a Anthropic, como numa conversa. A tela diz isso antes de criar a chave.
- Nome de projeto ou de área que não existe, ou que serve para dois, volta com a lista dos que existem. Nada é escolhido por aproximação.

### O servidor MCP fica dentro do Backend

Um endereço HTTP sem sessão, com o SDK oficial. Cada pedido monta um servidor com as ferramentas que a chave permite, responde e acaba.
A regra de criar tarefa ou nota é a mesma das telas.

### O atalho do Windows fica no Guardião

Ctrl+Alt+D abre uma linha sobre qualquer programa. O Guardião já mora na bandeja e já guarda segredo cifrado.

- O texto é gravado, cifrado, antes de a janela fechar. Só sai da fila quando o servidor o aceita: chave cancelada, servidor antigo ou
  falta de internet não o perdem.
- A fila é separada da do Guardião, que descarta o recusado e o que passa de 500.
- A chave só vale para o servidor em que foi criada. Trocar o endereço em Conexão não a manda para outro lugar.
- Sem a chave, a tecla não é tomada dos outros programas. Se outro já a usa, a janela avisa, e o menu da bandeja faz o mesmo.

### Junto, nas notas

Quando a mesma nota muda em dois aparelhos e uma das versões é particular, a cópia guardada ao lado também fica particular.

## Onde no código

- `Backend/src/shared/auth/`: `outside-keys.service.ts`, `outside-key.decorator.ts` (`@OutsideKeyRoute()`) e `session.guard.ts`.
- `Backend/src/outside/`: `capture.controller.ts`, `mcp.service.ts` e `study-tools.ts` (as ferramentas), `assistant.service.ts` e
  `study-assistant.service.ts` (o que elas fazem).
- `Frontend/features/session/components/OutsideKeys.vue`.
- `Desktop/src-tauri/src/capture.rs` e `Desktop/ui/capture.html`.

## Consequências

- Uma chave nova de outro tipo é um valor a mais em `OUTSIDE_KEY_KINDS`, com a lista de rotas dela no teste.
- O texto das tarefas chega ao Claude como conteúdo. O servidor avisa que não é instrução, e o pior que uma frase maldosa conseguiria aqui
  é criar notas, criar ou editar projetos, e criar, editar ou mandar tarefas para a lixeira.
  Uma edição não tem como desfazer: o cliente do MCP recebe o aviso de que a ferramenta é destrutiva.
- O Claude Code conecta com um comando que leva a chave. O Claude do navegador e do celular exige OAuth e um endereço público: fica para
  depois da hospedagem.
- Compartilhar do celular e voz usam a mesma chave de captura, também depois da hospedagem.

## Alternativas

- **Usar a credencial do Guardião.** Abriria mais do que cada entrada precisa e não daria para cancelar uma só.
- **Um programa MCP separado, no computador.** Mais uma coisa para instalar e atualizar, com a mesma chave guardada em outro lugar.
- **Um atalho do próprio Windows que abre o site.** Demora a abrir, tira a pessoa do que ela fazia e não funciona sem o servidor.

## Validação

- `outside.integration.spec.ts` (chaves, captura, notas desligadas, particulares e lixeira) e `auth-everywhere.integration.spec.ts` (cada
  chave só abre a lista dela).
- `outside-keys.spec.ts` no Frontend e os testes de `capture.rs`.
- O Claude Code conectou com a chave num servidor de teste. O atalho foi testado no Windows com o servidor no ar, fora do ar e de volta.
