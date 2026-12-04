// Tarefa ⇄ modelo: copia só o que vale repetir (nome, texto, prioridade, dificuldade, esforço, projeto, passos do
// checklist e, nos hábitos, a regra de repetição). Funções puras, usadas pelo formulário da tarefa.
import type { TaskTemplate, TemplateFields } from '~/composables/useTemplates';

type ProjectLike = { _id?: string; id?: string; name?: string };

const MAX_STEPS = 10;
const HABIT_DEFAULT_RULE = { frequency: 'daily', interval: 1 };

const FREQUENCY_LABEL: Record<string, string> = {
  daily: 'todo dia',
  weekdays: 'dias úteis',
  weekly: 'toda semana',
  biweekly: 'a cada 2 semanas',
  monthly: 'todo mês',
};

/** "todo dia", "a cada 2 dias úteis"... para mostrar a regra de repetição de um hábito. */
export function habitRuleLabel(
  rule?: { frequency?: string; interval?: number; daysOfWeek?: number[] } | null,
): string {
  // "toda segunda": uma repetição semanal num dia só
  if (rule?.frequency === 'weekly' && rule.daysOfWeek?.length === 1) {
    return `toda ${['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][rule.daysOfWeek[0]!]}`;
  }
  const base = FREQUENCY_LABEL[String(rule?.frequency ?? 'daily')] ?? String(rule?.frequency);
  const interval = Number(rule?.interval) || 1;
  return interval > 1 ? `a cada ${interval}: ${base}` : base;
}

export const isHabitTask = (task: any): boolean =>
  task?.microTaskType === 'habit' || Boolean(task?.recurringRule);

/** O formulário guarda o projeto como nome; a API, como id; às vezes vem o objeto. Devolve o id, se achar. */
export function projectIdOf(value: unknown, projects: ProjectLike[]): string | null {
  if (!value) return null;
  const key =
    typeof value === 'object'
      ? ((value as ProjectLike)._id ?? (value as ProjectLike).id)
      : String(value);
  if (!key) return null;
  const found = projects.find((p) => (p._id ?? p.id) === key) ?? projects.find((p) => p.name === key);
  return found ? String(found._id ?? found.id ?? '') || null : null;
}

const stepTexts = (checklist: unknown): string[] =>
  (Array.isArray(checklist) ? checklist : [])
    .map((item: any) => String(typeof item === 'string' ? item : (item?.item ?? '')).trim())
    .filter(Boolean)
    .slice(0, MAX_STEPS);

const intOrNull = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Os campos da tarefa que o modelo repete. Nome vazio não vira modelo (devolve `null`). */
export function taskToTemplateFields(
  task: any,
  projects: ProjectLike[] = [],
): { kind: 'task' | 'habit'; fields: TemplateFields } | null {
  const name = String(task?.name ?? '').trim();
  if (!name) return null;
  const habit = isHabitTask(task);
  const description = String(task?.description ?? '').trim();

  const fields: TemplateFields = {
    name,
    priority: intOrNull(task?.priority),
    difficulty: intOrNull(task?.difficult),
    pomodorosPlanned: intOrNull(task?.pomodorosPlanned),
    projectId: projectIdOf(task?.project, projects),
    checklist: stepTexts(task?.checklist),
    ...(description ? { description } : {}),
  };
  if (habit) {
    const rule = task?.recurringRule ?? HABIT_DEFAULT_RULE;
    const days = (Array.isArray(rule.daysOfWeek) ? rule.daysOfWeek : []).filter(
      (d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6,
    );
    fields.recurringRule = {
      frequency: String(rule.frequency ?? 'daily'),
      interval: intOrNull(rule.interval) ?? 1,
      ...(days.length ? { daysOfWeek: days } : {}),
    };
    const target = intOrNull(task?.target);
    if (target) fields.target = target;
    if (task?.category) fields.category = String(task.category);
  }
  return { kind: habit ? 'habit' : 'task', fields };
}

/**
 * Preenche a tarefa (do formulário) com o modelo. O que o modelo não tem fica como está. O projeto volta como
 * nome, que é como o formulário o guarda; se o projeto do modelo não existe mais, é ignorado.
 */
export function applyTemplateToTask(
  task: any,
  template: Pick<TaskTemplate, 'kind' | 'fields'>,
  projects: ProjectLike[] = [],
) {
  const f = template.fields;
  task.name = f.name;
  if (f.description) task.description = f.description;
  if (f.priority) task.priority = f.priority;
  if (f.difficulty) task.difficult = f.difficulty;
  if (f.pomodorosPlanned) task.pomodorosPlanned = f.pomodorosPlanned;
  const project = f.projectId ? projects.find((p) => (p._id ?? p.id) === f.projectId) : undefined;
  if (project?.name) task.project = project.name;
  task.checklist = [...f.checklist];
  if (template.kind === 'habit') {
    task.microTaskType = 'habit';
    task.recurringRule = { ...(f.recurringRule ?? HABIT_DEFAULT_RULE) };
    task.target = f.target ?? 5;
    task.category = f.category ?? 'health';
  }
  return task;
}
