// Áreas da vida (Fase 17B, item 8), sem Vue: de qual área é cada projeto ou hábito e o que cada uma junta.
import { noteSummary, type Note } from './notes';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

export interface LifeArea {
  id: string;
  name: string;
}
export const MAX_AREAS = 12;
export const MAX_AREA_NAME = 30;
/** No filtro por área: só o que não tem nenhuma. */
export const NO_AREA = 'none';

interface Placed {
  areaId?: string | null;
  project?: unknown;
}

export const areaName = (areas: readonly LifeArea[], id: unknown): string =>
  areas.find((area) => area.id === id)?.name ?? '';

/** A mesma regra do servidor: a área do próprio hábito; sem ela, a do projeto. */
export function areaIdOf(
  task: Placed,
  projects: ReadonlyArray<{ _id?: string; areaId?: string | null }>,
): string | null {
  if (task.areaId) return task.areaId;
  const project = task.project ? String(task.project) : '';
  return projects.find(({ _id }) => _id === project)?.areaId ?? null;
}

/** O que vale enquanto o hábito não escolhe uma área só dele. */
export function inheritedArea(
  areas: readonly LifeArea[],
  project?: { areaId?: string | null } | null,
): string {
  const name = areaName(areas, project?.areaId);
  return name ? `${name} (do projeto)` : 'Sem área';
}

export interface AreaContents {
  projects: Array<{ id: string; name: string }>;
  habits: Array<{ id: string; name: string }>;
  notes: Array<{ id: string; name: string }>;
}

/** Projetos, hábitos e notas de cada área. Os encerrados e o Cotidiano ficam fora; o hábito aparece uma vez, não uma por dia. */
export function contentsByArea(
  areas: readonly LifeArea[],
  projects: readonly Project[],
  tasks: readonly TaskLike[],
  notes: readonly Note[] = [],
): Map<string, AreaContents> {
  const byArea = new Map(
    areas.map(({ id }): [string, AreaContents] => [id, { projects: [], habits: [], notes: [] }]),
  );
  for (const project of projects) {
    if (project.kind === 'routine' || ['completed', 'archived'].includes(project.status ?? '')) continue;
    byArea.get(project.areaId ?? '')?.projects.push({ id: String(project._id), name: project.name });
  }
  const seen = new Set<string>();
  for (const task of tasks) {
    if (task.microTaskType !== 'habit' || task.isConcluded) continue;
    const series = String(task.parentRecurringId ?? task._id);
    if (seen.has(series)) continue;
    seen.add(series);
    byArea
      .get(areaIdOf(task, projects) ?? '')
      ?.habits.push({ id: String(task._id), name: task.name ?? '' });
  }
  for (const note of notes)
    byArea.get(note.areaId ?? '')?.notes.push({ id: note.id, name: noteSummary(note).name });
  return byArea;
}

const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '');

/** "2 projetos, 1 hábito e 3 notas" */
export const contentsText = ({ projects, habits, notes }: AreaContents): string =>
  [
    count(projects.length, 'projeto', 'projetos'),
    count(habits.length, 'hábito', 'hábitos'),
    count(notes.length, 'nota', 'notas'),
  ]
    .filter(Boolean)
    .join(', ')
    .replace(/, ([^,]*)$/, ' e $1') || 'vazia';
