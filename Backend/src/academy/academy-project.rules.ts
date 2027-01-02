import { createHash } from 'crypto';
import type { WorkType } from '../shared/domain/work-type';
import {
  MAX_TRACK_MODULES,
  clampLinkedMinutes,
  makeAcademyId,
  reindexModules,
  type ModuleLink,
  type StudyModuleData,
} from './academy.rules';

/** O projeto de estudo (Fase 18, itens 26 a 29): o que vira módulo, e o que muda na trilha quando o plano muda. */

/** Um pedaço do projeto que vira módulo: uma tarefa, ou um pacote quando o projeto tem WBS. */
export interface ProjectUnit {
  key: string;
  taskId: string | null;
  packageId: string | null;
  title: string;
  minutes: number;
  /** `null`: pacote ainda sem tarefas; concluir o módulo fica por conta da pessoa. */
  done: boolean | null;
}

/** O que a trilha lê de uma tarefa. */
export interface UnitTask {
  id: string;
  name: string;
  hours: number;
  concluded: boolean;
  packageId?: string;
  deadline?: Date;
  createdAt?: Date;
}

const TITLE_MAX = 160;
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const unitKey = ({ taskId, packageId }: Pick<ModuleLink, 'taskId' | 'packageId'>): string =>
  taskId ? `task:${taskId}` : `package:${packageId}`;

// palavras de quem vai estudar, sem acento; ficam de fora "livro" e "prova" sozinhas, que servem para outras coisas
const STUDY_WORDS =
  /\b(estud(o|os|ar|ando)|aprend(er|endo|izado)|(re)?ler (um |o |os )?livros?|(re)?leitura|cursos?|faculdade|vestibular|enem|concurso|certificac(ao|oes)|idiomas?|ingles|espanhol|frances|alemao|italiano|chines|mandarim|japones|coreano|toefl|ielts|hsk|jlpt|passar (na|no) (prova|exame)|disciplina de|mestrado|doutorado)\b/;

/** A meta parece de estudo? Serve só para perguntar: quem decide é a pessoa. */
export const looksLikeStudy = (...texts: (string | null | undefined)[]): boolean =>
  STUDY_WORDS.test(plain(texts.filter(Boolean).join(' ')));

export type StudyProjectState = 'none' | 'suggested' | 'study' | 'linked';

export function studyState(input: {
  hasTrack: boolean;
  workType?: WorkType;
  declined: boolean;
  texts: (string | undefined)[];
}): StudyProjectState {
  if (input.hasTrack) return 'linked';
  if (input.workType === 'study') return 'study';
  if (input.workType || input.declined) return 'none';
  return looksLikeStudy(...input.texts) ? 'suggested' : 'none';
}

const timeOf = (date?: Date) => (date ? date.getTime() : Number.MAX_SAFE_INTEGER);

/** Pacotes na ordem da WBS e, depois, as tarefas fora deles, pelo prazo. Sem WBS, só as tarefas. */
export function projectUnits(
  packages: readonly { id: string; name: string; hours: number }[],
  tasks: readonly UnitTask[],
): ProjectUnit[] {
  const known = new Set(packages.map(({ id }) => id));
  const fromPackages = packages.map(({ id, name, hours }): ProjectUnit => {
    const own = tasks.filter((task) => task.packageId === id);
    return {
      key: unitKey({ taskId: null, packageId: id }),
      taskId: null,
      packageId: id,
      title: name.trim().slice(0, TITLE_MAX),
      minutes: clampLinkedMinutes(hours * 60),
      done: own.length ? own.every((task) => task.concluded) : null,
    };
  });
  const fromTasks = tasks
    .filter(({ packageId }) => !packageId || !known.has(packageId))
    .sort((a, b) => timeOf(a.deadline) - timeOf(b.deadline) || timeOf(a.createdAt) - timeOf(b.createdAt))
    .map((task): ProjectUnit => ({
      key: unitKey({ taskId: task.id, packageId: null }),
      taskId: task.id,
      packageId: null,
      title: task.name.trim().slice(0, TITLE_MAX),
      minutes: clampLinkedMinutes(task.hours * 60),
      done: task.concluded,
    }));
  return [...fromPackages, ...fromTasks].filter(({ title }) => title);
}

