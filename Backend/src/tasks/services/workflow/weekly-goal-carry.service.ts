import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { envString } from '../../../config/env';
import { TasksRecurringService } from './recurring.service';

const CHECK_EVERY_MS = 10 * 60_000;

/**
 * Leva as metas semanais em aberto para a semana nova (Fase 17B, item 10). Roda ao subir, porque o servidor pode ter
 * passado a virada desligado, e de tempos em tempos.
 */
@Injectable()
export class WeeklyGoalCarryService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WeeklyGoalCarryService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly recurring: TasksRecurringService) {}

  onApplicationBootstrap(): void {
    if (envString('NODE_ENV') === 'test') return;
    this.timer = setInterval(() => void this.run(), CHECK_EVERY_MS);
    void this.run();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async run(): Promise<void> {
    try {
      await this.recurring.carryWeeklyGoals();
    } catch (error) {
      this.logger.warn(`Metas semanais: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
