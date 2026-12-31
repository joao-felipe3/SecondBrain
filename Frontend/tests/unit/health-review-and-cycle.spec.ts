import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HeroHouseView from '~/features/home/components/HeroHouseView.vue';
import TrainingGroundView from '~/features/training/components/TrainingGroundView.vue';
import type {
  BodyMeasurementsOverview,
  CycleMealSync,
  TrainingDayImpact,
  WeeklyHealthReview,
} from '~/features/home/health-review.types';
import type { HealthProfile, WeeklyMealPlan } from '~/features/home/kitchen.types';

const mockFetch = vi.fn();
const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();
const mockRemove = vi.fn();

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    fetch: mockFetch,
    get: mockGet,
    post: mockPost,
    patch: mockPatch,
    remove: mockRemove,
  }),
}));

const NuxtLinkStub = {
  template: '<a :href="to"><slot /></a>',
  props: ['to'],
};

function makeProfile(overrides: Partial<HealthProfile> = {}): HealthProfile {
  return {
    id: 'prof-1',
    goal: 'performance',
    goalNote: 'Treinar 4x com energia',
    allergies: [],
    restrictions: [],
    dislikes: [],
    equipment: ['academia'],
    trainingDays: [1, 2, 4, 5],
    defaultMealSlots: [],
    privacy: { allowHealthAi: false },
    numberlessMode: false,
    measurementRemindersEnabled: false,
    nutritionTargets: null,
    ...overrides,
  };
}

function makePlan(): WeeklyMealPlan {
  return {
    id: 'plan-1',
    weekStart: '2026-05-11',
    weekEnd: '2026-05-17',
    persisted: true,
    isTemplate: false,
    templateName: null,
    notes: '',
    routineSyncedAt: null,
    slots: [],
  };
}

function makeCycleSync(): CycleMealSync {
  return {
    weekStart: '2026-05-11',
    nextWeekStart: '2026-05-18',
    prepRecommendation: {
      level: 'boost',
      extraPortions: 3,
      currentWeekIntensity: 'medium',
      nextWeekIntensity: 'heavy',
      nextWeekIsDeload: false,
      message: 'A próxima semana de treino é pesada: vale adiantar 2 a 3 porções extras.',
    },
    periWorkoutHints: [
      {
        sessionId: 'sess-1',
        date: '2026-05-11',
        sessionTitle: 'Treino A — Pernas',
        sessionMinute: 18 * 60,
        sessionDurationMinutes: 60,
        sessionIntensity: 'heavy',
        hasPreWorkoutMeal: true,
        hasPostWorkoutMeal: false,
        preSlotLabel: 'Lanche (16:30)',
        postSlotLabel: null,
        suggestedAction: 'Pré-treino coberto; vale prever jantar até 19:30.',
        suggestedSlotId: '2026-05-11:dinner',
        suggestedMinute: 19 * 60 + 30,
      },
    ],
    summary: '1 de 1 sessões podem ganhar uma refeição prevista mais perto do horário do treino.',
  };
}

function makeHeavyImpact(): TrainingDayImpact {
  return {
    date: '2026-05-11',
    hasTraining: true,
    hasHeavyTraining: true,
    isRecoveryOrRestDay: false,
    isDeloadWeek: false,
    reservedMinutes: 90,
    unreservedMinutes: 90,
    energyCost: 22,
    workCapacityFactor: 0.75,
    avoidDeepFocusWindow: {
      startMinute: 19 * 60,
      endMinute: 20 * 60 + 30,
      label: '19:00–20:30: evite foco profundo logo após treino pesado.',
    },
    guidance: 'Treino pesado hoje: capacidade de trabalho reduzida em 25%.',
    sessions: [],
  };
}

