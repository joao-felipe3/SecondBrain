import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { Model } from 'mongoose';
import { PROMPT_CATALOG } from '../ai/registry/prompt-catalog';
import { GeminiExecutorService } from '../ai/services/core/gemini-executor.service';
import { envFlag } from '../config/env';
import type { GameSettings } from '../gamification/game-settings.types';
import { ConsistencyService } from '../gamification/services/consistency.service';
import { PomodoroSession, type SessionKind } from '../pomodoro/pomodoro-session.schema';
import { RpgEntity } from '../rpg/schemas/rpg-entity.schema';
import { SettingsService } from '../settings/settings.service';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { TaskRepository } from '../tasks/repositories/task.repository';
import {
  adjustmentOf,
  answerSuggestions,
  localCounsel,
  MENTOR_ANSWER_MAX_CHARS,
  MENTOR_OUTCOMES,
  type MentorOutcome,
  type MentorPrevious,
  type MentorRule,
  type MentorSuggestion,
  type MentorWeekStats,
  ruleSuggestion,
  SUGGESTION_LABEL,
  suggestionEffect,
  suggestionPatch,
} from './mentor-counsel';
import { ChronicleEntry } from './schemas/chronicle-entry.schema';

export interface MentorSceneInput {
  learned: string;
  adjustment: string;
  /** o ajuste da conversa anterior: cumpriu, em parte ou não */
  previousOutcome?: MentorOutcome | null;
  /** jeito antigo: muda as Configurações na hora, sem conselho para aceitar */
  targetCapacityMinutes?: number;
  weightPreset?: 'keep' | 'deadline' | 'balanced' | 'deep-work';
  force?: boolean;
}

export interface MentorCounsel {
  text: string;
  suggestion: MentorSuggestion;
  reason: string;
  source: 'ai' | 'local';
  accepted: boolean;
}

/** a sugestão como a folha mostra: o nome e o que muda */
export interface MentorSuggestionView {
  kind: MentorSuggestion;
  label: string;
  effect: string;
  reason: string;
}

export interface MentorWeekView {
  stats: MentorWeekStats;
  /** respostas prontas para as duas perguntas, pelos números da semana */
  answers: { learned: string[]; adjustment: string[] };
  /** o ajuste da conversa anterior, para a pergunta "Cumpriu?" (só antes de conversar nesta semana) */
  previous: { entryId: string; adjustment: string; createdAt: string | null } | null;
  /** a conversa desta semana, se já houve */
  current: {
    entryId: string;
    createdAt: string | null;
    counsel: MentorCounsel | null;
    suggestion: MentorSuggestionView | null;
  } | null;
  nextInDays: number | null;
}

export const MENTOR_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** a pergunta "Cumpriu?" só vale para uma conversa recente */
const PREVIOUS_MAX_AGE_MS = 5 * MENTOR_WEEK_MS;
const FOCUS_KINDS: SessionKind[] = ['focus', 'sprint', 'maker'];

const presetOf = (input: MentorSceneInput): MentorSuggestion | null =>
  input.weightPreset && input.weightPreset !== 'keep' ? input.weightPreset : null;

/**
 * Cena com o Mestre (1×/semana): o resumo da semana, a pergunta sobre o ajuste anterior, a conversa e o conselho.
 * Os números são contados aqui; a IA (`chronicles.mentor-counsel`) só escreve a fala, e sem ela o Mestre fala com a
 * frase local. As Configurações só mudam quando a pessoa aceita o conselho (`acceptCounsel`).
 */
@Injectable()
export class MentorService {
  private readonly logger = new Logger(MentorService.name);

  constructor(
    @InjectModel(ChronicleEntry.name) private readonly entryModel: Model<ChronicleEntry>,
    @InjectModel(RpgEntity.name) private readonly entityModel: Model<RpgEntity>,
    private readonly consistency: ConsistencyService,
    private readonly settingsService: SettingsService,
    @Optional() private readonly tasks?: TaskRepository,
    @Optional()
    @InjectModel(PomodoroSession.name)
    private readonly sessionModel?: Model<PomodoroSession>,
    @Optional() private readonly gemini?: GeminiExecutorService,
  ) {}

