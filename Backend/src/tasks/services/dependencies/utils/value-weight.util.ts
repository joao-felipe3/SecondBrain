/**
 * Peso de valor de uma tarefa, para a contribuição na hierarquia e a aba Valor. Mesma conta que gravava `experience`
 * na tarefa antes da Fase 7 (prioridade x 2 + dificuldade x 5), agora calculada na leitura: o campo virou legado e a
 * recompensa de verdade sai do jogo (P-06). Assim a contribuição das tarefas novas não cai para zero.
 */
export function taskValueWeight(
  task: { priority?: unknown; difficult?: unknown } | null | undefined,
): number {
  const priority = Number(task?.priority) || 0;
  const difficult = Number(task?.difficult) || 0;
  return priority * 2 + difficult * 5;
}
