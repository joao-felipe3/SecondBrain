export interface ThreatResult {
  threatLevel: number;
  hoursRemaining: number;
  inFury: boolean;
  sanityDrain: number;
}

/**
 * Calcula `Threat_Level = 1 / Dias_Para_Deadline`.
 * Tarefas abertas com prazo < 24h entram em fúria e drenam Sanidade proporcionalmente.
 */
export function computeThreatLevel(deadline: Date | string, now: Date = new Date()): ThreatResult {
  const dueMs = new Date(deadline).getTime();
  const nowMs = now.getTime();
  const hoursRemaining = (dueMs - nowMs) / 3_600_000;
  const daysRemaining = Math.max(0.05, hoursRemaining / 24);
  const threatLevel = Number(Math.min(20, 1 / daysRemaining).toFixed(2));
  const inFury = hoursRemaining < 24;
  const sanityDrain = inFury ? Math.min(15, Math.max(1, Math.round(threatLevel * 2))) : 0;

  return {
    threatLevel,
    hoursRemaining: Number(hoursRemaining.toFixed(2)),
    inFury,
    sanityDrain,
  };
}

export interface RogueliteRetreatInput {
  hp: number;
  sanity: number;
  maxHp?: number;
  maxSanity?: number;
  bossCurrentHp?: number;
  bossMaxHp?: number;
}

export interface RogueliteRetreatPlan {
  shouldTrigger: boolean;
  restoredHp: number;
  restoredSanity: number;
  hpDelta: number;
  sanityDelta: number;
  nextBossHp: number | null;
  bossRegenAmount: number;
}

/**
 * Calcula o plano de Recuo ao Acampamento (Roguelite):
 * restaura Herói a 70% de HP/Sanidade e regenera +25% do Boss atual,
 * preservando Nível, XP, Moedas, Loot, Conquistas e Skill Tree.
 */
export function computeRogueliteRetreat(input: RogueliteRetreatInput): RogueliteRetreatPlan {
  const maxHp = input.maxHp ?? 100;
  const maxSanity = input.maxSanity ?? 100;
  const shouldTrigger = input.hp <= 0 || input.sanity <= 0;
  const restoredHp = Math.round(maxHp * 0.7);
  const restoredSanity = Math.round(maxSanity * 0.7);

  let nextBossHp: number | null = null;
  let bossRegenAmount = 0;
  if (
    typeof input.bossCurrentHp === 'number' &&
    typeof input.bossMaxHp === 'number' &&
    input.bossMaxHp > 0
  ) {
    const gain = Math.round(input.bossMaxHp * 0.25);
    nextBossHp = Math.min(input.bossMaxHp, Math.max(0, input.bossCurrentHp) + gain);
    bossRegenAmount = nextBossHp - Math.max(0, input.bossCurrentHp);
  }

  return {
    shouldTrigger,
    restoredHp,
    restoredSanity,
    hpDelta: restoredHp - input.hp,
    sanityDelta: restoredSanity - input.sanity,
    nextBossHp,
    bossRegenAmount,
  };
}
