import type { ProjectRepository } from '../repositories/project.repository';
import type { ProjectRecord } from './project.types';

/**
 * O projeto padrão das tarefas do dia a dia ("lavar a louça"): um só, criado na primeira vez que é pedido.
 * Não tem prazo de verdade, ondas nem WBS; as telas de metas o escondem.
 */
export async function ensureRoutineProject(projects: ProjectRepository): Promise<ProjectRecord> {
  const now = new Date();
  const farAway = new Date(now);
  farAway.setFullYear(farAway.getFullYear() + 100);
  return projects.findOrCreate(
    { kind: 'routine' },
    {
      kind: 'routine',
      name: 'Cotidiano',
      description: 'Tarefas do dia a dia, sem prazo próprio.',
      color: '#8a6d3b',
      startDate: now,
      deadline: farAway,
      plannedHours: 0,
      shortTermGoal: '-',
      midTermGoal: '-',
      longTermGoal: '-',
      status: 'active',
    },
  );
}
