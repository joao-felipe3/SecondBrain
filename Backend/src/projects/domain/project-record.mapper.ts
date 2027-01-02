import { workTypeOf } from '../../shared/domain/work-type';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import {
  compact,
  dateOf,
  idOf,
  numberOf,
  textListOf,
  textOf,
  toPlain,
} from '../../shared/persistence/plain';
import {
  BacklogIdea,
  ProjectAnalyticsContext,
  ProjectCoreContext,
  ProjectDraft,
  ProjectPatch,
  ProjectPlanningContext,
  ProjectRecord,
  SmartObjectiveRecord,
} from './project.types';

type Raw = Record<string, unknown>;

/** Campos que o repositório lê e grava. `experience` e `reward` ficam de fora (P-06). */
export const PROJECT_FIELDS: readonly string[] = [
  'userId',
  'name',
  'description',
  'color',
  'kind',
  'status',
  'startDate',
  'deadline',
  'tasks',
  'backlogIdeas',
  'archivedByCycle',
  'githubRepo',
  'narrativeMode',
  'workType',
  'studyDeclined',
  'areaId',
  'smartObjective',
  'shortTermGoal',
  'midTermGoal',
  'longTermGoal',
  'yearlyGoals',
  'plannedHours',
  'totalHoursWorked',
  'progressPercentage',
];
const WRITABLE = new Set<string>(PROJECT_FIELDS);

function smartObjectiveOf(value: unknown): SmartObjectiveRecord | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const s = value as Raw;
  const effort = s.effort && typeof s.effort === 'object' ? (s.effort as Raw) : undefined;
  return compact({
    specific: textOf(s.specific) ?? '',
    measurable: textOf(s.measurable) ?? '',
    achievable: textOf(s.achievable) ?? '',
    relevant: textOf(s.relevant) ?? '',
    temporal: textOf(s.temporal) ?? '',
    weeklyHours: numberOf(s.weeklyHours),
    summary: textOf(s.summary) ?? '',
    risks: textListOf(s.risks) ?? [],
    effort: effort
      ? {
          minHours: numberOf(effort.minHours) ?? 0,
          likelyHours: numberOf(effort.likelyHours) ?? 0,
          maxHours: numberOf(effort.maxHours) ?? 0,
          basis: textOf(effort.basis) ?? '',
        }
      : undefined,
    capacityHours: numberOf(s.capacityHours),
    requestedDeadline: dateOf(s.requestedDeadline),
    deadline: dateOf(s.deadline),
    deadlineAdjusted: typeof s.deadlineAdjusted === 'boolean' ? s.deadlineAdjusted : undefined,
  });
}

function backlogOf(value: unknown): BacklogIdea[] {
  if (!Array.isArray(value)) return [];
  return value.map((idea) => {
    const i = (idea ?? {}) as Raw;
    return compact({
      _id: idOf(i._id),
      text: textOf(i.text) ?? '',
      createdAt: dateOf(i.createdAt) as Date,
    });
  });
}

export function toProjectCore(raw: Raw): ProjectCoreContext {
  const id = idOf(raw._id) ?? idOf(raw.id) ?? '';
  const mark = raw.archivedByCycle as Raw | null | undefined;
  return compact({
    id,
    _id: id,
    userId: textOf(raw.userId) || DEFAULT_USER_ID,
    name: textOf(raw.name) ?? '',
    description: textOf(raw.description) ?? '',
    color: textOf(raw.color) ?? '',
    kind: raw.kind === 'routine' ? 'routine' : 'goal',
    status: textOf(raw.status) ?? '',
    startDate: dateOf(raw.startDate) as Date,
    deadline: dateOf(raw.deadline) as Date,
    tasks: textListOf(raw.tasks) ?? [],
    backlogIdeas: backlogOf(raw.backlogIdeas),
    archivedByCycle:
      mark && mark.cycleId
        ? { cycleId: idOf(mark.cycleId) as string, previousStatus: textOf(mark.previousStatus) ?? '' }
        : undefined,
    githubRepo: textOf(raw.githubRepo),
    narrativeMode: raw.narrativeMode === 'training-arc' ? 'training-arc' : 'journey',
    workType: workTypeOf(raw.workType),
    studyDeclined: raw.studyDeclined === true ? true : undefined,
    areaId: textOf(raw.areaId) || undefined,
  });
}

export function toProjectPlanning(raw: Raw): ProjectPlanningContext {
  return compact({
    smartObjective: smartObjectiveOf(raw.smartObjective),
    shortTermGoal: textOf(raw.shortTermGoal) ?? '',
    midTermGoal: textOf(raw.midTermGoal) ?? '',
    longTermGoal: textOf(raw.longTermGoal) ?? '',
    yearlyGoals: Array.isArray(raw.yearlyGoals)
      ? raw.yearlyGoals.map((g) => ({
          year: Number((g as Raw).year),
          goal: textOf((g as Raw).goal) ?? '',
        }))
      : [],
  });
}

export function toProjectAnalytics(raw: Raw): ProjectAnalyticsContext {
  return {
    plannedHours: numberOf(raw.plannedHours) ?? 0,
    totalHoursWorked: numberOf(raw.totalHoursWorked) ?? 0,
    progressPercentage: numberOf(raw.progressPercentage) ?? 0,
  };
}

/** Documento (hidratado ou `lean()`) → `ProjectRecord`. Estrito: `__v`, `experience`, `reward` e o resto ficam. */
export function toProjectRecord(source: unknown): ProjectRecord {
  if (!source || typeof source !== 'object') {
    throw new Error('toProjectRecord: documento vazio');
  }
  const raw = toPlain(source) as Raw;
  return { ...toProjectCore(raw), ...toProjectPlanning(raw), ...toProjectAnalytics(raw) };
}

function writableOf(input: object): Raw {
  return Object.fromEntries(
    Object.entries(input).filter(([key, value]) => WRITABLE.has(key) && value !== undefined),
  );
}

export function toProjectInsert(draft: ProjectDraft): Raw {
  return Object.fromEntries(Object.entries(writableOf(draft)).filter(([, value]) => value !== null));
}

export function toProjectUpdate(patch: ProjectPatch): { $set?: Raw; $unset?: Record<string, ''> } {
  const set: Raw = {};
  const unset: Record<string, ''> = {};
  for (const [key, value] of Object.entries(writableOf(patch))) {
    if (value === null) unset[key] = '';
    else set[key] = value;
  }
  return compact({
    $set: Object.keys(set).length ? set : undefined,
    $unset: Object.keys(unset).length ? unset : undefined,
  });
}