function makeRestImpact(): TrainingDayImpact {
  return {
    date: '2026-05-12',
    hasTraining: false,
    hasHeavyTraining: false,
    isRecoveryOrRestDay: true,
    isDeloadWeek: false,
    reservedMinutes: 0,
    unreservedMinutes: 0,
    energyCost: 0,
    workCapacityFactor: 1,
    avoidDeepFocusWindow: null,
    guidance: 'Dia de descanso planejado — recuperar faz parte do plano.',
    sessions: [],
  };
}

function makeMeasurements(numberlessMode = false): BodyMeasurementsOverview {
  return {
    numberlessMode,
    remindersEnabled: false,
    entries: [
      {
        id: 'm-1',
        date: '2026-05-10',
        weightKg: 78.4,
        waistCm: 84.5,
        chestCm: null,
        hipCm: null,
        armCm: null,
        thighCm: null,
        notes: 'Manhã',
      },
    ],
    trends: [
      {
        field: 'weightKg',
        label: 'Peso',
        unit: 'kg',
        sampleCount: 4,
        latestValue: 78.4,
        latestDate: '2026-05-10',
        movingAverage: 78.6,
        deltaFromPreviousWindow: -0.2,
        direction: 'stable',
        summary: 'Tendência estável em torno de 78.6 kg.',
      },
    ],
  };
}

