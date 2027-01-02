import { ref, type Ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import { shiftDateKey, todayDateKeyLocal, todayMondayKey } from '~/features/home/kitchen.types';
import type { TrainingDayImpact } from '~/features/home/health-review.types';
import type {
  ExerciseItem,
  MacrocycleItem,
  MicrocycleWeek,
  RescheduleResponse,
} from '../training.types';

export function useTraining() {
  const { get, post, patch, remove } = useApiFetch();

  const weekStart = ref<string>(todayMondayKey());
  const exercises = ref<ExerciseItem[]>([]);
  const macrocycles = ref<MacrocycleItem[]>([]);
  const microcycle = ref<MicrocycleWeek | null>(null);
  const dayImpact = ref<TrainingDayImpact | null>(null);
  const lastRecoveryAlert = ref<{
    sessionId: string;
    warning: string;
    suggestedAlternativeDate: string | null;
  } | null>(null);

  const loading = ref(false);
  const busy = ref(false);
  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  async function run<T>(flag: Ref<boolean>, fallback: string, fn: () => Promise<T>): Promise<T | null> {
    flag.value = true;
    error.value = null;
    try {
      return await fn();
    } catch (err) {
      error.value = apiErrorMessage(err, fallback);
      return null;
    } finally {
      flag.value = false;
    }
  }

  async function loadAll(targetWeek = weekStart.value) {
    weekStart.value = targetWeek;
    return run(loading, 'Não foi possível carregar o Campo de Treino.', async () => {
      const [ex, macros, micro, impact] = await Promise.all([
        get<ExerciseItem[]>('/training/exercises'),
        get<MacrocycleItem[]>('/training/macrocycles'),
        get<MicrocycleWeek>(`/training/microcycles/week?weekStart=${encodeURIComponent(targetWeek)}`),
        get<TrainingDayImpact>(
          `/training/day-impact?date=${encodeURIComponent(todayDateKeyLocal())}`,
        ).catch(() => null),
      ]);
      exercises.value = ex;
      macrocycles.value = macros;
      microcycle.value = micro;
      dayImpact.value = impact;
      weekStart.value = micro.weekStart;
      return micro;
    });
  }

  async function loadWeek(targetWeek: string) {
    weekStart.value = targetWeek;
    return run(busy, 'Não foi possível carregar esta semana de treino.', async () => {
      const micro = await get<MicrocycleWeek>(
        `/training/microcycles/week?weekStart=${encodeURIComponent(targetWeek)}`,
      );
      microcycle.value = micro;
      weekStart.value = micro.weekStart;
      return micro;
    });
  }

  function stepWeek(deltaWeeks: number) {
    return loadWeek(shiftDateKey(weekStart.value, deltaWeeks * 7));
  }

  async function seedCatalog() {
    notice.value = null;
    const res = await run(busy, 'Não foi possível carregar o catálogo base.', () =>
      post<{ added: number; exercises: ExerciseItem[] }>('/training/exercises/seed'),
    );
    if (res) {
      exercises.value = res.exercises;
      notice.value =
        res.added > 0
          ? `${res.added} exercícios adicionados ao catálogo.`
          : 'O catálogo base já está completo.';
    }
    return res;
  }

  async function createExercise(payload: Record<string, unknown>) {
    notice.value = null;
    const created = await run(busy, 'Não foi possível adicionar o exercício.', () =>
      post<ExerciseItem>('/training/exercises', payload),
    );
    if (created) {
      exercises.value = [...exercises.value, created];
      notice.value = `Exercício "${created.name}" adicionado ao catálogo.`;
    }
    return created;
  }

  async function updateExercise(id: string, payload: Record<string, unknown>) {
    notice.value = null;
    const updated = await run(busy, 'Não foi possível atualizar o exercício.', () =>
      patch<ExerciseItem>(`/training/exercises/${encodeURIComponent(id)}`, payload),
    );
    if (updated) {
      exercises.value = exercises.value.map((e) => (e.id === updated.id ? updated : e));
      notice.value = `Exercício "${updated.name}" atualizado.`;
    }
    return updated;
  }

  async function deleteExercise(id: string) {
    const res = await run(busy, 'Não foi possível remover o exercício.', () =>
      remove<{ deleted: true }>(`/training/exercises/${encodeURIComponent(id)}`),
    );
    if (res) {
      exercises.value = exercises.value.filter((e) => e.id !== id);
    }
    return res;
  }

  async function createMacrocycle(payload: Record<string, unknown>) {
    notice.value = null;
    const created = await run(busy, 'Não foi possível criar o macrociclo.', () =>
      post<MacrocycleItem>('/training/macrocycles', payload),
    );
    if (created) {
      macrocycles.value = [
        created,
        ...macrocycles.value.map((m) => (created.active ? { ...m, active: false } : m)),
      ];
      notice.value = `Ciclo "${created.title}" criado.`;
    }
    return created;
  }

  /** Volta a seguir um ciclo guardado: só um fica ativo por vez, e é dele que a semana tira o peso. */
  async function activateMacrocycle(id: string) {
    notice.value = null;
    const updated = await run(busy, 'Não foi possível ativar este ciclo.', () =>
      patch<MacrocycleItem>(`/training/macrocycles/${encodeURIComponent(id)}`, { active: true }),
    );
    if (updated) {
      macrocycles.value = macrocycles.value.map((m) =>
        m.id === updated.id ? updated : { ...m, active: false },
      );
      await loadWeek(weekStart.value);
    }
    return updated;
  }

  async function deleteMacrocycle(id: string) {
    const res = await run(busy, 'Não foi possível excluir o macrociclo.', () =>
      remove<{ deleted: true }>(`/training/macrocycles/${encodeURIComponent(id)}`),
    );
    if (res) {
      macrocycles.value = macrocycles.value.filter((m) => m.id !== id);
      await loadWeek(weekStart.value);
    }
    return res;
  }

  async function addMesocycle(macroId: string, payload: Record<string, unknown>) {
    notice.value = null;
    const updated = await run(busy, 'Não foi possível adicionar o mesociclo.', () =>
      post<MacrocycleItem>(`/training/macrocycles/${encodeURIComponent(macroId)}/mesocycles`, payload),
    );
    if (updated) {
      macrocycles.value = macrocycles.value.map((m) => (m.id === updated.id ? updated : m));
      await loadWeek(weekStart.value);
      notice.value = 'Bloco adicionado, com as semanas planejadas.';
    }
    return updated;
  }

  async function updateMesocycleWeek(
    macroId: string,
    mesoId: string,
    weekNumber: number,
    payload: Record<string, unknown>,
  ) {
    const updated = await run(busy, 'Não foi possível ajustar esta semana.', () =>
      patch<MacrocycleItem>(
        `/training/macrocycles/${encodeURIComponent(macroId)}/mesocycles/${encodeURIComponent(mesoId)}/weeks/${weekNumber}`,
        payload,
      ),
    );
    if (updated) {
      macrocycles.value = macrocycles.value.map((m) => (m.id === updated.id ? updated : m));
      await loadWeek(weekStart.value);
    }
    return updated;
  }

  async function deleteMesocycle(macroId: string, mesoId: string) {
    const updated = await run(busy, 'Não foi possível remover o mesociclo.', () =>
      remove<MacrocycleItem>(
        `/training/macrocycles/${encodeURIComponent(macroId)}/mesocycles/${encodeURIComponent(mesoId)}`,
      ),
    );
    if (updated) {
      macrocycles.value = macrocycles.value.map((m) => (m.id === updated.id ? updated : m));
      await loadWeek(weekStart.value);
    }
    return updated;
  }

  async function addSession(payload: Record<string, unknown>) {
    notice.value = null;
    const micro = await run(busy, 'Não foi possível agendar a sessão.', () =>
      post<MicrocycleWeek>('/training/microcycles/week/sessions', {
        weekStart: weekStart.value,
        ...payload,
      }),
    );
    if (micro) {
      microcycle.value = micro;
      notice.value = 'Sessão encaixada na semana usando sua Rotina Invisível.';
    }
    return micro;
  }

  async function updateSession(sessionId: string, payload: Record<string, unknown>) {
    const micro = await run(busy, 'Não foi possível atualizar a sessão.', () =>
      patch<MicrocycleWeek>(`/training/microcycles/week/sessions/${encodeURIComponent(sessionId)}`, {
        weekStart: weekStart.value,
        ...payload,
      }),
    );
    if (micro) microcycle.value = micro;
    return micro;
  }

  async function rescheduleSession(sessionId: string, targetDate: string) {
    notice.value = null;
    lastRecoveryAlert.value = null;
    const res = await run(busy, 'Não foi possível remarcar a sessão.', () =>
      post<RescheduleResponse>(
        `/training/microcycles/week/sessions/${encodeURIComponent(sessionId)}/reschedule`,
        { weekStart: weekStart.value, targetDate },
      ),
    );
    if (res) {
      microcycle.value = res.microcycle;
      if (!res.recoveryCheck.ok && res.recoveryCheck.warning) {
        lastRecoveryAlert.value = {
          sessionId,
          warning: res.recoveryCheck.warning,
          suggestedAlternativeDate: res.recoveryCheck.suggestedAlternativeDate,
        };
      } else {
        notice.value = 'Sessão remarcada respeitando o descanso muscular — sem culpa nem perda de XP.';
      }
    }
    return res;
  }

  async function reserveSessionInRoutine(sessionId: string) {
    notice.value = null;
    const micro = await run(busy, 'Não foi possível reservar na rotina.', () =>
      post<MicrocycleWeek>(
        `/training/microcycles/week/sessions/${encodeURIComponent(sessionId)}/reserve-routine`,
        { weekStart: weekStart.value },
      ),
    );
    if (micro) {
      microcycle.value = micro;
      notice.value = 'Treino reservado como compromisso na sua Rotina Invisível.';
    }
    return micro;
  }

  async function deleteSession(sessionId: string) {
    const micro = await run(busy, 'Não foi possível remover a sessão.', () =>
      remove<MicrocycleWeek>(
        `/training/microcycles/week/sessions/${encodeURIComponent(sessionId)}?weekStart=${encodeURIComponent(weekStart.value)}`,
      ),
    );
    if (micro) microcycle.value = micro;
    return micro;
  }

  async function markRestDayDone(date = todayDateKeyLocal(), note?: string) {
    notice.value = null;
    const res = await run(busy, 'Não foi possível registrar o descanso planejado.', () =>
      post<{ date: string; recorded: true; message: string }>('/training/microcycles/week/rest-day', {
        date,
        note,
      }),
    );
    if (res) notice.value = res.message;
    return res;
  }

  return {
    weekStart,
    exercises,
    macrocycles,
    microcycle,
    dayImpact,
    lastRecoveryAlert,
    loading,
    busy,
    notice,
    error,
    loadAll,
    stepWeek,
    seedCatalog,
    createExercise,
    updateExercise,
    deleteExercise,
    createMacrocycle,
    activateMacrocycle,
    deleteMacrocycle,
    addMesocycle,
    updateMesocycleWeek,
    deleteMesocycle,
    addSession,
    updateSession,
    rescheduleSession,
    reserveSessionInRoutine,
    deleteSession,
    markRestDayDone,
  };
}

export type Training = ReturnType<typeof useTraining>;
