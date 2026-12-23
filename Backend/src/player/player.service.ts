import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Player } from './player.schema';
import {
  HERO_MOODS,
  HERO_SLOTS,
  MOOD_FROM_CHARACTER,
  MOOD_TO_CHARACTER,
  levelFromTotal,
  type HeroMood,
} from './player.levels';
import { CharacterService } from '../gamification/services/character.service';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import type { MoodView } from '../gamification/rules/check-in.util';

/** Um ganho recente, como o herói mostra ("Últimos ganhos"). */
export interface XpGainView {
  /** de onde veio: o tipo do lançamento do razão (tarefa, foco, missão, conquista...) */
  source: string;
  sourceId: string;
  amount: number;
  label: string;
  at: string;
}

/** O herói como o frontend recebe (contrato `PlayerView` de `Frontend/composables/api/usePlayerApi.ts`). */
export interface PlayerView {
  level: number;
  /** XP dentro do nível atual */
  xp: number;
  xpForNext: number;
  totalXp: number;
  mood: HeroMood;
  moodAt: string | null;
  equipped: Record<string, string>;
  /** últimos ganhos de XP, do mais novo para o mais velho */
  recent: XpGainView[];
}

export const RECENT_LIMIT = 5;
const ITEM_ID = /^[a-z0-9-]{1,40}$/;

/**
 * Limpa um pedido de equipamento: só slots conhecidos; texto = equipa, null/'' = tira, ausente = não mexe.
 * Devolve `$set`/`$unset` prontos para o update.
 */
export function sanitizeEquipped(input: Record<string, unknown> | null | undefined): {
  set: Record<string, string>;
  unset: Record<string, ''>;
} {
  const set: Record<string, string> = {};
  const unset: Record<string, ''> = {};
  for (const slot of HERO_SLOTS) {
    const v = input?.[slot];
    if (v === undefined) continue; // ausente (ou campo vazio do DTO transformado): não mexe
    if (v === null || v === '') unset[`equipped.${slot}`] = '';
    else if (typeof v === 'string' && ITEM_ID.test(v)) set[`equipped.${slot}`] = v;
    else throw new BadRequestException(`Item inválido para o slot "${slot}".`);
  }
  return { set, unset };
}

/**
 * O herói do jogador (fase 6): a fachada que a arte usa. O equipamento mora aqui; nível, XP, humor e ganhos vêm da
 * gamificação (fonte única desde 05/12/2026), que dá XP pelos eventos de tarefa e pomodoro.
 */
@Injectable()
export class PlayerService {
  constructor(
    @InjectModel(Player.name) private readonly players: Model<Player>,
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
  ) {}

  /** O herói do usuário; cria na primeira vez (upsert: duas chamadas juntas não duplicam). */
  async get(userId: string): Promise<Player> {
    const player: unknown = await this.players.findOneAndUpdate(
      { userId: String(userId) },
      { $setOnInsert: { userId: String(userId) } },
      { upsert: true, returnDocument: 'after' },
    );
    return player as Player;
  }

  async view(userId: string): Promise<PlayerView> {
    const uid = String(userId);
    const player = await this.get(uid);
    const snapshot = await this.character.snapshot(uid);
    const recent = await this.ledger.recent(uid, 20);
    const { level, xp, xpForNext } = levelFromTotal(snapshot.xp);
    const mood = snapshot.mood as MoodView | null;
    return {
      level,
      xp,
      xpForNext,
      totalXp: snapshot.xp,
      mood: mood ? MOOD_FROM_CHARACTER[mood.value] : 'neutro',
      moodAt: mood?.at ?? null,
      equipped: { ...(player.equipped ?? {}) },
      recent: recent
        .filter((e) => Number(e.deltas?.xp) > 0)
        .slice(0, RECENT_LIMIT)
        .map((e) => ({
          source: e.kind,
          sourceId: e.source?.refId ?? e.idempotencyKey,
          amount: Number(e.deltas.xp),
          label: (e.explanation ?? [])[0] ?? '',
          at: new Date(e.createdAt ?? e.occurredAt).toISOString(),
        })),
    };
  }

  /** Check-in de humor (#2): vai para a gamificação (um por hora); o herói muda de estado (#3). */
  async checkin(userId: string, mood: unknown, late?: string): Promise<PlayerView> {
    const m = HERO_MOODS.find((x) => x === mood);
    if (!m) throw new BadRequestException('Humor inválido: use produtivo, neutro ou distracao.');
    await this.character.checkIn(String(userId), MOOD_TO_CHARACTER[m], new Date(), late);
    return this.view(userId);
  }

  async setEquipped(userId: string, input: Record<string, unknown>): Promise<PlayerView> {
    const { set, unset } = sanitizeEquipped(input);
    const update: Record<string, unknown> = {};
    if (Object.keys(set).length) update.$set = set;
    if (Object.keys(unset).length) update.$unset = unset;
    if (Object.keys(update).length) {
      await this.players.updateOne({ userId: String(userId) }, update, { upsert: true });
    }
    return this.view(userId);
  }
}
