import { Injectable, NotFoundException } from '@nestjs/common';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';

export interface DeviationResult {
  isDeviated: boolean;
  percentOver: number;
  actualMinutes: number;
  expectedMinutes: number;
  message?: string;
  recommendation?: string;
}

/** Um pomodoro completo são 25 min de foco, a mesma conta do EVM e do feedback de conclusão. */
const FOCUS_MINUTES = 25;

@Injectable()
export class DeviationDetectionService {
  constructor(private readonly tasks: TaskRepository) {}

  // ===========================================================================
  // 1. Deviation Detection Analysis
  // ===========================================================================

  async checkTimeDeviation(taskId: string): Promise<DeviationResult> {
    const task = await this.tasks.findById(taskId);
    if (!task) {
      throw new NotFoundException(`Task with id ${taskId} not found`);
    }

    const expectedMinutes = this.getExpectedMinutes(task);
    const actualMinutes = this.getActualMinutes(task);

    if (!Number.isFinite(expectedMinutes) || expectedMinutes <= 0) {
      return {
        isDeviated: false,
        percentOver: 0,
        actualMinutes,
        expectedMinutes: 0,
        message: 'Tarefa sem tempo esperado',
      };
    }

    const percentOver = ((actualMinutes - expectedMinutes) / expectedMinutes) * 100;
    const isDeviated = percentOver >= 25;

    if (!isDeviated) {
      return {
        isDeviated,
        percentOver: Math.max(0, percentOver),
        actualMinutes,
        expectedMinutes,
      };
    }

    return {
      isDeviated,
      percentOver,
      actualMinutes,
      expectedMinutes,
      message: `O tempo gasto passou ${Math.round(percentOver)}% do esperado`,
      recommendation: 'Ajuste a estimativa ou divida a tarefa.',
    };
  }

  async generateDeviationAlert(taskId: string): Promise<DeviationResult | null> {
    const result = await this.checkTimeDeviation(taskId);
    if (!result.isDeviated) {
      return null;
    }
    return result;
  }

  // ===========================================================================
  // 2. Private Helpers
  // ===========================================================================

  private getActualMinutes(task: TaskRecord): number {
    return Math.max(0, Number(task.pomodorosDid || 0)) * FOCUS_MINUTES;
  }

  /** O TE do PERT; sem PERT, o tempo dos pomodoros planejados. */
  private getExpectedMinutes(task: TaskRecord): number {
    const pert = Number(task.pertExpectedMinutes || 0);
    if (pert > 0) return Math.round(pert);
    return Math.max(0, Number(task.pomodorosPlanned || 0)) * FOCUS_MINUTES;
  }
}
