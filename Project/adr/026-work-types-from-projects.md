# ADR-026: Tipo de trabalho herdado do projeto

- **Status**: ✅ Aceito (23/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

A periodização da Fase 15 (itens 22, 23 e 28) separa o trabalho por "atributo cognitivo". As etiquetas não servem de origem:
só as tarefas geradas pela IA têm, e o formulário não deixa colocar.

## Decisão

- São quatro tipos: escrita, estudo, execução e manutenção. Não há lista personalizada, porque muitos tipos deixariam pouco
  histórico em cada um.
- Na tela o nome é **tipo de trabalho**. "Atributo" se confundiria com a ficha do herói.
- O tipo de uma tarefa é, nesta ordem: o escolhido nela; manutenção, se é um cuidado da rotina; o do projeto; ou **sem tipo**.
- O app não adivinha. Ele mostra quanto do tempo está sem tipo.
- O tipo é resolvido na leitura e não é copiado para a tarefa. Mudar o projeto vale também para o que já foi feito.

## Onde no código

- `Backend/src/shared/domain/work-type.ts`: a lista e `resolveWorkType`.
- `workType` em `tasks` e em `projects`; `null` desfaz a escolha.
- `Frontend/composables/utils/workType.ts`: os nomes e o que a tarefa herda.
- `GET /mirror/load`, campo `byType`: o tempo dos últimos 7 dias por tipo.

## Consequências

- Escolher uma vez por projeto basta para quase tudo, sem gastar crédito de IA.
- Um projeto misturado pede a troca à mão em algumas tarefas.
- O projeto Cotidiano não abre na Biblioteca, então as tarefas avulsas ficam sem tipo até a pessoa escolher em cada uma.