describe('Fase 19 — Fatia 6: Integração, Revisão Semanal 5 min e Medidas em Tendência', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exibe aba Revisão & Ciclo na Casa do Herói, salva revisão de 5 min e gerencia medidas opcionais', async () => {
    const reviews: WeeklyHealthReview[] = [];
    const meas = makeMeasurements(false);

    mockGet.mockImplementation((url: string) => {
      if (url === '/nutrition/profile') return Promise.resolve(makeProfile());
      if (url === '/nutrition/recipes') return Promise.resolve([]);
      if (url.startsWith('/nutrition/meal-plans/week')) return Promise.resolve(makePlan());
      if (url === '/nutrition/meal-plans/templates') return Promise.resolve([]);
      if (url.startsWith('/nutrition/cycle-sync')) return Promise.resolve(makeCycleSync());
      if (url.startsWith('/training/day-impact')) return Promise.resolve(makeHeavyImpact());
      if (url === '/nutrition/weekly-reviews') return Promise.resolve(reviews);
      if (url === '/nutrition/measurements') return Promise.resolve(meas);
      return Promise.resolve([]);
    });

    mockFetch.mockResolvedValue({
      id: 'rev-1',
      weekStart: '2026-05-11',
      blockers: ['outside_home'],
      whatWorked: 'Almoço pronto',
      oneAdjustment: 'Levar fruta e castanhas na mochila',
      completedAt: '2026-05-17T18:00:00Z',
    });

    mockPost.mockResolvedValue({
      id: 'm-2',
      date: '2026-05-11',
      weightKg: 78.2,
      waistCm: null,
      chestCm: null,
      hipCm: null,
      armCm: null,
      thighCm: null,
      notes: '',
    });

    mockRemove.mockResolvedValue({ deleted: true });

    const wrapper = mount(HeroHouseView, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    });
    await flushPromises();

    // Abre 5ª aba: Revisão & Ciclo
    const tabs = wrapper.findAll('[role="tab"]');
    expect(tabs).toHaveLength(5);
    await tabs[4]?.trigger('click');
    await flushPromises();

    // Item 29 + 30 visíveis
    expect(wrapper.text()).toContain('Capacidade de trabalho: 75%');
    expect(wrapper.text()).toContain('Preparo reforçado recomendado (+3 porções)');
    expect(wrapper.text()).toContain('19:00–20:30: evite foco profundo');
    expect(wrapper.text()).toContain('Lembretes: Desligados (padrão)');
    expect(wrapper.text()).toContain('Média: 78.6 kg');

    // Item 34: seleciona bloqueio e salva 1 ajuste
    await wrapper.find('[data-blocker="outside_home"]').trigger('click');
    await wrapper.find('[data-input="one-adjustment"]').setValue('Levar fruta e castanhas na mochila');
    await wrapper.find('[data-action="save-weekly-review"]').trigger('submit');
    await flushPromises();

    expect(mockFetch).toHaveBeenCalledWith(
      '/nutrition/weekly-reviews/2026-05-11',
      expect.objectContaining({
        method: 'PUT',
        body: expect.objectContaining({
          blockers: ['outside_home'],
          oneAdjustment: 'Levar fruta e castanhas na mochila',
        }),
      }),
    );
    expect(wrapper.text()).toContain('Levar fruta e castanhas na mochila');

    // Item 35: registra e remove medida opcional
    await wrapper.find('[data-input="weight-kg"]').setValue(78.2);
    await wrapper.find('[data-action="add-measurement"]').trigger('submit');
    await flushPromises();
    expect(mockPost).toHaveBeenCalledWith(
      '/nutrition/measurements',
      expect.objectContaining({ weightKg: 78.2 }),
    );

    const removeBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Remover');
    expect(removeBtn).toBeDefined();
    await removeBtn!.trigger('click');
    await flushPromises();
    expect(mockRemove).toHaveBeenCalledWith('/nutrition/measurements/m-1');
  });

  it('oculta medidas corporais quando modo sem números está ativo (Itens 4 e 35)', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url === '/nutrition/profile') return Promise.resolve(makeProfile({ numberlessMode: true }));
      if (url === '/nutrition/recipes') return Promise.resolve([]);
      if (url.startsWith('/nutrition/meal-plans/week')) return Promise.resolve(makePlan());
      if (url === '/nutrition/meal-plans/templates') return Promise.resolve([]);
      if (url.startsWith('/nutrition/cycle-sync')) return Promise.resolve(makeCycleSync());
      if (url.startsWith('/training/day-impact')) return Promise.resolve(makeRestImpact());
      if (url === '/nutrition/weekly-reviews') return Promise.resolve([]);
      if (url === '/nutrition/measurements') return Promise.resolve(makeMeasurements(true));
      return Promise.resolve([]);
    });

    mockPost.mockResolvedValue({
      date: '2026-05-12',
      recorded: true,
      message: 'Descanso registrado como parte do plano — recuperar também faz evoluir.',
    });

    const wrapper = mount(HeroHouseView, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    });
    await flushPromises();

    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[4]?.trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-numberless-hidden="true"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('78.6 kg');

    // Confirma descanso planejado (Item 32)
    await wrapper.find('[data-action="confirm-rest-day"]').trigger('click');
    await flushPromises();
    expect(mockPost).toHaveBeenCalledWith('/training/microcycles/week/rest-day', {
      date: '2026-05-12',
      note: undefined,
    });
  });

  it('mostra banner de impacto do treino e botão de descanso no Campo de Treino (Itens 29 e 32)', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url === '/training/exercises') return Promise.resolve([]);
      if (url === '/training/macrocycles') return Promise.resolve([]);
      if (url.startsWith('/training/microcycles/week')) {
        return Promise.resolve({
          id: 'm-1',
          weekStart: '2026-05-11',
          weekEnd: '2026-05-17',
          macrocycleId: null,
          mesocycleId: null,
          mesocycleTitle: null,
          weekIntensity: 'medium',
          isDeload: false,
          notes: '',
          cycleContext: null,
          sessions: [],
        });
      }
      if (url.startsWith('/training/day-impact')) return Promise.resolve(makeRestImpact());
      return Promise.resolve([]);
    });

    mockPost.mockResolvedValue({
      date: '2026-05-12',
      recorded: true,
      message: 'Descanso registrado como parte do plano — recuperar também faz evoluir.',
    });

    const wrapper = mount(TrainingGroundView, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Impacto do treino na Energia de hoje');
    await wrapper.find('[data-action="training-confirm-rest-day"]').trigger('click');
    await flushPromises();
    expect(mockPost).toHaveBeenCalledWith('/training/microcycles/week/rest-day', {
      date: '2026-05-12',
      note: undefined,
    });
  });
});
