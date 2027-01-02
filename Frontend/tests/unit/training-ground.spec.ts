import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TrainingGroundView from '~/features/training/components/TrainingGroundView.vue';
import { useTraining } from '~/features/training/composables/useTraining';
import type {
  ExerciseItem,
  MacrocycleItem,
  MicrocycleWeek,
  RescheduleResponse,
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
  name: 'Agachamento livre',
  muscleGroup: 'quads',
  secondaryMuscles: ['glutes'],
  equipment: ['barra', 'rack'],
  notes: 'Manter coluna neutra',
  substitutes: ['Leg press 45°'],
  isCardio: false,
  archived: false,
};

const sampleMacro: MacrocycleItem = {
  id: 'macro1',
  title: 'Temporada Força 2027',
  goal: 'Construir força e base aeróbica',
  startDate: '2026-12-28',
  targetDate: '2027-03-28',
  active: true,
  notes: '',
  mesocycles: [
    {
      id: 'meso1',
      order: 1,
      title: 'Bloco Hipertrofia',
      focus: 'hypertrophy',
      startDate: '2026-12-28',
      weeksCount: 4,
      notes: '',
      weeks: [
        {
          weekNumber: 1,
          weekStart: '2026-12-28',
          intensity: 'medium',
          volumePercent: 90,
          targetSessions: 3,
          targetRpe: 7,
          isDeload: false,
          notes: '',
        },
        {
          weekNumber: 4,
          weekStart: '2027-01-18',
          intensity: 'light',
          volumePercent: 60,
          targetSessions: 2,
          targetRpe: 6,
          isDeload: true,
          notes: 'Deload',
        },
      ],
    },
  ],
};

const sampleMicro = (reserved = false): MicrocycleWeek => ({
  id: 'micro1',
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  macrocycleId: 'macro1',
  mesocycleId: 'meso1',
  mesocycleTitle: 'Bloco Hipertrofia',
  weekIntensity: 'medium',
  isDeload: false,
  notes: '',
  cycleContext: {
    macrocycleId: 'macro1',
    macrocycleTitle: 'Temporada Força 2027',
    mesocycleId: 'meso1',
    mesocycleTitle: 'Bloco Hipertrofia',
    focus: 'hypertrophy',
    week: sampleMacro.mesocycles[0]!.weeks[0]!,
  },
  sessions: [
    {
      id: 'sess1',
      date: '2026-12-28',
      dayOfWeek: 1,
      title: 'Treino A — Pernas',
      kind: 'hypertrophy',
      plannedMinute: 1080,
      durationMinutes: 60,
      intensity: 'medium',
      muscleGroups: ['quads', 'glutes'],
      plannedExercises: [
        {
          exerciseId: 'ex1',
          name: 'Agachamento livre',
          muscleGroup: 'quads',
          targetSets: 3,
          targetReps: '8-12',
          targetRpe: 7.5,
          restSeconds: 90,
          notes: '',
        },
      ],
      status: 'planned',
      routineHint: 'Janela livre na rotina (18:00–20:00 · 120 min)',
      routineCommitmentId: reserved ? 'comm-1' : null,
      recoveryWarning: null,
      notes: '',
    },
  ],
});