interface ModuleRef {
  moduleId: string;
  title: string;
}
export interface SyncPlan {
  add: ProjectUnit[];
  /**
   * Módulo que já existia na trilha e tem o nome de algo do projeto. `reopens`: estava concluído na trilha e a tarefa está
   * aberta; quem vale é a tarefa.
   */
  link: (ModuleRef & { unit: ProjectUnit; reopens: boolean })[];
  /** Nome, estimativa ou situação que mudou no projeto depois de ligados. */
  change: (ModuleRef & { unit: ProjectUnit; newTitle?: string; minutes?: number; done?: boolean })[];
  /** O que saiu do projeto. `keeps`: há estudo no módulo, e ele fica na trilha, solto. */
  drop: (ModuleRef & { keeps: boolean })[];
  /** Não couberam na trilha. */
  left: number;
  /** Ficaram fora porque a pessoa os tirou da trilha. */
  skipped: number;
}

export const syncCount = ({ add, link, change, drop }: SyncPlan): number =>
  add.length + link.length + change.length + drop.length;

/** Muda quando o que seria feito muda: a pessoa aplica só o que viu. */
export const syncFingerprint = (plan: SyncPlan): string =>
  createHash('sha256').update(JSON.stringify(plan)).digest('hex').slice(0, 16);

/** O que mudaria na trilha para ela acompanhar o projeto. Não mexe em nada. */
export function planSync(
  modules: readonly StudyModuleData[],
  units: readonly ProjectUnit[],
  options: { skips?: readonly string[]; hasWork: (mod: StudyModuleData) => boolean },
): SyncPlan {
  const byKey = new Map(units.map((unit) => [unit.key, unit]));
  const plan: SyncPlan = { add: [], link: [], change: [], drop: [], left: 0, skipped: 0 };
  const taken = new Set<string>();

  for (const mod of modules) {
    if (!mod.link) continue;
    const { id: moduleId, title } = mod;
    const unit = byKey.get(unitKey(mod.link));
    if (!unit || taken.has(unit.key)) {
      plan.drop.push({ moduleId, title, keeps: options.hasWork(mod) });
      continue;
    }
    taken.add(unit.key);
    // só o que o projeto mudou desde que foram ligados: o nome trocado na Academia é escolha da pessoa
    const changes = {
      ...(unit.title !== mod.link.title ? { newTitle: unit.title } : {}),
      ...(unit.minutes !== mod.link.minutes ? { minutes: unit.minutes } : {}),
      ...(unit.done !== null && unit.done !== (mod.status === 'completed') ? { done: unit.done } : {}),
    };
    if (Object.keys(changes).length) plan.change.push({ moduleId, title, unit, ...changes });
  }

  const loose = modules.filter((mod) => !mod.link);
  const skips = new Set(options.skips ?? []);
  const free = MAX_TRACK_MODULES - modules.length + plan.drop.filter(({ keeps }) => !keeps).length;
  for (const unit of units) {
    if (taken.has(unit.key)) continue;
    const same = loose.findIndex((mod) => plain(mod.title) === plain(unit.title));
    if (same >= 0) {
      const [mod] = loose.splice(same, 1);
      plan.link.push({
        moduleId: mod.id,
        title: mod.title,
        unit,
        reopens: mod.status === 'completed' && unit.done === false,
      });
    } else if (skips.has(unit.key)) plan.skipped += 1;
    else if (plan.add.length < free) plan.add.push(unit);
    else plan.left += 1;
  }
  return plan;
}

const linkOf = ({ taskId, packageId, title, minutes }: ProjectUnit): ModuleLink => ({
  taskId,
  packageId,
  title,
  minutes,
});

