import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMonitoringState, useMonitoring } from '../../composables/useMonitoring';
import { resetSettingsState } from '../../composables/useSettings';
import VigilTowerDrawer from '../../features/monitoring/components/VigilTowerDrawer.vue';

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

enableAutoUnmount(afterEach);

describe('Monitoring Fatia 2 Frontend (VigilTowerDrawer & feedback)', () => {
  beforeEach(() => {
    resetMonitoringState();
    resetSettingsState();
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
    apiMocks.patch.mockReset();
    apiMocks.remove.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exibe confiança, justificativa e envia correção com criação de regra local', async () => {
    const sampleSignal = {
      _id: 'sig-1',
      source: 'manual' as const,
      sanitizedText: 'Assistindo aula de gramática no youtube.com',
      extractedHost: 'youtube.com',
      appOrSite: 'youtube.com',
      classification: 'distracted' as const,
      confidence: 0.84,
      rationale: 'Vídeo no YouTube fora da tarefa ativa.',
      classificationSource: 'ai' as const,
      allowAiSnapshot: true,
      dayKey: '2026-12-12',
      occurredAt: '2026-12-12T14:00:00.000Z',
    };

    apiMocks.get.mockImplementation(async (url: string) =>
      url.includes('/signals') ? [sampleSignal] : [],
    );
    apiMocks.patch.mockResolvedValue({
      signal: {
        ...sampleSignal,
        classification: 'productive',
        confidence: 1,
        classificationSource: 'user-corrected',
      },
      createdRule: {
        _id: 'rule-1',
        pattern: 'youtube.com',
        matchType: 'domain',
        recordSignal: true,
        allowAi: false,
        forcedLabel: 'productive',
      },
    });

    const monitoring = useMonitoring();
    monitoring.openDrawer('signals');
    const wrapper = mount(VigilTowerDrawer, {
      global: { stubs: { Teleport: true, NuxtLink: true } },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Torre de Vigília');
    expect(wrapper.text()).toContain('Confiança: 84%');
    expect(wrapper.text()).toContain('Vídeo no YouTube fora da tarefa ativa.');

    const productiveBtn = wrapper.findAll('.vigil-fix-btn').find((b) => b.text().trim() === 'Produtivo');
    expect(productiveBtn).toBeDefined();

    await productiveBtn!.trigger('click');
    await flushPromises();

    expect(apiMocks.patch).toHaveBeenCalledWith('/monitoring/default-user/signals/sig-1/feedback', {
      classification: 'productive',
      createRule: true,
      allowAi: false,
      rulePattern: 'youtube.com',
      matchType: 'domain',
    });

    expect(monitoring.signals.value[0]?.classification).toBe('productive');
    expect(monitoring.signals.value[0]?.classificationSource).toBe('user-corrected');
    expect(monitoring.rules.value).toHaveLength(1);
    expect(monitoring.rules.value[0]?.pattern).toBe('youtube.com');
  });
});
