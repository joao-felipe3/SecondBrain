// Snapshot versionado do personagem: o contrato que o Frontend lê agora e a Fase 10 consome (item 21). Nunca devolve
// dados brutos do razão. Energia e Mana são uma barra só (ADR-023).
import { RULES_VERSION, levelProgress } from './reward-rules.util';

/** Sobe quando o formato do snapshot muda de um jeito que quebra quem lê. */
export const SNAPSHOT_SCHEMA_VERSION = 2;

export type GameStatus = 'active' | 'paused' | 'disabled';

export interface GameSwitches {
  gamificationEnabled?: boolean;
  gamificationPaused?: boolean;
}

/** Desligado vence pausado; sem configuração, o jogo está ligado. */
export function gameStatus(settings: GameSwitches | null | undefined): GameStatus {
  if (settings?.gamificationEnabled === false) return 'disabled';
  if (settings?.gamificationPaused === true) return 'paused';
  return 'active';
}

export interface SnapshotState {
  xp?: number;
  coins?: number;
  hp?: number;
  maxHp?: number;
  updatedAt?: Date | null;
}

/** Partes que as ondas seguintes preenchem (check-in, streak, conquistas...). */
export interface SnapshotExtras {
  mood?: unknown;
  streak?: unknown;
  achievements?: unknown[];
  modifiers?: string[];
  energy?: number | null;
  sanity?: number | null;
  retreatAt?: string | null;
  buffs?: string[];
  [key: string]: unknown;
}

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
  energy: number | null;
  /** @deprecated Cópia de `energy` para quem ainda lê a versão 1. Sai no fim da Fase 14. */
  mana: number | null;
  sanity: number | null;
  /** Último Recuo ao Acampamento (Roguelite), para a tela avisar uma vez. */
  retreatAt: string | null;
  buffs: string[];
  updatedAt: string | null;
  [key: string]: unknown;
}

export function buildSnapshot(
  userId: string,
  state: SnapshotState | null,
  settings: GameSwitches | null,
  extras: SnapshotExtras = {},
): CharacterSnapshot {
  const xp = Math.max(0, Number(state?.xp) || 0);
  const maxHp = Number(state?.maxHp) || 100;
  const {
    mood = null,
    streak = null,
    achievements = [],
    modifiers = [],
    energy = null,
    sanity = null,
    retreatAt = null,
    buffs = [],
    ...rest
  } = extras;
  return {
    ...rest,
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    rulesVersion: RULES_VERSION,
    userId,
    status: gameStatus(settings),
    ...levelProgress(xp),
    xp,
    coins: Math.max(0, Number(state?.coins) || 0),
    hp: Math.min(maxHp, Math.max(1, Number(state?.hp ?? maxHp))),
    maxHp,
    mood,
    streak,
    achievements,
    modifiers,
    energy,
    mana: energy,
    sanity,
    retreatAt,
    buffs,
    updatedAt: state?.updatedAt ? new Date(state.updatedAt).toISOString() : null,
  };
}
