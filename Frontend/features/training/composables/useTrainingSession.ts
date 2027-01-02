import { computed, ref, type Ref } from 'vue';
import { offline } from '~/composables/offline/connection';
import { newLocalId, onDelivered, outboxItems, sendOrKeep } from '~/composables/offline/outbox';
import { useApiFetch } from '~/composables/useApiFetch';
import { apiErrorMessage } from '~/composables/api/http';
import { phoneHealth } from '~/composables/utils/phoneHealth';
import { todayDateKeyLocal, todayMondayKey } from '~/features/home/kitchen.types';
import type {
  ActiveWorkoutDraft,
  CardioEntry,
  ExerciseItem,
  MicrocycleSession,
  PainActionTaken,
  PainBodyArea,
  PainLogItem,
  PainSafetyGuidance,
  PainSensation,
  PainSeverity,
  ProgressionSuggestion,
  TrainingAnalytics,
  WorkoutLogItem,
} from '../training.types';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  applyProgressionSuggestion,
  buildCatalogExerciseLog,
  buildFreestyleDraft,
  buildPlannedDraft,
  inferCardioZone,
  loadSavedDraft,
  persistDraft,
  readFit3WindowSamples,
  summarizeFit3Cardio,
  useTrainingRestTimer,
  type Fit3CardioSummary,
} from '../trainingSession.utils';

export { ACTIVE_WORKOUT_DRAFT_KEY, inferCardioZone, summarizeFit3Cardio, type Fit3CardioSummary };

