import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Checkin, XpEntry } from '../../player/player.schema';
import { MOOD_TO_CHARACTER } from '../../player/player.levels';
import { GameLedgerService } from './game-ledger.service';
import { REWARD_TUNING } from '../rules/reward-rules.util';
import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import { focusSessionKey } from '../listeners/game-events.listener';

export interface PlayerXpImportResult {
  dryRun: boolean;
  /** ganhos no livro antigo do herói (`player_xp`) deste usuário */
  found: number;
  /** quantos entram agora (os que já estão no razão ficam de fora) */
  toImport: number;
  alreadyCounted: number;
  xp: number;
  coins: number;
  /** o último check-in do herói vira o humor da ficha, se ela ainda não tiver um */
  moodImported: boolean;
}

/**
 * Importa o XP que o herói ganhou antes da gamificação virar a fonte única (05/12/2026): cada linha de `player_xp`
 * vira um lançamento no razão. Tarefas e sessões usam a MESMA chave do evento ao vivo (`task.completed:<id>` e
 * `pomodoro.session_logged:<usuário>:<tipo>:<início>`), então nada que a gamificação já pagou conta de novo. Rodar de
 * novo não muda nada. Com `dryRun` (o padrão), só conta.
 */
@Injectable()
export class PlayerXpImportService {
  constructor(
    @InjectModel(XpEntry.name) private readonly oldLedger: Model<XpEntry>,
    @InjectModel(Checkin.name) private readonly oldCheckins: Model<Checkin>,
    private readonly ledger: GameLedgerService,
  ) {}

  /** Tarefa: a chave do evento ao vivo. Sessão: o `tipo:início` do livro antigo vira a chave ao vivo das sessões. */
  private static keyOf(userId: string, entry: { source: string; sourceId: string }): string {
    if (entry.source === 'task') return `task.completed:${entry.sourceId}`;
    const [kind, ...rest] = String(entry.sourceId).split(':');
    return focusSessionKey(userId, kind, rest.join(':'));
  }

  async run(userId: string, dryRun = true): Promise<PlayerXpImportResult> {
    const uid = String(userId);
    const rows = await this.oldLedger.find({ userId: uid }).sort({ at: 1, _id: 1 }).lean();
    const state = await this.ledger.getState(uid);
    const tz = normalizeTzOffset(state.tzOffsetMinutes);

    let toImport = 0;
    let alreadyCounted = 0;
    let xp = 0;
    let coins = 0;
    for (const row of rows) {
      const key = PlayerXpImportService.keyOf(uid, row);
      if (await this.ledger.has(key)) {
        alreadyCounted += 1;
        continue;
      }
      const amount = Math.max(0, Math.round(Number(row.amount) || 0));
      const rowCoins = Math.round(amount * REWARD_TUNING.coinsPerXp);
      toImport += 1;
      xp += amount;
      coins += rowCoins;
      if (dryRun) continue;
      const at = new Date(row.at ?? Date.now());
      await this.ledger.record({
        userId: uid,
        kind: row.source === 'task' ? 'task-completed' : 'focus-session',
        deltas: { xp: amount, coins: rowCoins },
        idempotencyKey: key,
        dayKey: localDayKey(at, tz),
        occurredAt: at,
        source: { event: 'import.player_xp', refId: row.sourceId },
        explanation: [row.label ? `Importado do herói: ${row.label}` : 'Importado do herói'],
        meta: {
          imported: 'player_xp',
          oldSource: row.source,
          // focos antigos contam nas missões e conquistas de foco (só foco e sprint concluídos rendiam XP lá)
          ...(row.source === 'pomodoro'
            ? { sessionKind: String(row.sourceId).split(':')[0], completed: true }
            : {}),
        },
      });
    }

    let moodImported = false;
    const extra = state.extra ?? {};
    if (!extra.mood) {
      const last = await this.oldCheckins.findOne({ userId: uid }).sort({ at: -1 }).lean();
      const mood = last ? MOOD_TO_CHARACTER[last.mood] : undefined;
      if (last && mood) {
        moodImported = true;
        if (!dryRun) {
          await this.ledger.setExtra(uid, {
            mood: { value: mood, at: new Date(last.at).toISOString() },
          });
        }
      }
    }

    return { dryRun, found: rows.length, toImport, alreadyCounted, xp, coins, moodImported };
  }
}