  /** Os números dos últimos 7 dias. */
  async weekStats(userId: string, now: Date = new Date()): Promise<MentorWeekStats> {
    const from = new Date(now.getTime() - MENTOR_WEEK_MS);
    const [sessions, tasksDone, overdue, victories, settings] = await Promise.all([
      this.sessionModel
        ? (this.sessionModel
            .find({ userId, kind: { $in: FOCUS_KINDS }, startedAt: { $gte: from, $lt: now } })
            .select('actualSeconds completed')
            .lean()
            .exec() as unknown as Promise<Array<{ actualSeconds?: number; completed?: boolean }>>)
        : Promise.resolve([]),
      this.tasks?.count({ finishedBetween: { from, to: now } }) ?? Promise.resolve(0),
      this.tasks?.count({
        done: false,
        concluded: false,
        habit: false,
        shelved: false,
        dueUntil: { until: now, openOrTouchedSince: now },
      }) ?? Promise.resolve(0),
      this.entityModel.countDocuments({ userId, status: 'defeated', updatedAt: { $gte: from } }).exec(),
      this.settingsService.getSettings(userId).catch(() => null),
    ]);
    const streak = await this.consistency
      .settleStreak(userId, (settings ?? {}) as unknown as GameSettings, now)
      .catch(() => ({ current: 0 }));
    const seconds = sessions.reduce((sum, s) => sum + Math.max(0, Number(s.actualSeconds) || 0), 0);
    return {
      focusMinutes: Math.round(seconds / 60),
      focusSessions: sessions.length,
      interrupted: sessions.filter((s) => s.completed === false).length,
      tasksDone,
      overdue,
      streakDays: Number(streak.current ?? 0),
      victories,
    };
  }

  /** O que a folha do Mestre mostra: a semana, o ajuste anterior e a conversa desta semana. */
  async getWeek(userId: string = DEFAULT_USER_ID, now: Date = new Date()): Promise<MentorWeekView> {
    const [stats, recent] = await Promise.all([
      this.weekStats(userId, now),
      this.entryModel
        // a nota da Caixa de Descarga tem o mesmo tipo, mas não é uma conversa com o Mestre
        .find({ userId, kind: 'mentor-note', 'metadata.brainDumpId': { $exists: false } })
        .sort({ createdAt: -1 })
        .limit(2)
        .lean()
        .exec() as unknown as Promise<ChronicleEntry[]>,
    ]);
    const cutoff = now.getTime() - MENTOR_WEEK_MS;
    const latest = recent[0];
    const thisWeek = latest?.createdAt && new Date(latest.createdAt).getTime() >= cutoff ? latest : null;
    const before = thisWeek ? null : (latest ?? null);
    const beforeAt = before?.createdAt ? new Date(before.createdAt).getTime() : 0;
    const previousAdjustment =
      before && now.getTime() - beforeAt <= PREVIOUS_MAX_AGE_MS ? adjustmentOf(before) : null;

    let current: MentorWeekView['current'] = null;
    let nextInDays: number | null = null;
    if (thisWeek) {
      const counsel = (thisWeek.metadata?.counsel as MentorCounsel | undefined) ?? null;
      const settings = counsel ? await this.settingsService.getSettings(userId).catch(() => null) : null;
      const capacity = Number(
        (settings as { dailyCapacityMinutes?: number } | null)?.dailyCapacityMinutes ?? 240,
      );
      current = {
        entryId: String(thisWeek._id),
        createdAt: thisWeek.createdAt ? new Date(thisWeek.createdAt).toISOString() : null,
        counsel,
        suggestion: counsel
          ? {
              kind: counsel.suggestion,
              label: SUGGESTION_LABEL[counsel.suggestion],
              effect: suggestionEffect(counsel.suggestion, capacity),
              reason: counsel.reason,
            }
          : null,
      };
      const left = new Date(thisWeek.createdAt!).getTime() + MENTOR_WEEK_MS - now.getTime();
      nextInDays = Math.max(1, Math.ceil(left / DAY_MS));
    }
    return {
      stats,
      answers: answerSuggestions(stats),
      previous:
        before && previousAdjustment
          ? {
              entryId: String(before._id),
              adjustment: previousAdjustment,
              createdAt: before.createdAt ? new Date(before.createdAt).toISOString() : null,
            }
          : null,
      current,
      nextInDays,
    };
  }

