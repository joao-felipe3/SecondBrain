# ADR-032: Ajustar a semana que não cabe, uma proposta por vez

- **Status**: ✅ Aceito (23/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

O item 24 da Fase 15B pede que o plano se ajuste quando a semana não sai como esperado, com justificativa e a opção de recusar. O
app já sugeria novo dia para tarefa atrasada ou que vence hoje ou amanhã, e segurava tarefas pesadas em dia de pouca energia.
Nada olhava a semana inteira.

## Decisão

- O app compara **o que vence até cada um dos próximos 7 dias**, mais o que falta da meta do plano
  ([ADR-031](031-cycle-plan.md)), com o tempo livre até lá. Dia cheio não é aperto se der para adiantar.
- Só quando não cabe, uma linha aparece no Gabinete do Dia e abre até **três propostas** na aba "Plano". Cada uma traz o motivo,
  "Aceitar" e "Ignorar". Sem notificação, e **nada muda sem o toque**.
- As propostas são duas: **baixar a meta do plano só nesta semana** e **passar uma tarefa para outro dia**. A meta vem primeiro,
  por ser escolha da pessoa e não um prazo.
- Vai para depois a tarefa que menos faz falta: não começada, fora do plano e de menor prioridade. Hábito, tarefa que libera
  outra e data depois do prazo do projeto ficam de fora.
- **Aceitar não conta como adiamento.** Seguir o conselho do app não vira sinal de procrastinação nem abre "Difícil começar?".
- Dá para desfazer logo depois. O que foi ignorado ou desfeito não volta por 7 dias, e a sugestão inteira pode ser desligada em
  "Por que o app sugeriu isso?".
- Não mexe em XP, moeda nem Aventura.

## Onde no código

- `Backend/src/projects/services/planning/week-fit.util.ts`: a conta, a escolha das propostas e `WEEK_FIT_TUNING`.
- `GET` e `POST /day-plan/week`. Ao aceitar, o servidor refaz a conta e recusa (409) o que não for igual ao que a pessoa leu.
- `week_adjustments`: o que foi ignorado e o último ajuste, um documento por pessoa. A meta menor fica em `cycle_plans.eased`.
- `TasksWriteService.update(..., { advised: true })`: muda a data sem contar adiamento.
- `Frontend/features/mirror/components/WeekFit*.vue` e `Frontend/composables/useWeekFit.ts`.

## Consequências

- Tarefa sem prazo e tarefa atrasada ficam fora da conta, e a tela diz quantas são. A atrasada tem o próprio "Replanejar".
- O app não sabe se um prazo é fixo. Por isso cada proposta mostra a data atual e a nova.
- Para hoje vale o dia inteiro, senão toda noite com uma tarefa aberta pareceria um aperto da semana.
- Dividir ou encurtar tarefas, e reagir a dias seguidos de energia baixa, ficam de fora.
