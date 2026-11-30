/** Registro de horas feitas (tarefas e pomodoros), gravado pelo listener de tarefas */
export interface RecordProgressParamsDto {
  projectId: string;
  completedHours: number;
  plannedValue: number;
  date?: string;
  source?: 'manual' | 'pomodoro' | 'completion';
  taskId?: string;
}