export function useTrainingSession(onSynced?: () => Promise<unknown> | void) {
  const { get, post, remove } = useApiFetch();
  const { restTotalSec, restRemainingSec, startRest, addRestSeconds, skipRest } = useTrainingRestTimer();

  const activeDraft = ref<ActiveWorkoutDraft | null>(loadSavedDraft());
  const suggestions = ref<Record<string, ProgressionSuggestion>>({});
  const workouts = ref<WorkoutLogItem[]>([]);
  const analytics = ref<TrainingAnalytics | null>(null);
  const painLogs = ref<PainLogItem[]>([]);
  const lastPainGuidance = ref<PainSafetyGuidance | null>(null);

  const busy = ref(false);
  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  const queuedSessionsCount = computed(
    () => outboxItems.value.filter((item) => item.kind === 'training-session').length,
  );
  const fit3Available = computed(() => Boolean(phoneHealth()));

  function saveDraft(next: ActiveWorkoutDraft | null) {
    activeDraft.value = next;
    persistDraft(next);
  }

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

  async function loadProgressData(weekStart = todayMondayKey()) {
    return run(busy, 'Não foi possível carregar evolução e registros de treino.', async () => {
      const [list, stats, pains] = await Promise.all([
        get<WorkoutLogItem[]>('/training/workouts?limit=30'),
        get<TrainingAnalytics>(`/training/analytics?weekStart=${encodeURIComponent(weekStart)}`),
        get<PainLogItem[]>('/training/pain-logs?limit=30'),
      ]);
      workouts.value = list;
      analytics.value = stats;
      painLogs.value = pains;
      return stats;
    });
  }

  async function fetchProgressionForDraft(draft: ActiveWorkoutDraft) {
    if (draft.exercises.length === 0 || offline.value) return;
    try {
      const res = await post<{ suggestions: ProgressionSuggestion[] }>('/training/progression/preview', {
        weekStart: draft.microcycleWeekStart ?? todayMondayKey(),
        exercises: draft.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          targetSets: ex.targetSets,
          targetReps: ex.targetReps,
        })),
      });
      const map: Record<string, ProgressionSuggestion> = {};
      for (const s of res.suggestions) map[s.exerciseName.toLowerCase()] = s;
      suggestions.value = map;
      saveDraft({
        ...draft,
        exercises: draft.exercises.map((ex) => {
          const mark = map[ex.name.toLowerCase()]?.lastMark;
          if (!mark) return ex;
          return {
            ...ex,
            sets: ex.sets.map((st) =>
              st.weightKg === 0 && !st.completed ? { ...st, weightKg: mark.topWeightKg } : st,
            ),
          };
        }),
      });
    } catch {
      // Sem internet na academia: segue normalmente com o rascunho local
    }
  }

  /** Um treino retomado: as últimas marcas e as sugestões não ficam guardadas com ele. */
  async function refreshProgression() {
    if (activeDraft.value) await fetchProgressionForDraft(activeDraft.value);
  }

  async function startFromPlannedSession(session: MicrocycleSession, weekStart: string) {
    notice.value = null;
    const draft = buildPlannedDraft(session, weekStart);
    saveDraft(draft);
    await fetchProgressionForDraft(draft);
  }

  function startFreestyleSession(title = 'Treino livre', seedExercises: ExerciseItem[] = []) {
    notice.value = null;
    const draft = buildFreestyleDraft(title, seedExercises);
    saveDraft(draft);
    void fetchProgressionForDraft(draft);
  }

  function addExerciseToDraft(ex: ExerciseItem) {
    if (!activeDraft.value) startFreestyleSession();
    const draft = activeDraft.value!;
    const next = { ...draft, exercises: [...draft.exercises, buildCatalogExerciseLog(ex)] };
    saveDraft(next);
    void fetchProgressionForDraft(next);
  }

  function updateDraft(patchDraft: Partial<ActiveWorkoutDraft>) {
    if (!activeDraft.value) return;
    saveDraft({ ...activeDraft.value, ...patchDraft });
  }

  function acceptProgression(exerciseIndex: number) {
    const draft = activeDraft.value;
    const ex = draft?.exercises[exerciseIndex];
    const sug = ex ? suggestions.value[ex.name.toLowerCase()] : undefined;
    if (!draft || !ex || !sug) return;
    const updatedEx = applyProgressionSuggestion(ex, sug);
    saveDraft({
      ...draft,
      exercises: draft.exercises.map((item, i) => (i === exerciseIndex ? updatedEx : item)),
    });
    notice.value = `Sugestão aplicada em "${ex.name}".`;
  }

  function dismissProgression(exerciseIndex: number) {
    const draft = activeDraft.value;
    if (!draft) return;
    saveDraft({
      ...draft,
      exercises: draft.exercises.map((item, i) =>
        i === exerciseIndex ? { ...item, progressionDecision: 'dismissed' as const } : item,
      ),
    });
  }

  function substituteExercise(exerciseIndex: number, newName: string) {
    const draft = activeDraft.value;
    if (!draft || !newName.trim()) return;
    saveDraft({
      ...draft,
      exercises: draft.exercises.map((item, i) =>
        i === exerciseIndex
          ? {
              ...item,
              exerciseId: null,
              substitutedFrom: item.substitutedFrom ?? item.name,
              name: newName.trim(),
              progressionDecision: 'pending' as const,
            }
          : item,
      ),
    });
    notice.value = `Exercício trocado para "${newName.trim()}".`;
  }

  function discardDraft() {
    saveDraft(null);
    skipRest();
  }

  async function finishWorkout() {
    const draft = activeDraft.value;
    if (!draft) return null;
    if (draft.exercises.length === 0 && !draft.cardio) {
      error.value = 'Adicione pelo menos um exercício ou cardio antes de encerrar.';
      return null;
    }

    const elapsedMin = Math.max(
      1,
      Math.round((Date.now() - Date.parse(draft.startedAt)) / 60_000) || 45,
    );
    const payload = {
      clientId: draft.clientId,
      date: draft.date,
      title: draft.title.trim() || 'Sessão de treino',
      kind: draft.kind,
      microcycleWeekStart: draft.microcycleWeekStart,
      microcycleSessionId: draft.microcycleSessionId,
      durationMinutes: Math.min(480, elapsedMin),
      startedAt: draft.startedAt,
      finishedAt: new Date().toISOString(),
      sessionRpe: draft.sessionRpe,
      exercises: draft.exercises,
      cardio: draft.cardio,
      notes: draft.notes,
    };

    return run(busy, 'Não foi possível salvar a sessão de treino.', async () => {
      const result = await sendOrKeep(() => post<WorkoutLogItem>('/training/workouts', payload), {
        kind: 'training-session',
        method: 'POST',
        path: '/training/workouts',
        body: payload,
      });
      saveDraft(null);
      skipRest();
      if (result.kept) {
        const localCopy: WorkoutLogItem = {
          id: `offline:${draft.clientId}`,
          ...payload,
          weekStart: todayMondayKey(),
        };
        workouts.value = [localCopy, ...workouts.value];
        notice.value =
          'Sem internet agora — sessão salva na fila offline e será sincronizada assim que a conexão voltar.';
        return localCopy;
      }
      workouts.value = [result.data, ...workouts.value.filter((w) => w.id !== result.data.id)];
      notice.value = 'Sessão concluída e registrada! Descanso e consistência fazem parte do plano.';
      await Promise.all([loadProgressData(), onSynced?.()]);
      return result.data;
    });
  }

  async function logQuickCardio(input: { title: string; date: string; cardio: CardioEntry }) {
    const payload = {
      clientId: newLocalId(),
      date: input.date || todayDateKeyLocal(),
      title: input.title.trim() || input.cardio.modality,
      kind: 'cardio' as const,
      durationMinutes: input.cardio.durationMinutes,
      exercises: [],
      cardio: input.cardio,
      notes: input.cardio.notes,
    };
    return run(busy, 'Não foi possível registrar o cardio.', async () => {
      const result = await sendOrKeep(() => post<WorkoutLogItem>('/training/workouts', payload), {
        kind: 'training-session',
        method: 'POST',
        path: '/training/workouts',
        body: payload,
      });
      if (result.kept) {
        notice.value = 'Cardio guardado na fila offline — será enviado quando a conexão voltar.';
        return payload;
      }
      workouts.value = [result.data, ...workouts.value];
      notice.value =
        input.cardio.source === 'fit3_health_connect'
          ? 'Cardio registrado com dados da Fit3 (Health Connect).'
          : 'Cardio registrado no histórico.';
      await loadProgressData();
      return result.data;
    });
  }

  async function readFit3CardioWindow(durationMinutes: number): Promise<Fit3CardioSummary | null> {
    if (!phoneHealth()) {
      notice.value =
        'Leitura direta da Fit3 disponível no app Android (Health Connect). Você pode preencher manualmente.';
      return null;
    }
    try {
      return await readFit3WindowSamples(durationMinutes);
    } catch {
      error.value = 'Não foi possível ler a Fit3 pelo Health Connect agora.';
      return null;
    }
  }

  async function reportPain(payload: {
    date?: string;
    bodyArea: PainBodyArea;
    exerciseId?: string | null;
    exerciseName?: string | null;
    severity: PainSeverity;
    sensation: PainSensation;
    actionTaken: PainActionTaken;
    notes?: string;
  }) {
    lastPainGuidance.value = null;
    const res = await run(busy, 'Não foi possível registrar o desconforto.', () =>
      post<{ log: PainLogItem; guidance: PainSafetyGuidance }>('/training/pain-logs', payload),
    );
    if (res) {
      painLogs.value = [res.log, ...painLogs.value];
      lastPainGuidance.value = res.guidance;
    }
    return res;
  }

  async function deletePainLog(id: string) {
    const res = await run(busy, 'Não foi possível remover o registro.', () =>
      remove<{ deleted: true }>(`/training/pain-logs/${encodeURIComponent(id)}`),
    );
    if (res) painLogs.value = painLogs.value.filter((p) => p.id !== id);
    return res;
  }

  async function deleteWorkout(id: string) {
    const res = await run(busy, 'Não foi possível remover a sessão.', () =>
      remove<{ deleted: true }>(`/training/workouts/${encodeURIComponent(id)}`),
    );
    if (res) {
      workouts.value = workouts.value.filter((w) => w.id !== id);
      await loadProgressData();
    }
    return res;
  }

  onDelivered('training-session', () => {
    void loadProgressData();
    void onSynced?.();
  });

  return {
    activeDraft,
    suggestions,
    workouts,
    analytics,
    painLogs,
    lastPainGuidance,
    restTotalSec,
    restRemainingSec,
    queuedSessionsCount,
    fit3Available,
    offline,
    busy,
    notice,
    error,
    loadProgressData,
    refreshProgression,
    startFromPlannedSession,
    startFreestyleSession,
    addExerciseToDraft,
    updateDraft,
    acceptProgression,
    dismissProgression,
    substituteExercise,
    discardDraft,
    finishWorkout,
    startRest,
    addRestSeconds,
    skipRest,
    logQuickCardio,
    readFit3CardioWindow,
    reportPain,
    deletePainLog,
    deleteWorkout,
  };
}

export type TrainingGym = ReturnType<typeof useTrainingSession>;
