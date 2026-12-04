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
  /** Chamadas de IA por dia no Quick Add (os créditos são finitos); 0 desliga a IA e deixa só as regras locais. */
  quickAddAiMaxPerDay: { min: 0, max: 500 },
  /** Hora do dia (0 a 23) a partir da qual o lembrete de prazo pode aparecer. */
  deadlineReminderHour: { min: 0, max: 23 },
  /** 0 = avisa no dia do prazo; 1 = avisa na véspera. */
  deadlineReminderLeadDays: { min: 0, max: 1 },
  /** Pesos do plano do dia, em % (100 = o padrão; 0 ignora aquele fator; 200 dobra). */
  planWeightDeadline: { min: 0, max: 200 },
  planWeightPriority: { min: 0, max: 200 },
  planWeightWave: { min: 0, max: 200 },
  planWeightDependencies: { min: 0, max: 200 },
} as const satisfies Record<string, NumericLimit>;

export type ProductivityNumericKey = keyof typeof PRODUCTIVITY_LIMITS;

export const SETTINGS_DEFAULTS = {
  silenceNotifications: false,
  soundEnabled: true,
  notificationTimeBeforeDueMinutes: 10,
  wipLimit: 3,
  pomodoroFocusMin: 25,
  pomodoroShortBreakMin: 5,
  pomodoroLongBreakMin: 15,
  idleMinutes: 30,
  dailyCapacityMinutes: 240,
  quickAddAiMaxPerDay: 30,
  deadlineReminderHour: 9,
  deadlineReminderLeadDays: 0,
  planWeightDeadline: 100,
  planWeightPriority: 100,
  planWeightWave: 100,
  planWeightDependencies: 100,
  /** A lista "Hoje" mostra só as 7 mais importantes (o resto fica em "mais N"). */
  minimalToday: true,
  notifyDeadline: true,
  notifyIdle: false,
  lastWeeklyReviewAt: null as Date | null,
  savedViews: [] as SavedView[],
};

/** Visões salvas do mural: até 20 por usuário, nome de até 40 caracteres. */
export const SAVED_VIEWS_LIMITS = {
  maxViews: 20,
  maxNameLength: 40,
  maxIdLength: 64,
  maxFilterLength: 64,
} as const;

export const SAVED_VIEW_FILTER_KEYS = [
  'projectFilter',
  'typeFilter',
  'priorityFilter',
  'statusFilter',
  'difficultyFilter',
  'dueFilter',
] as const;
export const SAVED_VIEW_SORT_KEYS = ['', 'deadline', 'priority', 'difficulty', 'created'] as const;
export const SAVED_VIEW_SORT_DIRECTIONS = ['asc', 'desc'] as const;

export interface SavedView {
  id: string;
  name: string;
  filters: Partial<Record<(typeof SAVED_VIEW_FILTER_KEYS)[number], string>>;
  sort: {
    key: (typeof SAVED_VIEW_SORT_KEYS)[number];
    direction: (typeof SAVED_VIEW_SORT_DIRECTIONS)[number];
  };
}
