import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { envString } from '../../config/env';
import type { ProgressSource } from '../rules/progress-sources';
import { AutoRule } from '../schemas/auto-rule.schema';
import { CalendarProgressService } from './calendar-progress.service';
import { SuggestionsService } from './suggestions.service';

const CHECK_EVERY_MS = 10 * 60_000;
/** Uma sessão que acabou de crescer ainda pode crescer: a regra espera ela assentar. */
const SETTLE_MS = 30 * 60_000;

/**
 * Regras automáticas (Fase 15A, item 6), ligadas uma a uma por tarefa e fonte. Registram tempo e passos, nunca concluem
 * a tarefa, e tudo o que registram pode ser desfeito.
 */
@Injectable()
export class AutoRulesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutoRulesService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectModel(AutoRule.name) private readonly model: Model<AutoRule>,
    private readonly suggestions: SuggestionsService,
    private readonly calendar: CalendarProgressService,
  ) {}

  onModuleInit(): void {
    if (envString('NODE_ENV') === 'test') return;
    this.timer = setInterval(() => {
      void this.runAll().catch((error) => {
        this.logger.warn(
          `Regras automáticas: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    }, CHECK_EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async of(userId: string, taskId: string): Promise<ProgressSource[]> {
    const rows = await this.model.find({ userId, taskId }).select('source').lean();
    return rows.map((row) => row.source);
  }

  async set(userId: string, taskId: string, source: ProgressSource, on: boolean): Promise<void> {
    const filter = { userId: { $eq: userId }, taskId: { $eq: taskId }, source: { $eq: source } };
    if (!on) {
      await this.model.deleteOne(filter);
      return;
    }
    await this.model.updateOne(filter, { $setOnInsert: { userId, taskId, source } }, { upsert: true });
  }

  private async runAll(): Promise<void> {
    for (const userId of await this.model.distinct('userId')) {
      await this.calendar.refresh(userId);
      await this.run(userId);
    }
  }

  /** Registra o que as regras cobrem. Trabalho visto por mais de uma fonte só entra se todas tiverem regra. */
  async run(userId: string, now: Date = new Date()): Promise<number> {
    const rules = await this.model.find({ userId }).lean();
    if (!rules.length) return 0;
    const covered = new Set(rules.map((rule) => `${rule.taskId}:${rule.source}`));
    const groups = await this.suggestions.waitingGroups(userId, [
      ...new Set(rules.map((rule) => rule.taskId)),
    ]);
    let done = 0;
    for (const group of groups) {
      if (group.some((row) => row.kind === 'task' || !covered.has(`${row.taskId}:${row.source}`))) {
        continue;
      }
      const settled = group.every(
        (row) => !row.endedAt || now.getTime() - row.endedAt.getTime() >= SETTLE_MS,
      );
      if (!settled) continue;
      try {
        await this.suggestions.accept(
          userId,
          group.map((row) => row.id),
          {},
          now,
          true,
        );
        done += 1;
      } catch {
        // o horário já foi registrado ou a tarefa mudou: a lista limpa sozinha na próxima leitura
      }
    }
    return done;
  }
}
