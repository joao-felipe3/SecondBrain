import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/composables/api/http';
import { resetMonitoringState, type GuardianSchedule } from '~/composables/useMonitoring';
import GuardianControls from '~/features/monitoring/components/GuardianControls.vue';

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

const mountControls = async (schedule: Partial<GuardianSchedule> = {}) => {
  const wrapper = mount(GuardianControls, {
    props: {
      schedule: {
        mode: 'custom',
        daysOfWeek: [1, 2],
        startMinute: 540,
        endMinute: 1080,
        ...schedule,
      },
    },
  });
  await flushPromises();
  return wrapper;
};

beforeEach(() => {
  setActivePinia(createPinia());
  resetMonitoringState();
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

describe('Guardião: pausa, whitelist e horário (Fase 13, item 8)', () => {
  it('mostra na whitelist só o que o Guardião ignora, e tira em um clique', async () => {
    const w = await mountControls();
    expect(w.findAll('.guardian-allowed span').map((s) => s.text())).toEqual(['banco.com', 'aula.com']);
    http.remove.mockResolvedValue({});
    await w.find('[aria-label="Tirar aula.com"]').trigger('click');
    await flushPromises();
    expect(http.remove.mock.calls[0]?.[0]).toContain('/privacy-rules/aula');
    expect(w.findAll('.guardian-allowed li')).toHaveLength(1);
  });

  it('um endereço colado inteiro vira só o domínio', async () => {
    const w = await mountControls();
    http.post.mockResolvedValue(rule('nova', { forcedLabel: 'productive' }));
    await w.find('.guardian-add input').setValue('https://www.Classroom.google.com/u/0/h');
    await w.find('.guardian-add').trigger('submit');
    await flushPromises();
    expect(http.post.mock.calls[0]?.[1]).toMatchObject({
      pattern: 'classroom.google.com',
      matchType: 'domain',
      recordSignal: true,
      forcedLabel: 'productive',
    });
    expect((w.find('.guardian-add input').element as HTMLInputElement).value).toBe('');
  });

  it('pausa num clique e conta quando não deu', async () => {
    const w = await mountControls();
    http.post.mockRejectedValueOnce(new ApiError('500', 500, null, false, 'Sem banco agora.'));
    await w.find('.guardian-row button').trigger('click');
    await flushPromises();
    expect(http.post.mock.calls[0]).toEqual([
      expect.stringContaining('/toggle-pause'),
      { paused: true },
    ]);
    expect(w.find('[role="alert"]').text()).toBe('Sem banco agora.');
  });

  it('muda dias e horas, mas nunca deixa a semana sem nenhum dia', async () => {
    const w = await mountControls({ daysOfWeek: [1] });
    const last = () => w.emitted('change')?.at(-1)?.[0];
    await w.find('[aria-label="segunda"]').trigger('click');
    expect(w.emitted('change')).toBeUndefined();
    await w.find('[aria-label="domingo"]').trigger('click');
    expect(last()).toMatchObject({ daysOfWeek: [0, 1] });
    await w.findAll('input[type="time"]')[1]!.setValue('22:30');
    expect(last()).toMatchObject({ mode: 'custom', endMinute: 1350 });
    await w.find('.guardian-field select').setValue('always');
    expect(last()).toMatchObject({ mode: 'always' });
  });

  it('pela rotina, dias e horas não aparecem', async () => {
    const w = await mountControls({ mode: 'routine' });
    expect(w.find('.guardian-custom').exists()).toBe(false);
  });
});
