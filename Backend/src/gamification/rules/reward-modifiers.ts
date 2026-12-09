// Modificadores plugáveis da recompensa (Fase 6, seção 3.5 do plano). Cada um recebe o ganho proposto e o contexto e
// devolve o ganho ajustado e a explicação. A lista ativa é montada a partir das configurações; a Fase 10 troca a
// lista pela classe do personagem (Strategy), sem `if/else` espalhado.
import type { Reward } from './reward-rules.util';

/** De onde veio o lançamento (os modificadores escolhem a quem se aplicam). */
export type RewardSource =
  'task-completed' | 'focus-session' | 'check-in' | 'hp-change' | 'mission' | 'achievement' | 'bonus';

export interface ModifierContext {
  source: RewardSource;
  /** Dia local (AAAA-MM-DD) em que o ganho acontece. */
  dayKey: string;
  /** Semente determinística (a chave de idempotência): o rebuild e o sorteio dão o mesmo resultado. */
  seed: string;
  /** Dados do evento que o modificador pode consultar (dificuldade, foco, etc.). */
  facts?: Record<string, unknown>;
}

/** Piso único de penalidade no pipeline (Q23): nenhuma penalidade reduz abaixo de ×0,5. */
export const PENALTY_FLOOR = 0.5;

export interface RewardModifier {
  /** Identificador estável (vai para o snapshot e para o lançamento). */
  readonly id: string;
  /** Fator multiplicativo (< 1) quando o modificador é uma penalidade; só a pior penalidade se aplica. */
  penaltyFactor?: (ctx: ModifierContext) => number;
  /** Aplica-se a este lançamento? */
  applies(ctx: ModifierContext): boolean;
  /** Devolve um ganho novo (não altere o recebido). */
  apply(reward: Reward, ctx: ModifierContext): Reward;
}

export interface ModifiedReward {
  reward: Reward;
  /** Ids dos modificadores que mudaram algo, na ordem em que foram aplicados. */
  applied: string[];
}

const sameReward = (a: Reward, b: Reward) => a.xp === b.xp && a.coins === b.coins && a.hp === b.hp;

/** Passa o ganho pela lista de modificadores: bônus na ordem e, no fim, só a pior penalidade (piso ×0,5). */
export function applyModifiers(
  reward: Reward,
  ctx: ModifierContext,
  modifiers: readonly RewardModifier[],
): ModifiedReward {
  let current: Reward = { ...reward, explanation: [...reward.explanation] };
  const applied: string[] = [];
  const penalties: Array<{ modifier: RewardModifier; factor: number }> = [];

  for (const modifier of modifiers) {
    if (modifier.penaltyFactor) {
      if (modifier.applies(ctx)) {
        penalties.push({ modifier, factor: modifier.penaltyFactor(ctx) });
      }
      continue;
    }
    if (!modifier.applies(ctx)) continue;
    const next = modifier.apply(current, ctx);
    if (!sameReward(current, next) || next.explanation.length !== current.explanation.length) {
      applied.push(modifier.id);
    }
    current = next;
  }

  if (penalties.length > 0) {
    penalties.sort((a, b) => a.factor - b.factor);
    const worst = penalties[0];
    const effectiveFactor = Math.max(PENALTY_FLOOR, worst.factor);
    const penaltyCtx: ModifierContext = {
      ...ctx,
      facts: { ...(ctx.facts ?? {}), penaltyFactor: effectiveFactor },
    };
    const next = worst.modifier.apply(current, penaltyCtx);
    if (!sameReward(current, next) || next.explanation.length !== current.explanation.length) {
      applied.push(worst.modifier.id);
    }
    current = next;
  }

  return { reward: current, applied };
}
