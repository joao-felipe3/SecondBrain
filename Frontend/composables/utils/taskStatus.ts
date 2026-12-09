import type { Task } from '~/models/Task';

/**
 * Confere o status da tarefa contra uma lista de valores aceitos.
 *
 * O tipo `Task` lista só `todo | doing | review | done`, mas o código e os dados antigos ainda usam os nomes
 * anteriores (`completed`, `in_progress`, `pending`). Por isso a checagem aceita strings fora do tipo, sem mudar
 * o que conta como concluído, em andamento ou pendente.
 */
export function isStatus(task: Pick<Task, 'status'>, ...statuses: string[]): boolean {
  return statuses.includes(task.status as string);
}
