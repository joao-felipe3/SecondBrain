/**
 * Sinal de alerta de um risco: o que observar e quando ele "dispara". Os sinais baseados em dados
 * (horas registradas, dias sem registro, atraso da onda) o app confere sozinho; os demais viram uma
 * pergunta periódica ("isso aconteceu?"). Funções puras, sem banco.
 */

export type SignalMetric = 'weekly_hours' | 'weeks_without_session' | 'wave_delay_days' | 'manual';

export interface RiskSignal {
  metric: SignalMetric;
  /** weekly_hours: horas mínimas por semana; wave_delay_days: dias de atraso tolerados */
  threshold: number;
  /** weekly_hours/weeks_without_session: semanas observadas; manual: de quantas em quantas semanas perguntar */
  weeks: number;
}

export type SignalState = 'ok' | 'triggered' | 'ask' | 'no_data';

export interface SignalReading {
  state: SignalState;
  /** frase curta para o cartão: onde o sinal está agora */
  detail: string;
}

export interface SignalContext {
  now: Date;
  /** registros de progresso do projeto */
  progress: Array<{ date: Date; hours: number }>;
  /** onda atual e quantos dias ela passou do fim (null sem ondas) */
  currentWave: { waveNumber: number; delayDays: number } | null;
  /** quando o risco foi criado (referência da pergunta manual) */
  createdAt: Date;
  lastCheckAt?: Date | null;
  /** o usuário respondeu "aconteceu" e ainda não tratou */
  triggeredAt?: Date | null;
  /** o usuário disse que já tratou um sinal automático: ele só volta a disparar depois do período */
  handledAt?: Date | null;
}

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

const METRICS: SignalMetric[] = ['weekly_hours', 'weeks_without_session', 'wave_delay_days', 'manual'];

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** Valida o sinal vindo da IA ou do usuário; dados ausentes ganham padrões razoáveis */
export function normalizeSignal(raw: unknown): RiskSignal {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const metric = METRICS.includes(r.metric as SignalMetric) ? (r.metric as SignalMetric) : 'manual';
  const num = (v: unknown, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const weeks = clamp(Math.round(num(r.weeks, metric === 'manual' ? 2 : 2)), 1, 12);
  let threshold = 0;
  if (metric === 'weekly_hours') threshold = clamp(num(r.threshold, 2), 0.5, 80);
  if (metric === 'wave_delay_days') threshold = clamp(Math.round(num(r.threshold, 7)), 1, 120);
  return { metric, threshold, weeks };
}

function hoursBetween(progress: SignalContext['progress'], from: number, to: number): number {
  return progress.reduce((s, e) => {
    const t = e.date.getTime();
    return t > from && t <= to ? s + e.hours : s;
  }, 0);
}

export function evaluateSignal(signal: RiskSignal, ctx: SignalContext): SignalReading {
  const reading = readSignal(signal, ctx);
  if (reading.state !== 'triggered' || signal.metric === 'manual' || !ctx.handledAt) return reading;
  const again = ctx.handledAt.getTime() + signal.weeks * WEEK;
  if (ctx.now.getTime() >= again) return reading;
  const days = Math.ceil((again - ctx.now.getTime()) / DAY);
  return { state: 'ok', detail: `Você já tratou. Volta a ser conferido em ${days} dia(s).` };
}

function readSignal(signal: RiskSignal, ctx: SignalContext): SignalReading {
  const now = ctx.now.getTime();
  const entries = ctx.progress.filter((e) => e.hours > 0 && e.date.getTime() <= now);
  const first = entries.length ? Math.min(...entries.map((e) => e.date.getTime())) : null;
  const last = entries.length ? Math.max(...entries.map((e) => e.date.getTime())) : null;

  if (signal.metric === 'wave_delay_days') {
    const w = ctx.currentWave;
    if (!w) return { state: 'no_data', detail: 'Planeje as ondas para acompanhar este sinal.' };
    if (w.delayDays > signal.threshold) {
      return { state: 'triggered', detail: `Onda ${w.waveNumber} atrasada há ${w.delayDays} dias.` };
    }
    const delay = w.delayDays > 0 ? `${w.delayDays} dia(s) de atraso` : 'no prazo';
    return {
      state: 'ok',
      detail: `Onda ${w.waveNumber}: ${delay} (limite: ${signal.threshold} dias).`,
    };
  }

  if (signal.metric === 'weekly_hours') {
    if (first === null) {
      return { state: 'no_data', detail: 'Registre seu progresso para o app acompanhar este sinal.' };
    }
    const lastSeven = hoursBetween(entries, now - WEEK, now);
    const status = `${fmt(lastSeven)} de ${fmt(signal.threshold)} h nos últimos 7 dias`;
    // só dispara com semanas completas de histórico: um projeto novo não é "abaixo do mínimo"
    const fullHistory = first <= now - signal.weeks * WEEK;
    const allBelow = Array.from({ length: signal.weeks }, (_, i) =>
      hoursBetween(entries, now - (i + 1) * WEEK, now - i * WEEK),
    ).every((h) => h < signal.threshold);
    if (fullHistory && allBelow) {
      return {
        state: 'triggered',
        detail: `${signal.weeks} semana(s) seguidas abaixo de ${fmt(signal.threshold)} h (${status}).`,
      };
    }
    return { state: 'ok', detail: `${status}.` };
  }

  if (signal.metric === 'weeks_without_session') {
    if (last === null) {
      return { state: 'no_data', detail: 'Registre seu progresso para o app acompanhar este sinal.' };
    }
    const days = Math.floor((now - last) / DAY);
    const limit = signal.weeks * 7;
    return days >= limit
      ? { state: 'triggered', detail: `Sem registro há ${days} dias.` }
      : { state: 'ok', detail: `Último registro há ${days} dia(s) (limite: ${limit}).` };
  }

  // manual
  if (ctx.triggeredAt) return { state: 'triggered', detail: 'Você marcou que isso aconteceu.' };
  const since = (ctx.lastCheckAt ?? ctx.createdAt).getTime();
  const nextAsk = since + signal.weeks * WEEK;
  if (now >= nextAsk) return { state: 'ask', detail: 'Isso aconteceu?' };
  const days = Math.ceil((nextAsk - now) / DAY);
  return { state: 'ok', detail: `Próxima pergunta em ${days} dia(s).` };
}
