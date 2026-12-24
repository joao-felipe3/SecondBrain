# ADR-031: Plano de 4 a 8 semanas com um projeto principal

- **Status**: ✅ Aceito (23/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

Os itens 23 e 28 da Fase 15B pedem blocos com um ou dois focos principais, o resto em manutenção e um plano pessoal de 4 a 8
semanas com métricas. Os tipos de trabalho ([ADR-026](026-work-types-from-projects.md)) saem do projeto, e a semana leve
([ADR-028](028-light-week-suggestion.md)) já existe.

## Decisão

- **Um plano por vez, e só a pessoa cria.** O principal é **um projeto**, com meta de horas de foco por semana. São opcionais um
  segundo projeto de apoio, com meta menor, e um hábito para manter. A duração é de 4, 6 ou 8 semanas.
- **A meta é sugerida** pelo que a pessoa fez nos últimos 28 dias, ou pela meta que o projeto já tem. Com menos de 28 dias de
  registro, a tela diz que é um palpite.
- **A semana conta a partir do dia em que o plano começou.** Mudar metas mantém as semanas; trocar o principal recomeça.
- **Empurrão leve no Plano do dia**, com o motivo "Do seu plano". Pesa menos que qualquer prazo e não tira nenhuma tarefa da
  lista: se nada do plano couber entre as primeiras, a melhor entra no fim. Para quando a meta da semana é cumprida e pode ser
  desligado em "Por que o app sugeriu isso?".
- **Semana ruim não gera cobrança** nem recomeça o plano. Na semana leve, a meta cai junto.
- No fim, um resumo e três opções: repetir, mudar ou parar. O plano não dá XP nem moeda.
- Mora na visão "Ritmo" da Evolução (até o [ADR-038](038-rooms-by-purpose.md), numa aba da gaveta do Gabinete do Dia). Uma linha no Gabinete e um bloco na revisão semanal levam até lá, e só o bloco da
  revisão aparece para quem não tem plano.

## Onde no código

- `Backend/src/mirror/rules/cycle-plan.util.ts`: semanas, metas e os quatro números.
- `cycle_plans`: um documento por pessoa. Rotas `GET`, `POST` e `DELETE /mirror/plan`, e `GET /mirror/plan/options`.
- `Backend/src/projects/services/planning/day-plan.util.ts`: os pesos `cycleMain` e `cycleSupport`.
- `Frontend/features/mirror/components/CyclePlan*.vue` e `Frontend/composables/useCyclePlan.ts`.

## Consequências

- O plano parado ou trocado não fica guardado. O que a pessoa fez continua no diário.
- Os tempos somam só sessões registradas no app; trabalho sem sessão conta em "Tarefas feitas", mas não em horas.
- Semanas pesadas e médias (22) e o ajuste automático (24) ficam de fora.
