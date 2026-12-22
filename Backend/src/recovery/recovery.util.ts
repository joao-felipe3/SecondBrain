// Regras puras das Quests de Recuperação e da pausa ultradiana (Fase 14, itens 20 a 26).
export const RECOVERY_QUESTS = {
  /** Duas inspirações pelo nariz e uma expiração longa pela boca, por 2 min. */
  sigh: { seconds: 120, sanity: 8, energy: 3 },
  /** Caminhada olhando para longe. */
  walk: { seconds: 600, sanity: 12, energy: 8 },
} as const;
export type RecoveryQuestId = keyof typeof RECOVERY_QUESTS;
export const RECOVERY_QUEST_IDS = Object.keys(RECOVERY_QUESTS) as RecoveryQuestId[];

export const RECOVERY_TUNING = {
  questXp: 5,
  questHerbs: 1,
  /** Além disto a quest continua disponível, sem prêmio: descansar não é jeito de juntar pontos. */
  rewardsPerDay: 3,
  minutesBetweenRewards: 60,
  /** Parte do tempo que precisa passar (o relógio do navegador arredonda). */
  minShare: 0.95,
  breakSanity: 5,
  breakXp: 5,
  snoozeMinutes: 10,
} as const;

const MINUTE = 60_000;

export interface StoredRecovery {
  day: string;
  count: number;
  lastAt: string;
}

export interface RewardWindow {
  left: number;
  /** Quando a próxima volta a premiar; `null` se já premia ou se os prêmios de hoje acabaram. */
  nextAt: string | null;
}

export function rewardWindow(
  stored: StoredRecovery | null | undefined,
  today: string,
  now: Date,
): RewardWindow {
  const count = stored?.day === today ? stored.count : 0;
  const left = Math.max(0, RECOVERY_TUNING.rewardsPerDay - count);
  const nextAt = stored
    ? new Date(stored.lastAt).getTime() + RECOVERY_TUNING.minutesBetweenRewards * MINUTE
    : 0;
  return { left, nextAt: left && nextAt > now.getTime() ? new Date(nextAt).toISOString() : null };
}

export const questFinished = (quest: RecoveryQuestId, seconds: number): boolean =>
  seconds >= RECOVERY_QUESTS[quest].seconds * RECOVERY_TUNING.minShare;
