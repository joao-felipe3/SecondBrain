// Tipo de trabalho (Fase 15B, ADR-026): nomes e de onde ele vem, sem Vue. A regra é a mesma do servidor.
export type WorkType = 'writing' | 'study' | 'execution' | 'maintenance';

export const WORK_TYPES: ReadonlyArray<{ value: WorkType; title: string }> = [
  { value: 'writing', title: 'Escrita' },
  { value: 'study', title: 'Estudo' },
  { value: 'execution', title: 'Execução' },
  { value: 'maintenance', title: 'Manutenção' },
];

export const workTypeTitle = (value: unknown): string =>
  WORK_TYPES.find((type) => type.value === value)?.title ?? 'Sem tipo';

/** O que vale enquanto a tarefa não escolhe um tipo só dela. */
export function inheritedWorkType(kind: unknown, project?: { workType?: string | null } | null): string {
  if (kind === 'upkeep') return 'Manutenção (rotina)';
  return project?.workType ? `${workTypeTitle(project.workType)} (do projeto)` : 'Sem tipo';
}
