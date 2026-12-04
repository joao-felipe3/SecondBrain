// Tipos e leituras do snapshot do personagem (`GET /character/:userId`, Fase 6). O contrato é versionado
// (`schemaVersion`); campos que o cliente não conhece passam sem quebrar nada.

export type GameStatus = 'active' | 'paused' | 'disabled';

export interface CharacterSnapshot {
  schemaVersion: number;
  rulesVersion: number;
  userId: string;
  status: GameStatus;
  level: number;
  xp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpToNext: number;
  coins: number;
  hp: number;
  maxHp: number;
  mood: unknown;
  streak: unknown;
  achievements: unknown[];
  modifiers: string[];
  energy: null;
  mana: null;
  sanity: null;
  updatedAt: string | null;
  [key: string]: unknown;
}

/** Um lançamento do razão, como a API devolve (para "por que ganhei isso"). */
export interface LedgerEntryView {
  _id?: string;
  kind: string;
  deltas: { xp: number; coins: number; hp: number };
  explanation: string[];
  modifiers?: string[];
  dayKey: string;
  occurredAt: string;
  createdAt?: string;
}

/** Quanto da barra de XP do nível atual está cheio (0 a 100). */
export function levelPercent(
  snapshot: Pick<CharacterSnapshot, 'xpIntoLevel' | 'xpForNextLevel'> | null,
) {
  if (!snapshot || !(snapshot.xpForNextLevel > 0)) return 0;
  const pct = (snapshot.xpIntoLevel / snapshot.xpForNextLevel) * 100;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

/** Quanto do HP está cheio (0 a 100). */
export function hpPercent(snapshot: Pick<CharacterSnapshot, 'hp' | 'maxHp'> | null) {
  if (!snapshot || !(snapshot.maxHp > 0)) return 0;
  return Math.min(100, Math.max(0, Math.round((snapshot.hp / snapshot.maxHp) * 100)));
}

export const STATUS_LABELS: Record<GameStatus, string> = {
  active: 'Em jornada',
  paused: 'Jogo pausado',
  disabled: 'Jogo desligado',
};

/** "+12 XP · +2 moedas · −5 HP", só com o que mudou. */
export function deltaLabel(deltas: { xp?: number; coins?: number; hp?: number } | null | undefined) {
  const parts: string[] = [];
  const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  if (deltas?.xp) parts.push(`${signed(deltas.xp)} XP`);
  if (deltas?.coins)
    parts.push(`${signed(deltas.coins)} ${Math.abs(deltas.coins) === 1 ? 'moeda' : 'moedas'}`);
  if (deltas?.hp) parts.push(`${signed(deltas.hp)} HP`);
  return parts.join(' · ');
}