describe('Campo de Treino (Fase 19 Fatia 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiFetch.get.mockImplementation((url: string) => {
      if (url === '/training/exercises') return Promise.resolve([sampleExercise]);
      if (url === '/training/macrocycles') return Promise.resolve([sampleMacro]);
      if (url.startsWith('/training/microcycles/week')) return Promise.resolve(sampleMicro(false));
      if (url.startsWith('/training/workouts')) return Promise.resolve([]);
      if (url.startsWith('/training/pain-logs')) return Promise.resolve([]);
      if (url.startsWith('/training/analytics')) {
        return Promise.resolve({
          weekStart: '2026-12-28',
          weekEnd: '2027-01-03',
          sessionsThisWeek: 0,
          totalWorkingSetsThisWeek: 0,
          totalVolumeKgThisWeek: 0,
          weeklyMuscleVolume: [],
          exerciseRecords: [],
          cardioSummary: {
            weekSessions: 0,
            weekMinutes: 0,
            weekDistanceKm: 0,
            fit3SyncedCount: 0,
            zones: {},
            recent: [],
          },
        });
      }
      return Promise.resolve(null);
    });
    apiFetch.post.mockImplementation((url: string) => {
      if (url.includes('/reschedule')) {
        const res: RescheduleResponse = {
          microcycle: sampleMicro(false),
          recoveryCheck: {
            ok: false,
            warning: 'Menos de 48h de recuperação para quads.',
            suggestedAlternativeDate: '2026-12-30',
          },
        };
        return Promise.resolve(res);
      }
      if (url.includes('/reserve-routine')) return Promise.resolve(sampleMicro(true));
      if (url === '/training/exercises/seed') {
        return Promise.resolve({ added: 7, exercises: [sampleExercise] });
      }
      if (url === '/training/exercises')
        return Promise.resolve({ ...sampleExercise, id: 'ex2', name: 'Supino' });
      if (url === '/training/macrocycles') return Promise.resolve(sampleMacro);
      if (url.includes('/mesocycles')) return Promise.resolve(sampleMacro);
      return Promise.resolve(sampleMicro(false));
    });
    apiFetch.patch.mockImplementation((url: string) => {
      if (url.includes('/exercises/')) return Promise.resolve(sampleExercise);
      if (url.includes('/macrocycles/')) return Promise.resolve(sampleMacro);
      return Promise.resolve(sampleMicro(false));
    });
    apiFetch.remove.mockImplementation((url: string) => {
      if (url.includes('/microcycles/')) return Promise.resolve({ ...sampleMicro(false), sessions: [] });
      if (url.includes('/mesocycles/')) return Promise.resolve(sampleMacro);
      return Promise.resolve({ deleted: true });
    });
  });

  it('mostra microciclo na rotina, reserva sessão e exibe aviso de recuperação ao remarcar', async () => {
    const wrapper = mount(TrainingGroundView, { global: { stubs } });
    await flushPromises();

    expect(wrapper.text()).toContain('Campo de Treino');
    expect(wrapper.text()).toContain('Bloco Hipertrofia');
    expect(wrapper.text()).toContain('Treino A — Pernas');
    expect(wrapper.text()).toContain('Janela livre na rotina');

    // Cria nova sessão incluindo exercício do catálogo
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('+ Nova sessão'))
      ?.trigger('click');
    await wrapper.get('form.recipe-form input[required]').setValue('Treino B — Costas');
    await wrapper.get('form.recipe-form select.kitchen-select').setValue('strength');
    const muscleBtn = wrapper.findAll('.training-days-pills .filter-pill')[1];
    await muscleBtn?.trigger('click');
    await wrapper.get('form.recipe-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/training/microcycles/week/sessions',
      expect.objectContaining({ title: 'Treino B — Costas' }),
    );

    // Reserva na Rotina Invisível
    await wrapper.get('[data-reserve-session="sess1"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-session-reserved="true"]').exists()).toBe(true);

    // Remarca e exibe alerta de recuperação 48h com sugestão de dia alternativo
    await wrapper.get('[data-open-reschedule="sess1"]').trigger('click');
    await wrapper.get('input[aria-label="Nova data da sessão"]').setValue('2026-12-29');
    await wrapper.get('form.template-save-form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-recovery-alert="true"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Menos de 48h de recuperação');

    // Altera status e remove sessão
    await wrapper.get('select[aria-label="Status de Treino A — Pernas"]').setValue('done');
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith(
      '/training/microcycles/week/sessions/sess1',
      expect.objectContaining({ status: 'done' }),
    );

    await wrapper.get('button[aria-label="Remover sessão"]').trigger('click');
    await flushPromises();
    expect(apiFetch.remove).toHaveBeenCalled();

    wrapper.unmount();
  });

  it('gerencia Macro/Mesociclos com semana leve e Catálogo de Exercícios com substitutos', async () => {
    const wrapper = mount(TrainingGroundView, { global: { stubs } });
    await flushPromises();

    const tabs = wrapper.findAll('[role="tab"]');
    // Aba 4: Macro & Mesociclos
    await tabs[3]?.trigger('click');
    expect(wrapper.text()).toContain('Temporada Força 2027');
    expect(wrapper.text()).toContain('Bloco Hipertrofia');

    // Abre form de macrociclo e cria
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('+ Novo macrociclo'))
      ?.trigger('click');
    await wrapper.get('form.recipe-form input[required]').setValue('Ciclo Base');
    await wrapper.get('form.recipe-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/training/macrocycles',
      expect.objectContaining({ title: 'Ciclo Base' }),
    );

    // Adiciona mesociclo e alterna intensidade da semana
    await wrapper.get('[data-add-meso="macro1"]').trigger('click');
    await wrapper.get('form.slot-editor input[required]').setValue('Bloco Força');
    await wrapper.get('form.slot-editor').trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/training/macrocycles/macro1/mesocycles',
      expect.objectContaining({ title: 'Bloco Força' }),
    );

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Alternar carga'))
      ?.trigger('click');
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith(
      '/training/macrocycles/macro1/mesocycles/meso1/weeks/1',
      expect.objectContaining({ intensity: 'heavy' }),
    );

    // Aba 5: Catálogo de exercícios
    await tabs[4]?.trigger('click');
    expect(wrapper.text()).toContain('Agachamento livre');
    expect(wrapper.text()).toContain('Leg press 45°');

    await wrapper.get('[data-action="seed-exercises"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith('/training/exercises/seed');

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('+ Novo exercício'))
      ?.trigger('click');
    await wrapper.get('form.recipe-form input[required]').setValue('Supino reto');
    await wrapper.get('form.recipe-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/training/exercises',
      expect.objectContaining({ name: 'Supino reto' }),
    );

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Editar')
      ?.trigger('click');
    await wrapper.get('form.recipe-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith('/training/exercises/ex1', expect.any(Object));

    await wrapper.get('button[aria-label="Remover exercício"]').trigger('click');
    await flushPromises();
    expect(apiFetch.remove).toHaveBeenCalledWith('/training/exercises/ex1');

    wrapper.unmount();
  });

  it('cobre navegação de semana, exclusões e erro no composable useTraining', async () => {
    const training = useTraining();
    await training.loadAll('2026-12-28');
    await training.stepWeek(1);
    expect(apiFetch.get).toHaveBeenCalledWith('/training/microcycles/week?weekStart=2027-01-04');

    await training.deleteMesocycle('macro1', 'meso1');
    await training.deleteMacrocycle('macro1');
    expect(apiFetch.remove).toHaveBeenCalledWith('/training/macrocycles/macro1');

    apiFetch.post.mockRejectedValueOnce(
      Object.assign(new Error('fetch failed'), { data: { message: 'Erro na arena' } }),
    );
    const failed = await training.seedCatalog();
    expect(failed).toBeNull();
    expect(training.error.value).toBe('Erro na arena');
  });
});
