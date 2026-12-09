// Recompensas da Onda B (itens 11, 18, 24 e 25): bônus surpresa por faixa, multiplicador de foco profundo e o aviso
// de ruído. Tudo determinístico: o sorteio usa a chave do lançamento como semente, então o rebuild dá o mesmo valor.
// Os números ficam em `REWARD_TUNING` (`reward-rules.util.ts`).
import type { RewardModifier } from './reward-modifiers';
import { REWARD_TUNING, type Reward } from './reward-rules.util';

/** Chance e tamanho do bônus surpresa em cada faixa (a faixa `off` não sorteia). */
export const VARIABLE_REWARD_TIERS_TUNING = {
  light: { chance: 0.1, bonus: 0.25, label: 'leve' },
  medium: { chance: 0.15, bonus: 0.5, label: 'média' },
  high: { chance: 0.2, bonus: 1, label: 'alta' },
} as const;
export type ActiveTier = keyof typeof VARIABLE_REWARD_TIERS_TUNING;

/** Foco profundo: tarefa com pelo menos estes pomodoros feitos, ou foco completo com pelo menos estes minutos. */
export const DEEP_FOCUS_TUNING = {
  minPomodorosOnTask: 3,
  minFocusMinutes: 45,
} as const;

export const isActiveTier = (tier: unknown): tier is ActiveTier =>
  typeof tier === 'string' && tier in VARIABLE_REWARD_TIERS_TUNING;

/** Número em [0, 1) tirado de um texto (FNV-1a de 32 bits). Mesmo texto, mesmo número. */
export function seededUnit(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x1_0000_0000;
}

const boost = (reward: Reward, factor: number, line: string): Reward => {
  const xp = Math.round(reward.xp * factor);
  const coins = Math.round(reward.coins * factor);
  return { ...reward, xp, coins, explanation: [...reward.explanation, line] };
};

/**
 * Bônus surpresa (itens 11 e 18): ao concluir uma tarefa, sorteia pela faixa. Só em conclusões (foco e check-in não
 * sorteiam) e só quando a faixa está ligada; a explicação diz que veio do sorteio, sempre.
 */
export function variableRewardModifier(tier: ActiveTier): RewardModifier {
  const { chance, bonus, label } = VARIABLE_REWARD_TIERS_TUNING[tier];
  return {
    id: `variable-reward:${tier}`,
    applies: (ctx) => ctx.source === 'task-completed',
    apply: (reward, ctx) => {
      if (seededUnit(`${ctx.seed}:surpresa`) >= chance) return reward;
      const extraXp = Math.max(1, Math.round(reward.xp * bonus));
      const extraCoins = Math.round(reward.coins * bonus);
      return {
        ...reward,
        xp: reward.xp + extraXp,
        coins: reward.coins + extraCoins,
        explanation: [...reward.explanation, `Bônus surpresa (faixa ${label}): +${extraXp} XP`],
      };
    },
  };
}

/** A tarefa ou o foco contam como trabalho profundo? */
export function isDeepWork(source: string, facts: Record<string, unknown> | undefined): boolean {
  if (source === 'task-completed') {
    return Number(facts?.pomodorosDid ?? 0) >= DEEP_FOCUS_TUNING.minPomodorosOnTask;
  }
  if (source === 'focus-session') {
    return (
      (facts?.kind === 'focus' || facts?.kind === 'maker') &&
      facts?.completed === true &&
      Number(facts?.actualSeconds ?? 0) >= DEEP_FOCUS_TUNING.minFocusMinutes * 60
    );
  }
  return false;
}

/** Multiplicador de foco profundo (item 25): +`bonusPercent`% em XP e moedas no trabalho profundo. */
export function deepFocusModifier(bonusPercent: number): RewardModifier {
  const pct = Math.min(200, Math.max(0, Math.round(Number(bonusPercent) || 0)));
  return {
    id: 'deep-focus',
    applies: (ctx) => pct > 0 && isDeepWork(ctx.source, ctx.facts),
    apply: (reward) => boost(reward, 1 + pct / 100, `Foco profundo: +${pct}%`),
  };
}

export interface NoiseStatus {
  trivialsToday: number;
  /** "Isso está virando ruído": passou das triviais com valor cheio. */
  warning: boolean;
}

/** Aviso de ruído (item 24): muitas tarefas triviais no mesmo dia. */
export function noiseStatus(trivialsToday: number): NoiseStatus {
  const count = Math.max(0, Math.floor(Number(trivialsToday) || 0));
  return { trivialsToday: count, warning: count > REWARD_TUNING.trivialFreePerDay };
}

/** Segunda-feira (AAAA-MM-DD) da semana de um dia local. */
export function weekStart(dayKey: string): string {
  const noon = Date.parse(`${dayKey}T12:00:00.000Z`);
  const weekday = new Date(noon).getUTCDay(); // 0 = domingo
  const back = (weekday + 6) % 7;
  return new Date(noon - back * 86_400_000).toISOString().slice(0, 10);
}
