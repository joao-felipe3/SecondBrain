// O ritmo ultradiano da pessoa (Fase 14, itens 23 e 24), lido das sequências de foco sem pausa. Regras puras.
import { FOCUS_KINDS, PRESSURE_TUNING } from '../gamification/rules/sanity-pressure.util';

export const RHYTHM_TUNING = {
  defaultMinutes: 80,
  minMinutes: 60,
  maxMinutes: 90,
  /** Uma sequência a partir daqui é longa e entra na conta; com menos amostras que isto, vale o padrão. */
  longStretchMinutes: 45,
  minSamples: 10,
  /** Parar por cansaço, ser interrompido ou marcar estresse alto depois pesa mais que parar por parar. */
  strainWeight: 2,
  stressWindowMinutes: 120,
  historyDays: 60,
  roundTo: 5,
} as const;

const MINUTE = 60_000;

export interface RhythmSession {
  kind: string;
  startedAt: Date;
  endedAt: Date;
  actualSeconds: number;
  completed?: boolean;
  switchReason?: string | null;
  interruptions?: readonly { at: Date }[] | null;
}

export interface RhythmStretch {
  endedAt: Date;
  minutes: number;
  /** Minuto da primeira interrupção ou da parada por cansaço; `null` numa sequência tranquila. */
  strainedAt: number | null;
}

/** Junta as sessões separadas por menos de uma pausa. A sessão com o relógio parado no meio fica de fora. */
export function focusStretches(sessions: readonly RhythmSession[]): RhythmStretch[] {
  const pause = PRESSURE_TUNING.breakMinutes * MINUTE;
  const seen = new Set<number>();
  const ordered = sessions
    .filter((s) => (FOCUS_KINDS as readonly string[]).includes(s.kind))
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
    .filter((s) => !seen.has(s.startedAt.getTime()) && !!seen.add(s.startedAt.getTime()));
  const stretches: RhythmStretch[] = [];
  let open: RhythmStretch | null = null;
  for (const s of ordered) {
    const minutes = s.actualSeconds / 60;
    if (s.endedAt.getTime() - s.startedAt.getTime() - s.actualSeconds * 1000 >= pause) {
      open = null;
      continue;
    }
    if (!open || s.startedAt.getTime() - open.endedAt.getTime() >= pause) {
      open = { endedAt: s.endedAt, minutes: 0, strainedAt: null };
      stretches.push(open);
    }
    const first = s.interruptions?.[0];
    if (open.strainedAt === null && first) {
      const into = (new Date(first.at).getTime() - s.startedAt.getTime()) / MINUTE;
      open.strainedAt = open.minutes + Math.min(minutes, Math.max(0, into));
    } else if (open.strainedAt === null && (!s.completed || s.switchReason === 'energy-dropped')) {
      open.strainedAt = open.minutes + minutes;
    }
    open.minutes += minutes;
    open.endedAt = s.endedAt;
  }
  return stretches;
}

export interface Rhythm {
  minutes: number;
  source: 'default' | 'learned' | 'fixed';
  /** Quantas sequências longas já foram vistas. */
  samples: number;
}

/** Onde a pessoa costuma parar ou se cansar: a mediana, com os sinais de cansaço pesando mais. */
export function learnRhythm(stretches: readonly RhythmStretch[], highStressAt: readonly Date[]): Rhythm {
  const t = RHYTHM_TUNING;
  const long = stretches.filter((s) => s.minutes >= t.longStretchMinutes);
  if (long.length < t.minSamples) {
    return { minutes: t.defaultMinutes, source: 'default', samples: long.length };
  }
  const points = long.flatMap((s) => {
    const stressed = highStressAt.some((at) => {
      const after = at.getTime() - s.endedAt.getTime();
      return after >= 0 && after <= t.stressWindowMinutes * MINUTE;
    });
    const strained = s.strainedAt ?? (stressed ? s.minutes : null);
    return strained === null ? [s.minutes] : Array<number>(t.strainWeight).fill(strained);
  });
  points.sort((a, b) => a - b);
  const middle = points.length / 2;
  const median = (points[Math.ceil(middle) - 1] + points[Math.floor(middle)]) / 2;
  const rounded = Math.round(median / t.roundTo) * t.roundTo;
  return {
    minutes: Math.min(t.maxMinutes, Math.max(t.minMinutes, rounded)),
    source: 'learned',
    samples: long.length,
  };
}