const statusFor = (mod: StudyModuleData, done: boolean | null, now: Date) => {
  if (done === null) return {};
  if (done) return { status: 'completed' as const, completedAt: mod.completedAt ?? now };
  return mod.status === 'completed' ? { status: 'in_progress' as const, completedAt: null } : {};
};

const moduleFrom = (unit: ProjectUnit, now: Date): StudyModuleData => ({
  id: makeAcademyId('mod'),
  order: 0,
  title: unit.title,
  summary: '',
  kind: 'core',
  estimatedMinutes: unit.minutes,
  status: unit.done ? 'completed' : 'pending',
  objectives: [],
  resources: [],
  summaries: [],
  completedAt: unit.done ? now : null,
  link: linkOf(unit),
});

/** Aplica o que foi mostrado. Resumo, cartão, quiz, sessão e anotação nunca saem. */
export function applySync(
  modules: readonly StudyModuleData[],
  units: readonly ProjectUnit[],
  plan: SyncPlan,
  now: Date,
): StudyModuleData[] {
  const linked = new Map(plan.link.map((item) => [item.moduleId, item.unit]));
  const changed = new Map(plan.change.map((item) => [item.moduleId, item]));
  const dropped = new Map(plan.drop.map((item) => [item.moduleId, item]));

  const result = modules.flatMap((mod): StudyModuleData[] => {
    const gone = dropped.get(mod.id);
    if (gone) return gone.keeps ? [{ ...mod, link: null }] : [];
    const unit = linked.get(mod.id);
    if (unit) {
      return [
        {
          ...mod,
          estimatedMinutes: unit.minutes,
          ...statusFor(mod, unit.done, now),
          link: linkOf(unit),
        },
      ];
    }
    const change = changed.get(mod.id);
    if (!change) return [mod];
    return [
      {
        ...mod,
        ...(change.newTitle !== undefined ? { title: change.newTitle } : {}),
        ...(change.minutes !== undefined ? { estimatedMinutes: change.minutes } : {}),
        ...(change.done !== undefined ? statusFor(mod, change.done, now) : {}),
        link: linkOf(change.unit),
      },
    ];
  });

  // cada módulo novo entra depois do que vem antes dele no projeto
  const adding = new Set(plan.add.map(({ key }) => key));
  let after = -1;
  for (const unit of units) {
    const place = result.findIndex((mod) => mod.link && unitKey(mod.link) === unit.key);
    if (place >= 0) after = place;
    else if (adding.has(unit.key)) {
      // o primeiro do projeto vem antes dos ligados, mas depois do que só existe na Academia (o aquecimento)
      const first = result.findIndex((mod) => mod.link);
      const at = after >= 0 ? after + 1 : first >= 0 ? first : result.length;
      result.splice(at, 0, moduleFrom(unit, now));
      after = at;
    }
  }
  return reindexModules(result);
}

/** Quanto cada revisão de cartão costuma levar. */
const REVIEW_SECONDS = 30;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Cartão que ainda volta em poucos dias é visto mais de uma vez na mesma semana. */
const SHORT_INTERVAL_DAYS = 3;

/** Horas de revisão da próxima semana: os cartões que vencem nela, com os novos contados duas vezes. */
export function weeklyReviewHours(
  cards: readonly { dueAt: Date; intervalDays: number }[],
  now: Date,
): number {
  const until = now.getTime() + WEEK_MS;
  const reviews = cards
    .filter(({ dueAt }) => dueAt.getTime() <= until)
    .reduce((sum, { intervalDays }) => sum + (intervalDays < SHORT_INTERVAL_DAYS ? 2 : 1), 0);
  return Math.round(((reviews * REVIEW_SECONDS) / 3600) * 10) / 10;
}

/**
 * Pomodoros que esta sessão soma à tarefa, contando o que sobrou das anteriores: três sessões de 10 minutos valem um
 * pomodoro de 25, e não zero.
 */
export function pomodorosFor(before: number, minutes: number, focusMinutes: number): number {
  const of = (total: number) => Math.round(total / focusMinutes);
  return Math.max(0, of(before + minutes) - of(before));
}
