import { localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import type { DayPart, EmaDimension } from '../schemas/ema-checkin.schema';

export const EMA_MIN_SAMPLES = 5;

export interface EmaCheckinLike {
  answers: Partial<Record<EmaDimension, number>>;
  dayKey: string;
  dayPart: DayPart;
  occurredAt: Date | string;
}

export interface EmaSessionLike {
  kind: string;
  completed: boolean;
  actualSeconds: number;
  endedAt: Date | string;
}

export interface EmaSignalLike {
  classification: 'productive' | 'neutral' | 'distracted';
  dayKey: string;
  occurredAt: Date | string;
}

export interface DayPartSummary {
  dayPart: DayPart;
  checkinsCount: number;
  avgEnergy: number | null;
  avgMood: number | null;
  avgAnxiety: number | null;
  avgClarity: number | null;
  focusCompletionRate: number | null;
  deepMinutes: number;
  distractionRate: number | null;
}

export interface EmaCorrelationSummary {
  sampleCount: number;
  minSamplesRequired: number;
  sufficientSample: boolean;
  averagesByDimension: Record<EmaDimension, number | null>;
  byDayPart: DayPartSummary[];
  insights: string[];
}

export function dayPartOf(date: Date, tzOffsetMinutes?: number): DayPart {
  const shifted =
    typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
      ? new Date(date.getTime() - tzOffsetMinutes * 60_000)
      : date;
  const hour =
    typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
      ? shifted.getUTCHours()
      : shifted.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

function avg(nums: number[]): number | null {
  if (!nums.length) return null;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));
}

function dayKeyFromDate(d: Date | string, tzOffsetMinutes?: number): string {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  const tz = normalizeTzOffset(
    typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
      ? tzOffsetMinutes
      : dt.getTimezoneOffset(),
  );
  return localDayKey(dt, tz);
}

const DAY_PARTS: DayPart[] = ['morning', 'afternoon', 'evening', 'night'];
const DIMENSIONS: EmaDimension[] = ['energy', 'mood', 'anxiety', 'clarity'];

const DAY_PART_LABEL: Record<DayPart, string> = {
  morning: 'manhã',
  afternoon: 'tarde',
  evening: 'noite',
  night: 'madrugada',
};

export function computeEmaCorrelations(input: {
  checkins: EmaCheckinLike[];
  sessions: EmaSessionLike[];
  signals: EmaSignalLike[];
  tzOffsetMinutes?: number;
}): EmaCorrelationSummary {
  const { checkins, sessions, signals, tzOffsetMinutes } = input;
  const sampleCount = checkins.length;
  const sufficientSample = sampleCount >= EMA_MIN_SAMPLES;

  const averagesByDimension = DIMENSIONS.reduce(
    (acc, dim) => {
      const vals = checkins
        .map((c) => c.answers?.[dim])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      acc[dim] = avg(vals);
      return acc;
    },
    {} as Record<EmaDimension, number | null>,
  );

  const byDayPart: DayPartSummary[] = DAY_PARTS.map((part) => {
    const partCheckins = checkins.filter((c) => c.dayPart === part);
    const partSessions = sessions.filter((s) => {
      const dt = new Date(s.endedAt);
      return !Number.isNaN(dt.getTime()) && dayPartOf(dt, tzOffsetMinutes) === part;
    });
    const partSignals = signals.filter((s) => {
      const dt = new Date(s.occurredAt);
      return !Number.isNaN(dt.getTime()) && dayPartOf(dt, tzOffsetMinutes) === part;
    });

    const completedCount = partSessions.filter((s) => s.completed).length;
    const focusCompletionRate = partSessions.length
      ? Number((completedCount / partSessions.length).toFixed(2))
      : null;
    const deepMinutes = Math.round(
      partSessions.reduce((sum, s) => sum + (Number(s.actualSeconds) || 0), 0) / 60,
    );
    const distractedCount = partSignals.filter((s) => s.classification === 'distracted').length;
    const distractionRate = partSignals.length
      ? Number((distractedCount / partSignals.length).toFixed(2))
      : null;

    const dimAvg = (d: EmaDimension) =>
      avg(
        partCheckins
          .map((c) => c.answers?.[d])
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v)),
      );

    return {
      dayPart: part,
      checkinsCount: partCheckins.length,
      avgEnergy: dimAvg('energy'),
      avgMood: dimAvg('mood'),
      avgAnxiety: dimAvg('anxiety'),
      avgClarity: dimAvg('clarity'),
      focusCompletionRate,
      deepMinutes,
      distractionRate,
    };
  });

  const insights: string[] = [];
  if (sufficientSample) {
    // 1. Correlação Energia × Conclusão de Foco por dia
    const highEnergyDays = new Set(
      checkins.filter((c) => (c.answers?.energy ?? 0) >= 4).map((c) => c.dayKey),
    );
    const lowEnergyDays = new Set(
      checkins
        .filter((c) => typeof c.answers?.energy === 'number' && c.answers.energy <= 2)
        .map((c) => c.dayKey),
    );
    const highSessions = sessions.filter((s) =>
      highEnergyDays.has(dayKeyFromDate(s.endedAt, tzOffsetMinutes)),
    );
    const lowSessions = sessions.filter((s) =>
      lowEnergyDays.has(dayKeyFromDate(s.endedAt, tzOffsetMinutes)),
    );
    if (highSessions.length > 0 && lowSessions.length > 0) {
      const highRate = Math.round(
        (highSessions.filter((s) => s.completed).length / highSessions.length) * 100,
      );
      const lowRate = Math.round(
        (lowSessions.filter((s) => s.completed).length / lowSessions.length) * 100,
      );
      insights.push(
        `Com energia alta (4–5), sua conclusão de foco foi ${highRate}% contra ${lowRate}% em dias de energia baixa.`,
      );
    }

    // 2. Melhor turno em minutos profundos
    const bestPart = [...byDayPart]
      .filter((p) => p.deepMinutes > 0)
      .sort((a, b) => b.deepMinutes - a.deepMinutes)[0];
    if (bestPart) {
      insights.push(
        `Seu turno com maior foco profundo foi ${DAY_PART_LABEL[bestPart.dayPart]} (${bestPart.deepMinutes} min).`,
      );
    }

    // 3. Ansiedade alta × Taxa de distração
    const highAnxDays = new Set(
      checkins.filter((c) => (c.answers?.anxiety ?? 0) >= 4).map((c) => c.dayKey),
    );
    const anxSignals = signals.filter((s) => highAnxDays.has(s.dayKey));
    if (anxSignals.length > 0) {
      const distPct = Math.round(
        (anxSignals.filter((s) => s.classification === 'distracted').length / anxSignals.length) * 100,
      );
      insights.push(`Em dias de ansiedade alta (4–5), a taxa de distração ficou em ${distPct}%.`);
    }
  }

  return {
    sampleCount,
    minSamplesRequired: EMA_MIN_SAMPLES,
    sufficientSample,
    averagesByDimension,
    byDayPart,
    insights,
  };
}
