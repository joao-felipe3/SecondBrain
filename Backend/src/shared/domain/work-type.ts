/** Tipo de trabalho (Fase 15B, ADR-026): escrita, estudo, execução ou manutenção. */
export const WORK_TYPES = ['writing', 'study', 'execution', 'maintenance'] as const;
export type WorkType = (typeof WORK_TYPES)[number];

export const workTypeOf = (value: unknown): WorkType | undefined =>
  WORK_TYPES.find((type) => type === value);

/** O da tarefa; senão, manutenção num cuidado da rotina; senão, o do projeto. `null`: não dá para saber. */
export function resolveWorkType(
  task: { workType?: WorkType; kind?: string } | undefined,
  project?: { workType?: WorkType },
): WorkType | null {
  if (!task) return null;
  return task.workType ?? (task.kind === 'upkeep' ? 'maintenance' : (project?.workType ?? null));
}
