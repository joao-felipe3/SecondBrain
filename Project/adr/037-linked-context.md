# ADR-037: As ligações entre tarefas e projetos vêm do que já está registrado

- **Status**: ✅ Aceito (24/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

O item 25 da Fase 16 pede um grafo de projetos e tarefas, com o recorte que importa para a IA. A conversa do projeto recebia os
pacotes da EAP, o ritmo e os riscos, mas nenhuma tarefa, e não sabia dos outros projetos. As ligações já existem no app, espalhadas:
dependências, subtarefas, plano das semanas e lugares de trabalho confirmados.

## Decisão

- **Sem um grafo guardado à parte**: as ligações são lidas do banco a cada pergunta. Uma cópia teria de ser mantida em dia, e o volume
  de uma pessoa não pede isso.
- **Só fatos registrados**: nada de ligação adivinhada por IA ou por nomes parecidos. Um projeto se liga a outro por dependência entre
  tarefas, por dividirem o plano das semanas, por usarem o mesmo repositório, pasta ou documento, ou por ser citado na pergunta.
  Site e programa não contam, porque são comuns a quase tudo. O projeto da rotina também não.
- **Recorte pequeno**: até 6 tarefas do projeto e 3 projetos ligados. Entram as que têm palavras da pergunta e, nas vagas que sobram,
  as que estão em andamento, livres e destravam mais. Cada tarefa leva a situação, o prazo, de que depende, o que ainda vem antes e
  quem depende dela.
- **Com a fonte**: a IA diz quais usou, por número, e a tela mostra o nome e o motivo que o servidor tem.
- **Fora da pesquisa na web**: numa pergunta com web, nem as ligações nem as respostas que saíram delas vão junto.
- **Não depende da memória** ([ADR-035](035-memory-of-what-was-done.md)): vão nomes, situação, prazos e o motivo da dependência, sem a
  descrição das tarefas nem o endereço do lugar.
- **A narrativa do jogo fica de fora**: o texto original também a citava. O recorte serve às decisões sobre o projeto.

## Onde no código

- `Backend/src/projects/chat/linked-context.util.ts` (as regras) e `linked-context.service.ts` (as leituras).
- Prompt `projects.chat`, versão 3. Campo `linked` em `project_chat_messages`.
- `Frontend/features/projects/components/pages/ProjectChatPage.vue`.

## Consequências

- Quem não registra dependências nem lugares vê poucas ligações entre projetos; as tarefas do próprio projeto entram de todo jeito.
- A escolha das tarefas usa palavras, não sentido: uma pergunta com outras palavras cai nas próximas a fazer.
- O nome de uma tarefa ou de um projeto apagado continua nas respostas antigas da conversa.
- Não há tela nova para ver o grafo. O "Mapa de Dependências" já mostra as ligações dentro de uma onda.
