// O preço de uma recompensa contado em trabalho, para as moedas mostrarem o que custou merecer.

/** Quanto rendem uma tarefa média e um foco de 25 min; o Backend confere (`reward-rules.util.spec.ts`). */
const TASK_COINS = 8;
const FOCUS_COINS = 3;
/** Parte do preço contada em tarefas; o resto vira focos. */
const TASK_SHARE = 0.55;

const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '');

/** `25` vira "cerca de 2 tarefas médias e 3 focos". É uma ordem de grandeza: bônus e pesos mudam o valor real. */
export function priceInWork(price: number): string {
  const tasks = Math.round((price * TASK_SHARE) / TASK_COINS);
  const focuses = Math.max(0, Math.round((price - tasks * TASK_COINS) / FOCUS_COINS));
  const parts = [count(tasks, 'tarefa média', 'tarefas médias'), count(focuses, 'foco', 'focos')].filter(
    Boolean,
  );
  return parts.length ? `cerca de ${parts.join(' e ')}` : 'menos de um foco';
}
