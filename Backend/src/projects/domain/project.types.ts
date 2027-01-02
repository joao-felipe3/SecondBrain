/**
 * Tipos de domínio do projeto, separados por contexto (Fase 7, itens 4 e 5; mapa em `Project/ARCHITECTURE.md`).
 *
 * A coleção `projects` continua uma só (P-02). `experience` e `reward` ficam no banco como legado e o repositório não
 * os lê nem grava: eram a soma da recompensa das tarefas, que agora sai só do jogo (P-06).
 */

import type { WorkType } from '../../shared/domain/work-type';

export type ProjectKind = 'goal' | 'routine';

export interface SmartObjectiveRecord {
  specific: string;
  measurable: string;
  achievable: string;
  relevant: string;
  temporal: string;
  weeklyHours?: number;
  summary: string;
  risks: string[];
  effort?: { minHours: number; likelyHours: number; maxHours: number; basis: string };
  capacityHours?: number;
  requestedDeadline?: Date;
  deadline?: Date;
  deadlineAdjusted?: boolean;
}

export interface BacklogIdea {
  _id?: string;
  text: string;
  createdAt: Date;
}

export interface CycleArchiveMark {
  cycleId: string;
  previousStatus: string;
}

/** O projeto em si: identidade, situação, datas, ideias soltas e o arquivamento por ciclo. */
export interface ProjectCoreContext {
  /** Id em texto. `_id` repete o mesmo valor porque as respostas da API sempre o trouxeram. */
  id: string;
  _id: string;
  userId: string;
  name: string;
  description: string;
  color: string;
  kind: ProjectKind;
  status: string;
  startDate: Date;
  deadline: Date;
  /** Ids das tarefas ligadas pelo campo legado `tasks` (a ligação de verdade é `task.project`). */
  tasks: string[];
  backlogIdeas: BacklogIdea[];
  archivedByCycle?: CycleArchiveMark;
  githubRepo?: string;
  narrativeMode?: 'journey' | 'training-arc';
  /** Tipo de trabalho que as tarefas do projeto herdam (ADR-026). */
  workType?: WorkType;
  /** A pessoa disse que não é de estudo: o app não pergunta de novo. */
  studyDeclined?: boolean;
  /** Área da vida (Fase 17B, item 8). */
  areaId?: string;
}

/** O que o usuário planejou: objetivo SMART, metas de prazo curto, médio e longo, e metas por ano. */
export interface ProjectPlanningContext {
  smartObjective?: SmartObjectiveRecord;
  shortTermGoal: string;
  midTermGoal: string;
  longTermGoal: string;
  yearlyGoals: Array<{ year: number; goal: string }>;
}

/**
 * Números calculados a partir das tarefas e da WBS (`ProjectStatsService`). `plannedHours` fica aqui, não no
 * planejamento: o recálculo sobrescreve o valor digitado sempre que as tarefas ou a WBS mudam.
 */
export interface ProjectAnalyticsContext {
  plannedHours: number;
  totalHoursWorked: number;
  progressPercentage: number;
}

export type ProjectRecord = ProjectCoreContext & ProjectPlanningContext & ProjectAnalyticsContext;

export type ProjectWritableFields = Omit<ProjectRecord, 'id' | '_id'>;

/** Mudança parcial. `null` apaga o campo do documento (`$unset`); ausente deixa como está. */
export type ProjectPatch = { [K in keyof ProjectWritableFields]?: ProjectWritableFields[K] | null };

export type ProjectDraft = Partial<ProjectWritableFields> & { name: string };
