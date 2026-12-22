// O que um contrato de foco muda no jogo (Fase 13, item 16). Nada aqui tira XP, itens ou progresso que a pessoa já tem.
import { PENALTY_FLOOR, type RewardModifier } from './reward-modifiers';

export const CONTRACT_TUNING = {
  /** Cumprido: XP a cada 30 min inteiros, até o teto. Um contrato longo não pode valer mais que o trabalho. */
  xpPerHalfHour: 5,
  maxXp: 20,
  /** Saída antecipada: tarefas e focos rendem 15% menos XP por 2 horas. */
  earlyExitFactor: 0.85,
  earlyExitMs: 2 * 60 * 60_000,
} as const;

const HALF_HOUR_MS = 30 * 60_000;
/** Quem pede "90 minutos a partir de agora" recebe um pouco menos: o contrato só começa quando o pedido chega. */
const SLACK_MS = 2 * 60_000;

export const contractBonusXp = (durationMs: number): number =>
  Math.min(
    CONTRACT_TUNING.maxXp,
    Math.max(0, Math.floor((durationMs + SLACK_MS) / HALF_HOUR_MS)) * CONTRACT_TUNING.xpPerHalfHour,
  );

/** A última saída antecipada, guardada em `extra.contractExit` do personagem (ISO). */
export interface ContractExit {
  at: string;
  until: string;
}

/** Uma tarefa concluída antes da saída não perde nada, mesmo que chegue atrasada. */
export function earlyExitActive(exit: ContractExit | null | undefined, now: Date): boolean {
  if (!exit) return false;
  return new Date(exit.at) <= now && now < new Date(exit.until);
}

export const earlyExitModifier: RewardModifier = {
  id: 'contract-exit',
  penaltyFactor: () => CONTRACT_TUNING.earlyExitFactor,
  applies: (ctx) => ctx.source === 'task-completed' || ctx.source === 'focus-session',
  apply: (reward, ctx) => {
    const factor = Number(ctx.facts?.penaltyFactor ?? CONTRACT_TUNING.earlyExitFactor);
    return {
      ...reward,
      xp: Math.round(reward.xp * Math.max(PENALTY_FLOOR, factor)),
      explanation: [
        ...reward.explanation,
        'Saída antecipada do contrato de foco: −15% de XP por 2 horas',
      ],
    };
  },
};
