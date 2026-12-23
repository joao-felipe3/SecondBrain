import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ESTIMATES_START, LEARNING_TUNING, isMuted, learnedShift, trust } from '../rules/learning.util';
import type { ProgressSource } from '../rules/progress-sources';
import { SUGGESTION_KINDS, type SuggestionKind } from '../rules/suggestion.util';
import { ProgressSuggestion } from '../schemas/progress-suggestion.schema';

/** O que as respostas da pessoa ensinam (Fase 15A, item 9). Só contas sobre o histórico: nada vai para a IA. */
@Injectable()
export class ProgressLearningService {
  constructor(@InjectModel(ProgressSuggestion.name) private readonly model: Model<ProgressSuggestion>) {}

  async judge(
    userId: string,
    taskId: string,
    source: ProgressSource,
    kind: SuggestionKind,
  ): Promise<{ muted: boolean; trust: number }> {
    const answers = await this.answers(userId, taskId, source, kind);
    return { muted: isMuted(answers), trust: trust(answers) };
  }

  /** Quanto mover o começo estimado desta fonte, pelo que a pessoa costuma ajustar. */
  async startShift(userId: string, source: ProgressSource): Promise<number> {
    if (!ESTIMATES_START.includes(source)) return 0;
    const rows = await this.model
      .find({ userId, source, kind: 'session', auto: false, status: { $in: ['accepted', 'edited'] } })
      .sort({ answeredAt: -1 })
      .limit(LEARNING_TUNING.window)
      .select({ startedAt: 1, proposed: 1, shiftMinutes: 1 })
      .lean();
    return learnedShift(
      rows.map((row) => {
        const edit = row.proposed ? Number(row.startedAt) - Number(row.proposed.startedAt) : 0;
        // o que já foi movido por hábito continua contando, senão o acerto apagaria a lição
        return edit / 60_000 + (row.shiftMinutes ?? 0);
      }),
    );
  }

  /** As fontes que pararam de sugerir algo nesta tarefa. */
  async mutedSources(
    userId: string,
    taskId: string,
    sources: readonly ProgressSource[],
  ): Promise<ProgressSource[]> {
    const muted: ProgressSource[] = [];
    for (const source of sources) {
      for (const kind of SUGGESTION_KINDS) {
        if (!(await this.judge(userId, taskId, source, kind)).muted) continue;
        muted.push(source);
        break;
      }
    }
    return muted;
  }

  /** "Voltar a sugerir": as recusas antigas deixam de contar. */
  async forget(userId: string, taskId: string, source: ProgressSource): Promise<void> {
    await this.model.updateMany(
      {
        userId,
        source,
        status: { $in: ['discarded', 'edited'] },
        $or: [{ taskId }, { 'proposed.taskId': taskId }],
      },
      { $set: { forgotten: true } },
    );
  }

  /** `true` para o que foi aceito nesta tarefa; recusar ou passar para outra tarefa é `false`. */
  private async answers(
    userId: string,
    taskId: string,
    source: ProgressSource,
    kind: SuggestionKind,
  ): Promise<boolean[]> {
    const rows = await this.model
      .find({
        userId,
        source,
        kind,
        forgotten: { $ne: true },
        $or: [
          { status: { $in: ['accepted', 'discarded'] }, taskId },
          { status: 'edited', 'proposed.taskId': taskId },
        ],
      })
      .sort({ answeredAt: -1 })
      .limit(LEARNING_TUNING.window)
      .select({ status: 1, taskId: 1 })
      .lean();
    return rows.map((row) => row.status !== 'discarded' && row.taskId === taskId);
  }
}
