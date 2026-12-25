import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMonitoringState, useMonitoring } from '../../composables/useMonitoring';
import { resetSettingsState, useSettings } from '../../composables/useSettings';
import EmaQuickPrompt from '../../features/monitoring/components/EmaQuickPrompt.vue';
import CheckinPanel from '../../features/monitoring/components/CheckinPanel.vue';
import { useWellbeingStore } from '../../stores/wellbeing';

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    apiBase: 'http://localhost:3000',
    fetch: vi.fn(),
    get: apiMocks.get,
    post: apiMocks.post,
    patch: apiMocks.patch,
    remove: apiMocks.remove,
  }),
}));

describe('Monitoring Fatia 4 Frontend (EmaQuickPrompt, Wellbeing sync, CheckinPanel)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    resetMonitoringState();
    resetSettingsState();
    localStorage.clear();
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
    apiMocks.patch.mockReset();
    apiMocks.remove.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('envia check-in EMA em 2 cliques e sincroniza energia no wellbeing store', async () => {
    apiMocks.get.mockResolvedValueOnce({
      monitoringEnabled: true,
      monitoringPaused: false,
      emaEnabled: true,
      emaQuestions: ['energy', 'anxiety'],
    });
    await useSettings().fetchSettings('default-user');

    apiMocks.post.mockResolvedValue({ _id: 'ema-1' });
    apiMocks.get.mockResolvedValue({
      sampleCount: 1,
      minSamplesRequired: 5,
      sufficientSample: false,
      averagesByDimension: { energy: 4, anxiety: 2, mood: null, clarity: null },
      byDayPart: [],
      insights: [],
    });

    const wrapper = mount(EmaQuickPrompt);
    const groups = wrapper.findAll('.ema-quick-scale');
    expect(groups).toHaveLength(2);

    // Clique 1: Energia = 4
    await groups[0]!.findAll('.ema-score-btn')[3]!.trigger('click');
    expect(apiMocks.post).not.toHaveBeenCalled();

    // Clique 2: Ansiedade = 2 -> envia EMA!
    await groups[1]!.findAll('.ema-score-btn')[1]!.trigger('click');
    await flushPromises();

    expect(apiMocks.post).toHaveBeenCalledWith(
      '/monitoring/default-user/ema',
      expect.objectContaining({
        answers: { energy: 4, anxiety: 2 },
      }),
    );

    const wellbeing = useWellbeingStore();
    expect(wellbeing.lastEnergy?.value).toBe(75);
  });

  it('exibe aviso de amostra mínima quando < 5 e insights quando >= 5 em CheckinPanel', async () => {
    apiMocks.get.mockResolvedValueOnce({
      sampleCount: 2,
      minSamplesRequired: 5,
      sufficientSample: false,
      averagesByDimension: { energy: 3, anxiety: 3, mood: null, clarity: null },
      byDayPart: [],
      insights: [],
    });

    const wrapper = mount(CheckinPanel);
    await flushPromises();
    expect(wrapper.text()).toContain('Com 5 check-ins dá para comparar com o seu foco: faltam 3');
    // só as perguntas que a pessoa responde
    expect(wrapper.findAll('dt').map((dt) => dt.text())).toEqual(['Energia', 'Ansiedade']);

    useMonitoring().emaSummary.value = {
      sampleCount: 6,
      minSamplesRequired: 5,
      sufficientSample: true,
      averagesByDimension: { energy: 4.2, anxiety: 2.1, mood: null, clarity: null },
      byDayPart: [
        {
          dayPart: 'morning',
          checkinsCount: 4,
          avgEnergy: 4,
          avgMood: null,
          avgAnxiety: 2,
          avgClarity: null,
          focusCompletionRate: 0.8,
          deepMinutes: 90,
          distractionRate: null,
        },
      ],
      insights: ['Com energia alta (4–5), sua conclusão de foco foi 90% contra 40%.'],
    };
    await flushPromises();
    expect(wrapper.text()).toContain('90%');
    expect(wrapper.text()).toContain('4 check-ins · 1h30 de foco · 80% até o fim');
  });

  it('sem check-in explica o que falta, e uma falha deixa tentar de novo', async () => {
    apiMocks.get.mockRejectedValueOnce(new Error('fora do ar'));
    const wrapper = mount(CheckinPanel);
    await flushPromises();
    expect(wrapper.text()).toContain('Não foi possível ler agora');
    apiMocks.get.mockResolvedValueOnce({
      sampleCount: 0,
      minSamplesRequired: 5,
      sufficientSample: false,
      averagesByDimension: {},
      byDayPart: [],
      insights: [],
    });
    await wrapper.find('.evo-retry').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('depois do seu primeiro check-in');
  });
});
