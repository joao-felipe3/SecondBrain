import { ref, type Ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { todayDateKeyLocal, todayMondayKey } from '../kitchen.types';
import type {
  BodyMeasurementEntry,
  BodyMeasurementsOverview,
  CycleMealSync,
  TrainingDayImpact,
  WeeklyHealthBlocker,
  WeeklyHealthReview,
} from '../health-review.types';

export interface SaveWeeklyReviewPayload {
  blockers: WeeklyHealthBlocker[];
  whatWorked: string;
  oneAdjustment: string;
}

export interface CreateMeasurementPayload {
  date?: string;
  weightKg?: number | null;
  waistCm?: number | null;
  chestCm?: number | null;
  hipCm?: number | null;
  armCm?: number | null;
  thighCm?: number | null;
  notes?: string;
}

export function useHealthReview() {
  const { fetch: apiRequest, get, post, remove } = useApiFetch();

  const cycleSync = ref<CycleMealSync | null>(null);
  const dayImpact = ref<TrainingDayImpact | null>(null);
  const weeklyReviews = ref<WeeklyHealthReview[]>([]);
  const measurements = ref<BodyMeasurementsOverview | null>(null);

  const busy = ref(false);
  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  async function run<T>(flag: Ref<boolean>, fallback: string, fn: () => Promise<T>): Promise<T | null> {
    flag.value = true;
    error.value = null;
    try {
      return await fn();
    } catch (err) {
      error.value = err instanceof Error ? err.message : fallback;
      return null;
    } finally {
      flag.value = false;
    }
  }

  async function loadReviewHub(weekStart = todayMondayKey(), date = todayDateKeyLocal()) {
    return run(
      busy,
      'Não foi possível carregar a revisão semanal e integração com treino.',
      async () => {
        const [sync, impact, reviews, meas] = await Promise.all([
          get<CycleMealSync>(`/nutrition/cycle-sync?weekStart=${encodeURIComponent(weekStart)}`),
          get<TrainingDayImpact>(`/training/day-impact?date=${encodeURIComponent(date)}`).catch(
            () => null,
          ),
          get<WeeklyHealthReview[]>('/nutrition/weekly-reviews'),
          get<BodyMeasurementsOverview>('/nutrition/measurements'),
        ]);
        cycleSync.value = sync;
        dayImpact.value = impact;
        weeklyReviews.value = reviews;
        measurements.value = meas;
        return sync;
      },
    );
  }

  async function saveWeeklyReview(weekStart: string, payload: SaveWeeklyReviewPayload) {
    notice.value = null;
    const saved = await run(busy, 'Não foi possível salvar a revisão da semana.', () =>
      apiRequest<WeeklyHealthReview>(`/nutrition/weekly-reviews/${encodeURIComponent(weekStart)}`, {
        method: 'PUT',
        body: payload,
      }),
    );
    if (saved) {
      const rest = weeklyReviews.value.filter((r) => r.weekStart !== saved.weekStart);
      weeklyReviews.value = [saved, ...rest].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      notice.value = 'Revisão de 5 minutos salva! Um ajuste claro para a próxima semana.';
    }
    return saved;
  }

  async function addMeasurement(payload: CreateMeasurementPayload) {
    notice.value = null;
    const created = await run(busy, 'Não foi possível registrar a medida.', () =>
      post<BodyMeasurementEntry>('/nutrition/measurements', payload),
    );
    if (created) {
      const refreshed = await get<BodyMeasurementsOverview>('/nutrition/measurements').catch(() => null);
      if (refreshed) measurements.value = refreshed;
      notice.value = 'Medida registrada na tendência — sem julgamento nem pressão.';
    }
    return created;
  }

  async function deleteMeasurement(id: string) {
    notice.value = null;
    const res = await run(busy, 'Não foi possível remover a medida.', () =>
      remove<{ deleted: true }>(`/nutrition/measurements/${encodeURIComponent(id)}`),
    );
    if (res) {
      const refreshed = await get<BodyMeasurementsOverview>('/nutrition/measurements').catch(() => null);
      if (refreshed) measurements.value = refreshed;
    }
    return res;
  }

  async function markRestDayDone(date = todayDateKeyLocal(), note?: string) {
    notice.value = null;
    const res = await run(busy, 'Não foi possível registrar o descanso planejado.', () =>
      post<{ date: string; recorded: true; message: string }>('/training/microcycles/week/rest-day', {
        date,
        note,
      }),
    );
    if (res) {
      notice.value = res.message;
    }
    return res;
  }

  return {
    cycleSync,
    dayImpact,
    weeklyReviews,
    measurements,
    busy,
    notice,
    error,
    loadReviewHub,
    saveWeeklyReview,
    addMeasurement,
    deleteMeasurement,
    markRestDayDone,
  };
}
