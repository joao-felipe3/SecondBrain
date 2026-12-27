import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isClientInQuietHours,
  resetMonitoringState,
  useMonitoring,
} from '../../composables/useMonitoring';
import { resetSettingsState, useSettings } from '../../composables/useSettings';
import SentinelPill from '../../features/monitoring/components/SentinelPill.vue';
import MonitoringSettingsSection from '../../features/settings/components/MonitoringSettingsSection.vue';

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    apiBase: 'http://localhost:3000',
    fetch: vi.fn(),
    get: apiMocks.get,
    post: apiMocks.post,
    patch: vi.fn(),
    remove: apiMocks.remove,
  }),
}));

describe('Monitoring Fatia 1 Frontend (useMonitoring, SentinelPill, Settings)', () => {
  beforeEach(() => {
    resetMonitoringState();
    resetSettingsState();
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
    apiMocks.remove.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('evaluates Quiet Hours and prompt interval in useMonitoring', async () => {
    apiMocks.get.mockResolvedValue({
      monitoringEnabled: true,
      monitoringPaused: false,
      monitoringIntervalMinutes: 15,
      quietHoursStart: 22 * 60,
      quietHoursEnd: 7 * 60,
      silenceNotifications: false,
    });
    await useSettings().fetchSettings('default-user');

    // Dentro da janela de silêncio (23:30) não dispara
    const night = new Date(2026, 11, 12, 23, 30, 0).getTime();
    expect(isClientInQuietHours(new Date(night), { quietHoursStart: 1320, quietHoursEnd: 420 })).toBe(
      true,
    );

    const m = useMonitoring();
    const dayStart = new Date(2026, 11, 12, 10, 0, 0).getTime();
    expect(await m.checkPromptDue(dayStart)).toBe(false);
    apiMocks.get.mockResolvedValue({ guardian: { connected: true, extension: true, paused: false } });
    expect(await m.checkPromptDue(dayStart + 16 * 60_000)).toBe(false);
    expect(m.promptDue.value).toBe(false);
    // o Guardião foi pausado ou fechado: a pergunta volta no próximo intervalo
    apiMocks.get.mockResolvedValue({ guardian: { connected: true, extension: true, paused: true } });
    expect(await m.checkPromptDue(dayStart + 17 * 60_000)).toBe(false);
    expect(await m.checkPromptDue(dayStart + 32 * 60_000)).toBe(true);
  });

  it('hides SentinelPill when monitoringEnabled is false and renders pause/submit when enabled', async () => {
    apiMocks.get.mockResolvedValue({ monitoringEnabled: false });
    await useSettings().fetchSettings('default-user');
    const hidden = mount(SentinelPill);
    expect(hidden.find('.sentinel-pill').exists()).toBe(false);

    resetSettingsState();
    apiMocks.get.mockResolvedValue({
      monitoringEnabled: true,
      monitoringPaused: false,
      monitoringIntervalMinutes: 30,
    });
    await useSettings().fetchSettings('default-user');
    apiMocks.post.mockResolvedValue({
      recorded: true,
      signal: { _id: 's1', sanitizedText: 'Codando', classification: 'productive' },
    });

    const visible = mount(SentinelPill);
    expect(visible.find('.sentinel-pill').exists()).toBe(true);
    expect(visible.find('.sentinel-pill').classes()).not.toContain('is-open');

    await visible.find('.sentinel-status-btn').trigger('click');
    expect(visible.find('.sentinel-pill').classes()).toContain('is-open');
    await visible.find('input[aria-label="Contexto atual"]').setValue('Codando testes');
    await visible.find('form').trigger('submit');
    expect(apiMocks.post).toHaveBeenCalledWith(
      '/monitoring/default-user/signals',
      expect.objectContaining({ text: 'Codando testes', source: 'manual' }),
    );

    // Quando pausada, oculta formulário de registro e exibe aviso claro de captura desativada
    resetSettingsState();
    apiMocks.get.mockResolvedValue({
      monitoringEnabled: true,
      monitoringPaused: true,
      monitoringIntervalMinutes: 30,
    });
    await useSettings().fetchSettings('default-user');
    const paused = mount(SentinelPill);
    expect(paused.find('.sentinel-pill.is-paused').exists()).toBe(true);
    expect(paused.find('form.sentinel-form').exists()).toBe(false);
    expect(paused.find('.sentinel-pause-btn.is-resume').text()).toBe('Retomar');
  });

  it('loads privacy rules lazily in MonitoringSettingsSection and creates rule with Gravar? and Enviar à IA?', async () => {
    apiMocks.get.mockResolvedValue([]);
    apiMocks.post.mockResolvedValue({
      _id: 'r1',
      pattern: 'bank.com',
      matchType: 'domain',
      recordSignal: false,
      allowAi: false,
      forcedLabel: null,
    });

    const w = mount(MonitoringSettingsSection, {
      props: { active: false, accent: '#d4a537' },
      global: { stubs: { 'v-checkbox': true, 'v-slider': true } },
    });
    expect(apiMocks.get).not.toHaveBeenCalled();

    await w.setProps({ active: true });
    expect(apiMocks.get).toHaveBeenCalledWith('/monitoring/default-user/privacy-rules');

    await w.find('input[aria-label="Padrão da regra"]').setValue('bank.com');
    const checkboxes = w.findAll('.rule-check input[type="checkbox"]');
    await checkboxes[0]!.setValue(false); // Gravar? = false (Denylist)
    await w.find('button.rule-add-btn').trigger('click');

    expect(apiMocks.post).toHaveBeenCalledWith(
      '/monitoring/default-user/privacy-rules',
      expect.objectContaining({
        pattern: 'bank.com',
        recordSignal: false,
        allowAi: false,
      }),
    );
  });
});
