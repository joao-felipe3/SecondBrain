# ADR-036: O plano da noite sugere, a pessoa decide

- **Status**: ✅ Aceito (24/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

A Fase 16 (itens 1, 2, 5, 23, 26 e 27) pede um agente que planeje o dia de madrugada, com até 3 focos, justificativa e Energia
estimada, e que a mesma entrada dê sempre o mesmo plano. O texto original falava num agente ReAct, em que a IA escolhe e chama as
funções do servidor.

## Decisão

- **Só sugere**: o dia não muda até a pessoa aceitar. Ela também pode trocar um foco, ignorar ou voltar atrás.
- **Uma regra escolhe, não a IA**, no lugar do agente ReAct. Vem primeiro o que a pessoa deixou preparado ao encerrar o dia, depois a
  pontuação do Plano do dia (prazo, prioridade, andamento, onda, dependências) e um empurrão para o que ficou de ontem. Manutenção e
  tarefa bloqueada não viram foco.
- **Limites**: 3 focos, o tempo livre da rotina com 20% de folga, e a Energia menos o que a rotina gasta. O que vence hoje, já venceu
  ou foi preparado entra mesmo com pouca Energia.
- **A IA só escreve o motivo**, com um pedido por noite. Recebe o nome e as razões de até 5 tarefas, e o pedido fica guardado. Sem
  ela, o motivo são as próprias razões da regra. A chave "Explicar o plano do dia com IA" também desliga esse pedido.
- **Às 4h, pela fila** ([ADR-033](033-background-jobs-and-app-changes.md)). Com o servidor desligado, monta quando ele voltar. Cada
  trabalho marca o da noite seguinte antes de começar, para uma falha não interromper os próximos.
- **Guarda a entrada, não o resultado**: tarefas, pontos, semente e versão da regra. A tela refaz a conta com a hora, a rotina, a
  Energia do check-in e as tarefas ainda abertas. Ao aceitar, guarda também o que valeu naquela manhã, e a conta pode ser repetida.
- **Aceitar** grava a distribuição do dia e entra na lista do que o app mudou, com o que a pessoa tirou. Desfazer só vale enquanto o
  dia estiver como o app deixou.
- **Some** quando a pessoa já montou o dia ou quando não há mais tempo livre. Tem chave própria no painel "Por que isto?".

## Onde no código

- `Backend/src/projects/services/planning/night-plan.util.ts` (a regra) e `night-plan.service.ts`; coleção `night_plans`, por 90 dias.
- `GET` e `POST /day-plan/night`.
- `Frontend/features/day/components/NightPlanCard.vue` e `composables/useNightPlan.ts`: no pergaminho da sala e no alto do dia no
  celular.

## Consequências

- Mudar a escolha dos focos pede subir `NIGHT_PLAN_VERSION`. As sugestões ainda abertas passam a usar a regra nova.
- Uma tarefa maior que todas as janelas pode ser foco, mas fica sem horário: o dia não divide uma tarefa em duas janelas.
- Enquanto não há login, a fila monta só para o usuário padrão.
- Os pesos vieram do Plano do dia e ainda não foram conferidos com uso real.
