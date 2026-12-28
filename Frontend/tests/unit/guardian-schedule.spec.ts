import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/composables/api/http';
import {
  resetMonitoringState,
  useMonitoring,
  type GuardianConfigView,
  type GuardianSchedule,
} from '~/composables/useMonitoring';
import { resetSettingsState } from '~/composables/useSettings';
import { resetSourceLockState } from '~/composables/useSourceLock';
import AllowedSources from '~/features/monitoring/components/AllowedSources.vue';
import GuardianScheduleTopic from '~/features/monitoring/components/GuardianSchedule.vue';
import VigilStatus from '~/features/monitoring/components/VigilStatus.vue';
import { resetFocusContracts } from '~/features/monitoring/composables/useFocusContracts';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const rule = (_id: string, extra: Record<string, unknown>) => ({
  _id,
  pattern: `${_id}.com`,
  matchType: 'domain',
  recordSignal: true,
  allowAi: true,
  forcedLabel: null,
  ...extra,
});

const config = (schedule: Partial<GuardianSchedule>): GuardianConfigView => ({
  softBlock: { focus: true, breaks: false },
  shareDetails: false,
  studyChannels: [],
  categories: [],
  schedule: {
    mode: 'custom',
    daysOfWeek: [1, 2],
    startMinute: 540,
    endMinute: 1080,
    ...schedule,
  },
});

beforeEach(() => {
  setActivePinia(createPinia());
  resetMonitoringState();
  resetSettingsState();
  resetSourceLockState();
  resetFocusContracts();
  for (const mock of Object.values(http)) mock.mockReset();
  http.get.mockImplementation(async (url: string) =>
    url.endsWith('/privacy-rules')
      ? [
          rule('banco', { recordSignal: false }),
          rule('aula', { forcedLabel: 'productive' }),
          rule('comum', {}),
        ]
      : {},
  );
});

describe('Guardião: nunca é distração (Fase 13, item 8)', () => {
  const mountAllowed = async () => {
    await useMonitoring().loadRules();
    return mount(AllowedSources, { props: { open: true } });
  };

  it('mostra só o que o Guardião ignora, e tira em um clique', async () => {
    const w = await mountAllowed();
    expect(w.findAll('.chips span').map((s) => s.text())).toEqual(['banco.com', 'aula.com']);
    http.remove.mockResolvedValue({});
    await w.find('[aria-label="Remover aula.com"]').trigger('click');
    await flushPromises();
    expect(http.remove.mock.calls[0]?.[0]).toContain('/privacy-rules/aula');
    expect(w.findAll('.chips li')).toHaveLength(1);
  });

  it('um endereço colado inteiro vira só o domínio', async () => {
    const w = await mountAllowed();
    http.post.mockResolvedValue(rule('nova', { forcedLabel: 'productive' }));
    await w.find('.add-pattern input').setValue('https://www.Classroom.google.com/u/0/h');
    await w.find('.add-pattern').trigger('submit');
    await flushPromises();
    expect(http.post.mock.calls[0]?.[1]).toMatchObject({
      pattern: 'classroom.google.com',
      matchType: 'domain',
      recordSignal: true,
      forcedLabel: 'productive',
    });
    expect((w.find('.add-pattern input').element as HTMLInputElement).value).toBe('');
  });
});

describe('Guardião: pausa e horário (Fase 13, item 8)', () => {
  it('pausa num clique e conta quando não deu', async () => {
    const w = mount(VigilStatus);
    http.post.mockRejectedValueOnce(new ApiError('500', 500, null, false, 'Sem banco agora.'));
    await w.find('button').trigger('click');
    await flushPromises();
    expect(http.post.mock.calls[0]).toEqual([
      expect.stringContaining('/toggle-pause'),
      { paused: true },
    ]);
    expect(w.find('[role="alert"]').text()).toBe('Sem banco agora.');
  });

  const mountSchedule = async (schedule: Partial<GuardianSchedule> = {}) => {
    useMonitoring().guardian.value = config(schedule);
    http.patch.mockImplementation(async () => config(schedule));
    const wrapper = mount(GuardianScheduleTopic);
    await flushPromises();
    return wrapper;
  };
  const sent = () => http.patch.mock.calls.at(-1)?.[1];

  it('muda dias e horas, mas nunca deixa a semana sem nenhum dia', async () => {
    const w = await mountSchedule({ daysOfWeek: [1] });
    await w.find('[aria-label="segunda"]').trigger('click');
    expect(http.patch).not.toHaveBeenCalled();
    await w.find('[aria-label="domingo"]').trigger('click');
    await flushPromises();
    expect(sent()).toMatchObject({ schedule: { daysOfWeek: [0, 1] } });
    await w.findAll('input[type="time"]')[1]!.setValue('22:30');
    await flushPromises();
    expect(sent()).toMatchObject({ schedule: { mode: 'custom', endMinute: 1350 } });
    await w
      .findAll('button')
      .find((b) => b.text() === 'A qualquer hora')!
      .trigger('click');
    expect(sent()).toMatchObject({ schedule: { mode: 'always' } });
  });

  it('pela rotina, dias e horas não aparecem', async () => {
    const w = await mountSchedule({ mode: 'routine' });
    expect(w.find('.custom').exists()).toBe(false);
  });

  it('escalada no dia nasce desligada, liga sob opt-in, mostra níveis e libera na emergência (item 15)', async () => {
    const w = await mountSchedule({ mode: 'routine' });
    expect(w.text()).toContain('Escalada no dia');
    const toggle = w.find('.escalation input[type="checkbox"]');
    expect((toggle.element as HTMLInputElement).checked).toBe(false);

    http.patch.mockResolvedValueOnce({
      ...config({ mode: 'routine' }),
      escalation: { enabled: true, appAction: 'minimize' },
    });
    await toggle.trigger('change');
    await flushPromises();
    expect(sent()).toEqual({ escalation: { enabled: true } });

    useMonitoring().guardianEscalation.value = {
      enabled: true,
      appAction: 'minimize',
      day: '2026-12-28',
      hits: { social: 2, news: 1 },
      releasedToday: false,
    };
    await flushPromises();
    expect(w.text()).toContain('Redes sociais: Bloqueio duro');
    expect(w.text()).toContain('Notícias: Bloqueio suave');

    http.post.mockResolvedValueOnce({
      enabled: true,
      appAction: 'minimize',
      day: '2026-12-28',
      hits: { social: 2, news: 1 },
      releasedToday: true,
    });
    const emergencyBtn = w.findAll('button').find((b) => b.text().includes('liberar a escalada'));
    expect(emergencyBtn).toBeTruthy();
    await emergencyBtn!.trigger('click');
    await flushPromises();
    expect(http.post.mock.calls[0]?.[0]).toContain('/guardian/escalation/emergency');
    expect(w.text()).toContain('suspensa até amanhã');
  });
});
