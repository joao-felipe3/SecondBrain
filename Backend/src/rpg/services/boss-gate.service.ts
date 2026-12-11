import { Injectable } from '@nestjs/common';
import { DurabilityService } from '../../gamification/services/durability.service';
import type { GameSettings } from '../../gamification/game-settings.types';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import { SettingsService } from '../../settings/settings.service';
import type { BossGates } from '../rules/rpg-generator.util';

export interface BossGateEvaluation {
  unlocked: boolean;
  reasons: string[];
  progress: {
    sessions: number;
    drills: number;
    durability: number;
  };
}

/**
 * Avalia os pré-requisitos de um Chefe de Fase (Fase 10, item 36):
 * trava apenas o enfrentamento na arena RPG e o avanço do Ato, nunca a conclusão da tarefa real.
 */
@Injectable()
export class BossGateService {
  constructor(
    private readonly pomodoro: PomodoroService,
    private readonly durability: DurabilityService,
    private readonly settings: SettingsService,
  ) {}

  async evaluate(
    userId: string,
    taskId: string,
    gates: BossGates,
    now: Date = new Date(),
  ): Promise<BossGateEvaluation> {
    if (gates.minSessions <= 0 && gates.minDrills <= 0 && gates.minDurability <= 0) {
      return {
        unlocked: true,
        reasons: [],
        progress: { sessions: 0, drills: 0, durability: 100 },
      };
    }

    const [sessionsList, settingsDoc] = await Promise.all([
      this.pomodoro.list(userId, { taskId }),
      this.settings.getSettings(userId),
    ]);

    const sessions = (sessionsList ?? []).filter(
      (s) => s.completed && (s.kind === 'focus' || s.kind === 'maker'),
    ).length;
    const drills = (sessionsList ?? []).filter((s) => s.completed && s.kind === 'sprint').length;

    const settingsObj =
      (settingsDoc as unknown as { toObject?: () => GameSettings } | null)?.toObject?.() ??
      (settingsDoc as unknown as GameSettings) ??
      {};
    const durState = await this.durability.state(userId, settingsObj, now);
    const durabilityValue = durState.enabled ? durState.value : 100;

    const reasons: string[] = [];
    if (sessions < gates.minSessions) {
      reasons.push(
        `Concluir ${gates.minSessions} sessão(ões) de foco na missão (${sessions}/${gates.minSessions})`,
      );
    }
    if (drills < gates.minDrills) {
      reasons.push(`Fazer ${gates.minDrills} sprint(s) de aquecimento (${drills}/${gates.minDrills})`);
    }
    if (durState.enabled && durabilityValue < gates.minDurability) {
      reasons.push(`Durabilidade mínima de ${gates.minDurability}% (atual ${durabilityValue}%)`);
    }

    return {
      unlocked: reasons.length === 0,
      reasons,
      progress: {
        sessions,
        drills,
        durability: durabilityValue,
      },
    };
  }
}
