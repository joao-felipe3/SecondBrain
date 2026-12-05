import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Checkin, Player, XpEntry } from './player.schema';
import { HERO_MOODS, HERO_SLOTS, levelFromTotal, type HeroMood, type XpSource } from './player.levels';

/** O herói como o frontend recebe (contrato `PlayerAvatar` de `Frontend/stores/player.ts`, mais extras). */
export interface PlayerView {
  level: number;
  /** XP dentro do nível atual */
  xp: number;
  xpForNext: number;
  totalXp: number;
  mood: HeroMood;
  moodAt: string | null;
  equipped: Record<string, string>;
  /** últimos ganhos, do mais novo para o mais velho */
  recent: { source: XpSource; sourceId: string; amount: number; label: string; at: string }[];
}

export const RECENT_LIMIT = 5;
const ITEM_ID = /^[a-z0-9-]{1,40}$/;

/** Erro de chave duplicada do Mongo (o índice único do livro de XP). */
const isDuplicateKey = (err: unknown) => (err as { code?: number })?.code === 11000;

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

@Injectable()
export class PlayerService {
  constructor(
    @InjectModel(Player.name) private readonly players: Model<Player>,
    @InjectModel(XpEntry.name) private readonly ledger: Model<XpEntry>,
    @InjectModel(Checkin.name) private readonly checkins: Model<Checkin>,
  ) {}

  /** O herói do usuário; cria na primeira vez (upsert: duas chamadas juntas não duplicam). */
  async get(userId: string): Promise<Player> {
    return this.players.findOneAndUpdate(
      { userId: String(userId) },
      { $setOnInsert: { userId: String(userId) } },
      { upsert: true, new: true },
    );
  }

  async view(userId: string): Promise<PlayerView> {
    const [player, recent] = await Promise.all([
      this.get(userId),
      this.ledger.find({ userId: String(userId) }).sort({ at: -1 }).limit(RECENT_LIMIT).lean(),
    ]);
    const { level, xp, xpForNext } = levelFromTotal(player.totalXp ?? 0);
    return {
      level,
      xp,
      xpForNext,
      totalXp: player.totalXp ?? 0,
      mood: player.mood ?? 'neutro',
      moodAt: player.moodAt ? new Date(player.moodAt).toISOString() : null,
      equipped: { ...(player.equipped ?? {}) },
      recent: recent.map((e) => ({
        source: e.source,
        sourceId: e.sourceId,
        amount: e.amount,
        label: e.label ?? '',
        at: new Date(e.at).toISOString(),
      })),
    };
  }

  /**
   * Dá XP uma vez por origem: grava primeiro no livro (índice único) e só então soma no total. Repetir o mesmo
   * `source`/`sourceId` não faz nada. Devolve se contou.
   */
  async award(userId: string, source: XpSource, sourceId: string, amount: number, label = ''): Promise<boolean> {
    if (!(amount > 0) || !sourceId) return false;
    try {
      await this.ledger.create({
        userId: String(userId),
        source,
        sourceId: String(sourceId),
        amount: Math.round(amount),
        label: String(label).slice(0, 120),
        at: new Date(),
      });
    } catch (err) {
      if (isDuplicateKey(err)) return false;
      throw err;
    }
    await this.players.updateOne(
      { userId: String(userId) },
      { $inc: { totalXp: Math.round(amount) } },
      { upsert: true },
    );
    return true;
  }

  /** Check-in manual de humor (#2): o herói muda de estado (#3) e o histórico fica guardado. */
  async checkin(userId: string, mood: unknown): Promise<PlayerView> {
    const m = HERO_MOODS.find((x) => x === mood);
    if (!m) throw new BadRequestException('Humor inválido: use produtivo, neutro ou distracao.');
    const at = new Date();
    await this.players.updateOne({ userId: String(userId) }, { $set: { mood: m, moodAt: at } }, { upsert: true });
    await this.checkins.create({ userId: String(userId), mood: m, at });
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
