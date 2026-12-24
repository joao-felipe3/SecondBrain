# ADR-029: Ajuda para começar a tarefa adiada, pelo mural

- **Status**: ✅ Aceito (23/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

O item 18 da Fase 15B pede uma intervenção guiada para ansiedade ou vontade de evitar, registrando qual funcionou. As três
formas já eram oferecidas na conversa do fim do dia, mas não na hora em que a pessoa trava. Faltava decidir onde a ajuda começa.

## Decisão

- A folha do mural ganha o botão **"Difícil começar?"**, e só quando a tarefa foi adiada **duas vezes**. Não há notificação. No
  uso comum a pessoa move a folha sem abrir a tarefa, então a ajuda precisa aparecer ali.
- O botão abre a tarefa na aba **"Começar"**, que só existe nessas tarefas. A primeira versão era um cartão no alto do
  formulário: destoava do papel e só era vista por quem abria a tarefa.
- O botão toma o lugar da etiqueta "Decompor", que avisava a mesma coisa e não era clicável.
- São três jeitos: um passo minúsculo, só olhar por 2 minutos e planejar o obstáculo (o WOOP que já existia). A ordem
  deles se ajusta às respostas da pessoa ([ADR-034](034-learning-what-helps-to-start.md)).
- Depois vem uma pergunta: "Ajudou a começar?". Se a pessoa fechar a tarefa antes, o botão da folha passa a perguntar isso.
- Quando ajuda, ou quando a pessoa dispensa, o botão só volta se a tarefa for **adiada de novo**. Se não ajudou, a aba oferece
  outro jeito.
- Ela está no painel "Por que o app sugeriu isso?", com o motivo e a caixa de desligar. Desligada, a etiqueta "Decompor" volta.
- Só a categoria e a resposta são guardadas. O passo que a pessoa escreve não sai da tela.
- Ela não bloqueia nada, não muda a tarefa e não mexe no jogo. Os 2 minutos são um relógio na própria aba, e não um sprint
  do Pomodoro, que contaria como sessão.

## Onde no código

- `Backend/src/mirror/rules/start-help.util.ts`: quando aparece, e `STUCK_POSTPONES`, que vale também para as técnicas.
- `start_helps`: cada uso ou dispensa. `GET /mirror/start-help` lê todas de uma vez; `POST /mirror/start-help/:taskId` guarda.
- `Frontend/features/mirror/components/StartHelpTab.vue`: a aba, no computador e no celular. O estado que a folha e a aba
  dividem fica em `composables/useStartHelps.ts`.
- "O que tem ajudado", na aba "Padrões", soma estas respostas às da conversa do fim do dia.

## Consequências

- A tarefa concluída sem responder fica sem registro; a conversa do fim do dia ainda pode perguntar.
- Com o WOOP desligado nas configurações, sobram dois jeitos.
