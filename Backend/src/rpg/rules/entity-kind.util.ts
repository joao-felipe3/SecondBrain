/**
 * Chefe de Fase: a tarefa de marco ou a mais difícil (4). O `rtmRisk` fica de fora: ele só diz que a tarefa não tem
 * vínculo com projeto nem com a jornada, e isso vale para toda tarefa criada à mão. O mural repete esta regra em
 * `isBossTask`, e um teste do Frontend compara as duas.
 */
export function classifyEntityKind(task: {
  milestoneId?: string | null;
  difficulty?: number | null;
}): 'boss' | 'encounter' {
  return task.milestoneId || Number(task.difficulty ?? 0) >= 4 ? 'boss' : 'encounter';
}
