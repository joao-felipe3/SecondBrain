import type { WorkType } from '~/composables/utils/workType';

export interface Project {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  color?: string;
  startDate?: string;
  deadline?: string;
  totalHoursWorked?: number;
  plannedHours?: number;
  shortTermGoal?: string;
  midTermGoal?: string;
  longTermGoal?: string;
  status?: string;
  progressPercentage?: number;
  experience?: number;
  reward?: number;
  taskCount?: number;
  /** `routine`: o projeto padrão das tarefas do dia a dia (sem prazo, ondas nem WBS) */
  kind?: 'goal' | 'routine';
  /** Tipo de trabalho que as tarefas do projeto herdam. */
  workType?: WorkType | null;
  /** Área da vida. */
  areaId?: string | null;
  [key: string]: any;
}
