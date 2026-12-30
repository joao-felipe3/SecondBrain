import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OUTBOX_KEY, openOutbox } from '~/composables/offline/outbox';
import TrainingGroundView from '~/features/training/components/TrainingGroundView.vue';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  inferCardioZone,
  summarizeFit3Cardio,
  useTrainingSession,
} from '~/features/training/composables/useTrainingSession';
import type {
  ExerciseItem,
  MicrocycleWeek,
  PainLogItem,
  PainSafetyGuidance,
  ProgressionSuggestion,
  TrainingAnalytics,
  WorkoutLogItem,
} from '~/features/training/training.types';

const apiFetch = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => apiFetch,
}));

const stubs = {
  NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
};

const sampleExercise: ExerciseItem = {
  id: 'ex1',
  name: 'Supino reto com barra',
  muscleGroup: 'chest',
  secondaryMuscles: ['triceps'],
  equipment: ['barra', 'banco'],
  notes: '',
  substitutes: ['Supino reto com halteres', 'Flexão'],
  isCardio: false,
  archived: false,
};

const sampleMicro: MicrocycleWeek = {
  id: 'micro1',
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  macrocycleId: null,
  mesocycleId: null,
  mesocycleTitle: null,
  weekIntensity: 'medium',
  isDeload: false,
  notes: '',
  cycleContext: null,
  sessions: [
    {
      id: 'sess1',
      date: '2026-12-28',
      dayOfWeek: 1,
      title: 'Treino A — Superiores',
      kind: 'hypertrophy',
      plannedMinute: 1080,
      durationMinutes: 60,
      intensity: 'medium',
      muscleGroups: ['chest'],
      plannedExercises: [
        {
          exerciseId: 'ex1',
          name: 'Supino reto com barra',
          muscleGroup: 'chest',
          targetSets: 3,
          targetReps: '8-12',
          targetRpe: 8,
          restSeconds: 90,
          notes: '',
        },
      ],
      status: 'planned',
      routineHint: null,
      routineCommitmentId: null,
      recoveryWarning: null,
      notes: '',
    },
  ],
};

const sampleSuggestion: ProgressionSuggestion = {
  exerciseKey: 'id:ex1',
  exerciseName: 'Supino reto com barra',
  action: 'increase_load',
  suggestedWeightKg: 62.5,
  suggestedReps: '8-12',
  deltaKg: 2.5,
  ruleLabel: 'Dupla progressão: bateu 12 reps em todas as séries → +2.5 kg',
  explanation: 'Na última sessão você completou 12 reps com RPE 8. Sugerimos 62.5 kg.',
  lastMark: {
    exerciseKey: 'id:ex1',
    exerciseName: 'Supino reto com barra',
    date: '2026-12-21',
    workingSets: 3,
    topWeightKg: 60,
    minReps: 12,
    maxReps: 12,
    avgRpe: 8,
    avgRir: 2,
    summary: '3×12 @ 60 kg · RPE 8',
  },
};

const sampleAnalytics: TrainingAnalytics = {
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  sessionsThisWeek: 2,
  totalWorkingSetsThisWeek: 12,
  totalVolumeKgThisWeek: 6400,
  weeklyMuscleVolume: [
    {
      muscleGroup: 'chest',
      sets: 6,
      reps: 60,
      volumeKg: 3600,
      previousWeekSets: 4,
      deltaSets: 2,
    },
  ],
  exerciseRecords: [
    {
      exerciseKey: 'id:ex1',
      exerciseName: 'Supino reto com barra',
      muscleGroup: 'chest',
      sessionsCount: 2,
      maxWeightKg: 62.5,
      maxWeightDate: '2026-12-28',
      bestSetVolumeKg: 720,
      bestReps: 12,
      estimated1RmKg: 84,
      lastDate: '2026-12-28',
      history: [
        {
          date: '2026-12-21',
          workoutId: 'w1',
          topWeightKg: 60,
          bestReps: 12,
          estimated1RmKg: 84,
          workingSets: 3,
          volumeKg: 2160,
          avgRpe: 8,
        },
      ],
    },
  ],
  cardioSummary: {
    weekSessions: 1,
    weekMinutes: 30,
    weekDistanceKm: 4.5,
    fit3SyncedCount: 1,
    zones: { z2: 30 },
    recent: [
      {
        workoutId: 'wc1',
        date: '2026-12-29',
        title: 'Corrida leve',
        cardio: {
          modality: 'Corrida leve',
          durationMinutes: 30,
          distanceKm: 4.5,
          zone: 'z2',
          avgHeartRateBpm: 138,
          maxHeartRateBpm: 150,
          steps: 4200,
          source: 'fit3_health_connect',
          notes: '',
        },
      },
    ],
  },
};

