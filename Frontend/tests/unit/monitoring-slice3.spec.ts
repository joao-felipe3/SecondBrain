import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  refreshMonitoringIfLoaded,
  resetMonitoringState,
  useMonitoring,
} from '../../composables/useMonitoring';
import { usePomodoro } from '../../composables/usePomodoro';
import { resetSettingsState, useSettings } from '../../composables/useSettings';
import GentleInterventionCard from '../../features/monitoring/components/GentleInterventionCard.vue';
import IfThenRulesTab from '../../features/monitoring/components/IfThenRulesTab.vue';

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

describe('Monitoring Fatia 3 Frontend (GentleInterventionCard, IfThenRulesTab, Sprint 5 min)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    resetMonitoringState();
    resetSettingsState();
    localStorage.clear();
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
    apiMocks.patch.mockReset();
    apiMocks.remove.mockReset();
    usePomodoro().skip();
  });

  afterEach(() => {
    usePomodoro().skip();
    vi.restoreAllMocks();
  });

  it('suporta sprint de 5 min (300s) sem quebrar o padrão de 2 min (120s)', () => {
    const pom = usePomodoro();
    expect(pom.startSprint('task-2m')).toBe(true);
    expect(pom.state.value.plannedSeconds).toBe(120);
    pom.skip();

    expect(pom.startSprint('task-5m', 300)).toBe(true);
    expect(pom.state.value.plannedSeconds).toBe(300);
    expect(pom.state.value.taskId).toBe('task-5m');
  });

  it('exibe GentleInterventionCard e inicia sprint de 5 min em 1 clique', async () => {
    apiMocks.get.mockResolvedValueOnce({
      monitoringEnabled: true,
      monitoringPaused: false,
    });
    await useSettings().fetchSettings('default-user');

    const monitoring = useMonitoring();
    monitoring.interventions.value = [
      {
        _id: 'int-1',
        triggerType: 'distraction-streak',
        actionType: 'suggest-5min-sprint',
        title: 'Pausa para respirar e retomar?',
        message: 'Que tal 5 minutos sem pressão?',
        suggestedTaskId: 'task-hard',
        suggestedTaskName: 'Capítulo difícil',
        sprintMinutes: 5,
        status: 'pending',
        activeCombatWarning: false,
        occurredAt: '2026-12-12T15:00:00.000Z',
      },
    ];
    apiMocks.get.mockResolvedValue(monitoring.interventions.value);
    apiMocks.post.mockResolvedValue({ status: 'accepted' });

    const wrapper = mount(GentleInterventionCard);
    await flushPromises();

    expect(wrapper.text()).toContain('Capítulo difícil');
    const sprintBtn = wrapper.find('.gentle-btn.is-sprint');
    expect(sprintBtn.text()).toContain('Destravar em 5 min');

    await sprintBtn.trigger('click');
    await flushPromises();

    expect(usePomodoro().state.value.taskId).toBe('task-hard');
    expect(usePomodoro().state.value.plannedSeconds).toBe(300);
    expect(apiMocks.post).toHaveBeenCalledWith(
      '/monitoring/default-user/interventions/int-1/accept',
      {},
    );
  });

  it('cria regra Se-Então via template de 1 clique em IfThenRulesTab', async () => {
    apiMocks.get.mockResolvedValue([]);
    apiMocks.post.mockResolvedValue({
      _id: 'rule-if-1',
      name: 'Desbloqueio após adiamentos',
      trigger: { type: 'task-postponed', minPostpones: 2 },
      action: { type: 'suggest-5min-sprint', message: 'Topa 5 min?', sprintMinutes: 5 },
      cooldownMinutes: 60,
      enabled: true,
    });

    const wrapper = mount(IfThenRulesTab);
    await flushPromises();

    await wrapper.find('.ifthen-tpl-btn').trigger('click');
    await flushPromises();

    expect(apiMocks.post).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('Desbloqueio após adiamentos');
  });

  it('carrega intervenções quando configurações chegam depois da montagem e inicia sprint com foco ativo', async () => {
    const settings = useSettings();
    settings.settings.value = {
      ...settings.settings.value,
      monitoringEnabled: false,
      monitoringPaused: false,
    };
    const pendingList = [
      {
        _id: 'int-2',
        triggerType: 'distraction-streak' as const,
        actionType: 'suggest-5min-sprint' as const,
        title: 'Retomar?',
        message: 'Que tal 5 min?',
        suggestedTaskId: 'task-hard',
        suggestedTaskName: 'Capítulo difícil',
        sprintMinutes: 5,
        status: 'pending' as const,
        activeCombatWarning: false,
        occurredAt: '2026-12-12T15:00:00.000Z',
      },
    ];
    apiMocks.get.mockResolvedValue(pendingList);
    apiMocks.post.mockResolvedValue({ status: 'accepted' });

    const wrapper = mount(GentleInterventionCard);
    await flushPromises();
    expect(apiMocks.get).not.toHaveBeenCalled();

    settings.settings.value = {
      ...settings.settings.value,
      monitoringEnabled: true,
    };
    await flushPromises();
    expect(apiMocks.get).toHaveBeenCalledWith('/monitoring/default-user/interventions');
    expect(wrapper.text()).toContain('Capítulo difícil');

    // Simula foco ativo antes de clicar no sprint de 5 min
    const pomodoro = usePomodoro();
    pomodoro.startSprint('other-task', 600);
    expect(pomodoro.isIdle.value).toBe(false);

    await wrapper.find('.gentle-btn.is-sprint').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Confirmar 5 min');

    await wrapper.find('.gentle-btn.is-sprint').trigger('click');
    await flushPromises();
    expect(pomodoro.state.value.taskId).toBe('task-hard');
    expect(pomodoro.state.value.plannedSeconds).toBe(300);
  });

  it('abre o check-in da Vigília em quick-checkin e recarrega intervenções no live update', async () => {
    const settings = useSettings();
    settings.settings.value = {
      ...settings.settings.value,
      monitoringEnabled: true,
      monitoringPaused: false,
    };
    const monitoring = useMonitoring();
    monitoring.interventions.value = [
      {
        _id: 'int-ema',
        triggerType: 'low-checkin',
        actionType: 'quick-checkin',
        title: 'Check-in rápido',
        message: 'Como está agora?',
        suggestedTaskId: null,
        suggestedTaskName: null,
        sprintMinutes: 5,
        status: 'pending',
        activeCombatWarning: false,
        occurredAt: '2026-12-12T15:00:00.000Z',
      },
    ];
    apiMocks.get.mockResolvedValue([...monitoring.interventions.value]);
    apiMocks.post.mockResolvedValue({ status: 'accepted' });

    const wrapper = mount(GentleInterventionCard);
    await flushPromises();

    await wrapper.find('.gentle-btn.is-primary').trigger('click');
    await flushPromises();

    // as médias não têm onde responder: quem abre é a pergunta, com as notas de 1 a 5
    expect(monitoring.promptDue.value).toBe(true);
    expect(monitoring.drawerOpen.value).toBe(false);

    apiMocks.get.mockReset();
    apiMocks.get.mockResolvedValue([]);
    await monitoring.loadSignals();
    refreshMonitoringIfLoaded();
    await flushPromises();
    expect(apiMocks.get).toHaveBeenCalledWith('/monitoring/default-user/interventions');
  });

  it('um aviso novo aparece na sala aberta, mesmo com a torre nunca aberta', async () => {
    let open: object[] = [];
    apiMocks.get.mockImplementation(async () => open);
    refreshMonitoringIfLoaded();
    expect(apiMocks.get).not.toHaveBeenCalled();
    useSettings().settings.value = { monitoringEnabled: true, monitoringPaused: false } as never;
    const wrapper = mount(GentleInterventionCard);
    await flushPromises();
    expect(wrapper.find('.gentle-card').exists()).toBe(false);
    open = [{ _id: 'i1', title: 'Beber água', message: 'Com calma.', actionType: 'custom-message' }];
    refreshMonitoringIfLoaded();
    await flushPromises();
    expect(wrapper.text()).toContain('Beber água');
    expect(apiMocks.get.mock.calls.every(([path]) => String(path).endsWith('/interventions'))).toBe(
      true,
    );
  });
});
