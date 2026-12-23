/**
 * Configurações que o jogo lê (o resto do documento passa junto, sem tipo). Fica fora dos serviços para que `hp` e
 * `consistency` não importem `character.service`, que importa os dois: era o ciclo B-08 da Fase 7.
 */
export interface GameSettings {
  gamificationEnabled?: boolean;
  gamificationPaused?: boolean;
  penaltiesEnabled?: boolean;
  gentleMode?: boolean;
  hpGraceHours?: number;
  hpLossPerDay?: number;
  variableRewardsTier?: string;
  lootDropsEnabled?: boolean;
  streakFreezesPerMonth?: number;
  rewardWeightEffort?: number;
  rewardWeightFocus?: number;
  deepFocusBonus?: number;
  noiseWarnings?: boolean;
  durabilityEnabled?: boolean;
  deepMissionMinDifficulty?: number;
  deepMissionMinPomodoros?: number;
  dayModesEnabled?: boolean;
  dayBerserkMargin?: number;
  daySurvivalMargin?: number;
  daySurvivalFloor?: number;
  restedXpEnabled?: boolean;
  vitalInteractionsEnabled?: boolean;
  longFocusMinutes?: number;
  vitalAlertsEnabled?: boolean;
  rpePromptEnabled?: boolean;
  ultradianBreakEnabled?: boolean;
  ultradianBreakMinutes?: number;
  silenceNotifications?: boolean;
  rogueliteEnabled?: boolean;
  [key: string]: unknown;
}