const samplePainLog: PainLogItem = {
  id: 'p1',
  date: '2026-12-30',
  bodyArea: 'shoulder',
  exerciseId: 'ex1',
  exerciseName: 'Supino reto com barra',
  workoutLogId: null,
  severity: 'moderate',
  sensation: 'joint_discomfort',
  actionTaken: 'stopped_exercise',
  notes: '',
};

const samplePainGuidance: PainSafetyGuidance = {
  level: 'stop_or_swap',
  headline: 'Considere trocar ou pausar o exercício',
  recommendation: 'Troque por um substituto confortável ou pare hoje.',
  disclaimer: 'Este registro é apenas um diário de cuidado e não faz diagnóstico.',
  suggestedSubstitutes: ['Supino reto com halteres'],
  recentOccurrencesIn14d: 1,
  recommendProfessional: false,
};

describe('Campo de Treino — Sessão offline, Progressão, Evolução, Fit3 e Dor (Fase 19 Fatia 4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    openOutbox();
    delete (globalThis as { Capacitor?: unknown }).Capacitor;

    apiFetch.get.mockImplementation((url: string) => {
      if (url === '/training/exercises') return Promise.resolve([sampleExercise]);
      if (url === '/training/macrocycles') return Promise.resolve([]);
      if (url.startsWith('/training/microcycles/week')) return Promise.resolve(sampleMicro);
      if (url.startsWith('/training/workouts')) return Promise.resolve([]);
      if (url.startsWith('/training/analytics')) return Promise.resolve(sampleAnalytics);
      if (url.startsWith('/training/pain-logs')) return Promise.resolve([samplePainLog]);
      return Promise.resolve(null);
    });

    apiFetch.post.mockImplementation((url: string) => {
      if (url === '/training/progression/preview') {
        return Promise.resolve({
          weekStart: '2026-12-28',
          isDeloadWeek: false,
          suggestions: [sampleSuggestion],
        });
      }
      if (url === '/training/workouts') {
        const saved: WorkoutLogItem = {
          id: 'w-new',
          clientId: 'c1',
          date: '2026-12-30',
          weekStart: '2026-12-28',
          title: 'Treino A — Superiores',
          kind: 'hypertrophy',
          microcycleWeekStart: '2026-12-28',
          microcycleSessionId: 'sess1',
          durationMinutes: 45,
          startedAt: null,
          finishedAt: null,
          sessionRpe: null,
          exercises: [],
          cardio: null,
          notes: '',
        };
        return Promise.resolve(saved);
      }
      if (url === '/training/pain-logs') {
        return Promise.resolve({ log: samplePainLog, guidance: samplePainGuidance });
      }
      return Promise.resolve(null);
    });

    apiFetch.remove.mockResolvedValue({ deleted: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { Capacitor?: unknown }).Capacitor;
  });

  it('calcula zona cardíaca e resume leituras da Fit3 (Health Connect)', () => {
    expect(inferCardioZone(110, 30)).toBe('z1');
    expect(inferCardioZone(125, 30)).toBe('z2');
    expect(inferCardioZone(145, 30)).toBe('z3');
    expect(inferCardioZone(165, 30)).toBe('z4');
    expect(inferCardioZone(180, 30)).toBe('z5');
    expect(inferCardioZone(140, null)).toBeNull();

    const summary = summarizeFit3Cardio(
      [
        [1000, 124],
        [2000, 130],
        [3000, 136],
      ],
      3400,
      30,
    );
    expect(summary).toEqual({
      avgHeartRateBpm: 130,
      maxHeartRateBpm: 136,
      steps: 3400,
      zone: 'z2',
      samplesCount: 3,
    });
    expect(summarizeFit3Cardio([], 1200, 30).avgHeartRateBpm).toBeNull();
  });

  it('inicia sessão planejada, exibe última marca e progressão visível, roda descanso, registra dor e conclui', async () => {
    vi.useFakeTimers();
    const wrapper = mount(TrainingGroundView, { global: { stubs } });
    await flushPromises();

    // Inicia sessão direto do microciclo
    await wrapper.get('[data-start-session="sess1"]').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Última marca: 3×12 @ 60 kg · RPE 8');
    expect(wrapper.find('[data-progression-banner="true"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('+2.5 kg');

    // Rascunho salvo automaticamente no localStorage
    expect(window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_KEY)).toContain('Supino reto com barra');

    // Aceita progressão visível
    await wrapper.get('[data-accept-progression="0"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Sugestão de progressão aplicada');

    // Marca série concluída → dispara cronômetro de descanso
    await wrapper.get('[data-toggle-set="0-0"]').trigger('click');
    expect(wrapper.text()).toContain('Descanso: 01:30');
    vi.advanceTimersByTime(5000);
    await flushPromises();
    expect(wrapper.text()).toContain('Descanso: 01:25');

    // +15s e Pular descanso
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '+15s')
      ?.trigger('click');
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Pular')
      ?.trigger('click');

    // Registra dor inline e aplica substituto sugerido
    await wrapper.get('[data-open-pain="0"]').trigger('click');
    await wrapper.get('form.recipe-form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Considere trocar ou pausar o exercício');
    expect(wrapper.text()).toContain('não faz diagnóstico');
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Trocar por Supino reto com halteres'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Supino reto com halteres');

    // Conclui sessão online
    await wrapper.get('[data-action="finish-workout"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/training/workouts',
      expect.objectContaining({ title: 'Treino A — Superiores' }),
    );
    expect(window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_KEY)).toBeNull();

    wrapper.unmount();
  });

  it('mostra evolução, PRs, importa cardio da Fit3 e registra dor na aba Evolução & Cardio', async () => {
    window.localStorage.setItem('sb-health-age', '30');
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      Plugins: {
        Health: {
          between: vi.fn().mockResolvedValue({
            steps: 3800,
            heart: [
              [1000, 128],
              [2000, 134],
            ],
          }),
        },
      },
    };

    const wrapper = mount(TrainingGroundView, { global: { stubs } });
    await flushPromises();

    // Aba 3: Evolução & Cardio
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[2]?.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Volume semanal por grupo muscular');
    expect(wrapper.text()).toContain('62.5 kg');
    expect(wrapper.text()).toContain('84 kg');
    expect(wrapper.text()).toContain('⌚ Fit3');

    // Puxa dados da Fit3 e salva cardio
    await wrapper.get('[data-action="import-fit3"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Dados preenchidos pela Fit3');

    const forms = wrapper.findAll('form.recipe-form');
    await forms[0]?.trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/training/workouts',
      expect.objectContaining({
        kind: 'cardio',
        cardio: expect.objectContaining({ source: 'fit3_health_connect', avgHeartRateBpm: 131 }),
      }),
    );

    // Registra e remove dor na aba de progresso
    await forms[1]?.trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith('/training/pain-logs', expect.any(Object));

    await wrapper.get('button[aria-label="Remover registro de dor"]').trigger('click');
    await flushPromises();
    expect(apiFetch.remove).toHaveBeenCalledWith('/training/pain-logs/p1');

    wrapper.unmount();
  });

  it('guarda sessão na fila offline (outbox) quando a academia está sem internet', async () => {
    const session = useTrainingSession();
    session.startFreestyleSession('Treino sem sinal', [sampleExercise]);
    await flushPromises();

    // Recusa progressão, adiciona exercício e finaliza sem internet
    session.dismissProgression(0);
    session.addExerciseToDraft(sampleExercise);
    await flushPromises();

    apiFetch.post.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const saved = await session.finishWorkout();

    expect(saved?.id).toMatch(/^offline:/);
    expect(session.notice.value).toContain('fila offline');
    const queued = JSON.parse(window.localStorage.getItem(OUTBOX_KEY) ?? '[]') as Array<{
      kind: string;
    }>;
    expect(queued.some((item) => item.kind === 'training-session')).toBe(true);

    // Cobre descarte e remoção de workout
    session.startFreestyleSession('Rascunho');
    session.discardDraft();
    expect(session.activeDraft.value).toBeNull();
    await session.deleteWorkout('w1');
    expect(apiFetch.remove).toHaveBeenCalledWith('/training/workouts/w1');
  });
});
