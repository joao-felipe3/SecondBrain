// Padrões e limites das configurações de produtividade (Fase 5). Usados pelo schema, pelo serviço e pelos testes.

export interface NumericLimit {
  min: number;
  max: number;
}

/** Valores novos, com a faixa aceita: fora dela o serviço limita ao mínimo ou ao máximo. */
export const PRODUCTIVITY_LIMITS = {
  /** Máximo de tarefas em "Em Andamento"; 0 desliga o limite. */
  wipLimit: { min: 0, max: 20 },
  pomodoroFocusMin: { min: 1, max: 120 },
  pomodoroShortBreakMin: { min: 1, max: 60 },
  pomodoroLongBreakMin: { min: 1, max: 120 },
  /** Minutos sem atividade antes de sugerir a retomada. */
  idleMinutes: { min: 1, max: 240 },
  /** Minutos de trabalho que cabem num dia (base dos blocos e do replanejamento). */
  dailyCapacityMinutes: { min: 30, max: 1440 },
} as const satisfies Record<string, NumericLimit>;

export type ProductivityNumericKey = keyof typeof PRODUCTIVITY_LIMITS;

export const SETTINGS_DEFAULTS = {
  silenceNotifications: false,
  darkMode: false,
  soundEnabled: true,
  notificationTimeBeforeDueMinutes: 10,
  wipLimit: 3,
  pomodoroFocusMin: 25,
  pomodoroShortBreakMin: 5,
  pomodoroLongBreakMin: 15,
  idleMinutes: 30,
  dailyCapacityMinutes: 240,
  notifyDeadline: true,
  notifyIdle: false,
  lastWeeklyReviewAt: null as Date | null,
};
