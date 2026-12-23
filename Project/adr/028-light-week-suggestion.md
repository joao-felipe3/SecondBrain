# ADR-028: Semana leve como sugestão

- **Status**: ✅ Aceito (23/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

O painel de carga (Fase 15B, item 26) mostra quando a semana está pesada, mas só dava um conselho em texto. O item 22 pede
semanas leves. Faltava decidir se o app só sugere, se muda o plano sozinho ou se fica no texto.

## Decisão

- O app **sugere** e a pessoa aceita com um toque, na aba "Carga". Nada muda sem isso, e não há notificação nem janela.
- A sugestão aparece quando a carga recente está bem acima do costume, ou depois de três semanas seguidas acima dele. Nas três
  semanas, o costume é o de **antes** delas, que precisa do mesmo histórico mínimo (28 dias): são 49 dias no total.
- Aceitar encolhe só a **capacidade** do Plano do dia para 70%, por 7 dias. Nenhuma tarefa ou prazo muda, e o jogo não ganha nem
  perde nada.
- Ela e o Survival não se somam: vale o menor. O Berserk aceito aumenta a partir da capacidade já reduzida.
- Recusar, ou encerrar antes, silencia a sugestão até o fim daqueles 7 dias.

## Onde no código

- `Backend/src/mirror/rules/light-week.util.ts`: quando sugerir, `LIGHT_WEEK_TUNING` e a conta com o modo do dia.
- `light_weeks`: a última escolha de cada pessoa. `LightWeekModule` fica à parte para o Plano do dia usar sem o Espelho inteiro.
- `GET /mirror/load`, campo `lightWeek`; `POST /mirror/light-week` com `accept`, `decline` ou `end`.
- `Frontend/composables/useLightWeek.ts`: o período, dividido entre o painel e o Plano do dia.

## Consequências

- A placa do orçamento diz "Semana leve: 70%", para a capacidade menor nunca ser um mistério.
- Sem internet, e antes da primeira resposta do servidor, o plano local usa a capacidade cheia.
- Só existe a semana leve. Semanas pesadas e médias planejadas e dias de recuperação continuam abertos.
