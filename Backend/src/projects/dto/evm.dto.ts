import type { ProgressSource } from '../schemas/project-progress.schema';

/** Registro de horas feitas (tarefas e pomodoros), gravado pelo listener de tarefas */
export interface RecordProgressParamsDto {
  projectId: string;
  completedHours: number;
  plannedValue: number;
  date?: string;
  source?: ProgressSource;
  taskId?: string;
}