  /** A conversa da semana: guarda as respostas e a fala do Mestre (IA ou local). As Configurações ficam como estão. */
  async recordScene(
    userId: string = DEFAULT_USER_ID,
    input: MentorSceneInput,
    now: Date = new Date(),
  ): Promise<{ entry: ChronicleEntry; updatedSettings: Record<string, unknown> }> {
    const learned = typeof input?.learned === 'string' ? input.learned.trim() : '';
    const adjustment = typeof input?.adjustment === 'string' ? input.adjustment.trim() : '';
    if (!learned || !adjustment) {
      throw new BadRequestException('Escreva o que aprendeu e o que ajustar.');
    }
    if (learned.length > MENTOR_ANSWER_MAX_CHARS || adjustment.length > MENTOR_ANSWER_MAX_CHARS) {
      throw new BadRequestException(`Cada resposta cabe em ${MENTOR_ANSWER_MAX_CHARS} letras.`);
    }
    const outcome = input.previousOutcome ?? null;
    if (outcome !== null && !MENTOR_OUTCOMES.includes(outcome)) {
      throw new BadRequestException('Resposta inválida para o ajuste anterior.');
    }

    const week = await this.getWeek(userId, now);
    if (week.current && !input.force) {
      throw new BadRequestException('A Cena com o Mestre já foi realizada nesta semana.');
    }

    // jeito antigo (preset escolhido na hora): aplica já, como antes
    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    const capacity = Number(
      (settings as { dailyCapacityMinutes?: number } | null)?.dailyCapacityMinutes ?? 240,
    );
    const legacy: Record<string, unknown> = {};
    const preset = presetOf(input);
    if (preset) Object.assign(legacy, suggestionPatch(preset, capacity));
    if (
      typeof input.targetCapacityMinutes === 'number' &&
      Number.isFinite(input.targetCapacityMinutes)
    ) {
      legacy.dailyCapacityMinutes = Math.min(
        1440,
        Math.max(30, Math.round(input.targetCapacityMinutes)),
      );
    }
    if (Object.keys(legacy).length) await this.settingsService.updateSettings(userId, legacy);

    const previous: MentorPrevious | null = week.previous
      ? { entryId: week.previous.entryId, adjustment: week.previous.adjustment, outcome }
      : null;
    const rule = ruleSuggestion(week.stats);
    const counsel = await this.counsel(week.stats, previous, rule, learned, adjustment);
    if (Object.keys(legacy).length) counsel.accepted = true;

    const outcomeLine = previous?.outcome
      ? `\nAjuste anterior: ${{ done: 'cumprido', partial: 'cumprido em parte', not: 'não cumprido' }[previous.outcome]}`
      : '';
    const entry = await this.entryModel.create({
      userId,
      kind: 'mentor-note',
      title: 'Conselho do Mestre da Guilda',
      body: `Aprendizado: ${learned}\nAjuste: ${adjustment}${outcomeLine}\nO Mestre: ${counsel.text}`,
      generationSource: counsel.source,
      metadata: {
        learned,
        adjustment,
        previous,
        stats: week.stats,
        counsel,
        weightPreset: input.weightPreset ?? null,
        targetCapacityMinutes: legacy.dailyCapacityMinutes ?? null,
      },
    });
    return { entry, updatedSettings: legacy };
  }

  /** Segue o conselho desta semana: aplica a sugestão nas Configurações, uma vez só. */
  async acceptCounsel(
    userId: string = DEFAULT_USER_ID,
    entryId: string,
  ): Promise<{ entry: ChronicleEntry; updatedSettings: Record<string, unknown> }> {
    const entry = (await this.entryModel
      .findOne({ _id: entryId, userId, kind: 'mentor-note' })
      .lean()
      .exec()
      .catch(() => null)) as ChronicleEntry | null;
    const counsel = entry?.metadata?.counsel as MentorCounsel | undefined;
    if (!entry || !counsel) throw new NotFoundException('Não há conselho do Mestre para seguir.');
    if (counsel.accepted) return { entry, updatedSettings: {} };

    // marca antes de mudar: dois cliques juntos não aplicam duas vezes
    const claimed = await this.entryModel
      .findOneAndUpdate(
        { _id: entryId, 'metadata.counsel.accepted': { $ne: true } },
        { $set: { 'metadata.counsel.accepted': true } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!claimed) return { entry, updatedSettings: {} };

    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    const capacity = Number(
      (settings as { dailyCapacityMinutes?: number } | null)?.dailyCapacityMinutes ?? 240,
    );
    const patch = suggestionPatch(counsel.suggestion, capacity);
    if (Object.keys(patch).length) await this.settingsService.updateSettings(userId, patch);
    return { entry: claimed as unknown as ChronicleEntry, updatedSettings: patch };
  }

  /** A fala do Mestre: a IA escreve a partir dos números; sem ela (ou com resposta torta), a frase local. */
  private async counsel(
    stats: MentorWeekStats,
    previous: MentorPrevious | null,
    rule: MentorRule,
    learned: string,
    adjustment: string,
  ): Promise<MentorCounsel> {
    if (this.gemini && envFlag('MENTOR_AI_ENABLED', true)) {
      const def = PROMPT_CATALOG['chronicles.mentor-counsel'];
      try {
        const parsed = await generateValidated(
          this.gemini,
          'chronicles.mentor-counsel',
          def.build({
            stats,
            learned,
            adjustment,
            previousAdjustment: previous?.adjustment ?? null,
            previousOutcome: previous?.outcome ?? null,
            ruleSuggestion: rule.kind,
            ruleReason: rule.reason,
          }),
          { responseMimeType: 'application/json' },
        );
        return {
          text: parsed.counsel,
          suggestion: parsed.suggestion,
          reason: parsed.reason,
          source: 'ai',
          accepted: false,
        };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Conselho do Mestre caiu na reserva local: ${reason}`);
      }
    }
    return {
      text: localCounsel({ stats, previous, suggestion: rule.kind, adjustment }),
      suggestion: rule.kind,
      reason: rule.reason,
      source: 'local',
      accepted: false,
    };
  }
}
