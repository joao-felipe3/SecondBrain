import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import HeroVitalsPanel from '~/features/hero/components/HeroVitalsPanel.vue';
import StressCheckin from '~/features/hero/components/StressCheckin.vue';
import VitalAlertCard from '~/features/hero/components/VitalAlertCard.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetMonitoringState } from '~/composables/useMonitoring';
import { useSettings } from '~/composables/useSettings';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

enableAutoUnmount(afterEach);

const snap = (over: Record<string, unknown> = {}) =>
  ({ status: 'active', hp: 100, maxHp: 100, energy: 60, sanity: 80, stress: null, ...over }) as any;
const show = (over = {}) => (useCharacter().snapshot.value = snap(over));

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  resetMonitoringState();
  useSettings().settings.value = null;
  Object.values(http).forEach((f) => f.mockReset());
});

describe('Check-in de estresse', () => {
  it('manda a resposta e depois diz quando dá para responder de novo', async () => {
    show();
    http.post.mockResolvedValue(snap({ sanity: 70, stress: { level: 'high', nextHour: 18 } }));
    const w = mount(StressCheckin);
    await w.findAll('button')[2]!.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/stress$/), { level: 'high' });
    expect(w.text()).toContain('de novo às 18h');
    expect(w.find('[aria-pressed="true"]').text()).toBe('Alta');
    expect(w.findAll('button').every((b) => b.attributes('disabled') !== undefined)).toBe(true);
  });

  it('some com o jogo pausado', () => {
    show({ status: 'paused' });
    expect(mount(StressCheckin).find('button').exists()).toBe(false);
  });
});

describe('Resumo da pressão no painel', () => {
  it('lista as causas dos 7 dias na barra da Sanidade', async () => {
    const sanity = {
      vital: 'sanity',
      enabled: true,
      value: 65,
      max: 100,
      level: 'ok',
      estimated: false,
      effect: null,
      trend: [],
      reasons: [],
    };
    http.get.mockResolvedValue({
      status: 'active',
      today: '2026-12-21',
      vitals: [sanity],
      pressure: [{ cause: 'deadline', label: 'Prazo em fúria', count: 2, delta: -30 }],
    });
    const w = mount(HeroVitalsPanel);
    await flushPromises();
    expect(w.find('.pressure').text()).toContain('Prazo em fúria 2× (−30)');
  });
});

describe('Cartão do aviso de vital crítico', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const alert = { _id: 'v1', origin: 'vitals', title: 'A pressão está alta', message: 'Que tal?' };
  const wait = async () => {
    await vi.advanceTimersByTimeAsync(2000);
    await flushPromises();
  };

  it('busca quando um vital fica crítico, mostra só o aviso dos vitais e some no "Entendido"', async () => {
    http.get.mockResolvedValue([{ _id: 'a1', origin: 'app', title: 'Outra coisa' }, alert]);
    http.post.mockResolvedValue({});
    show();
    const w = mount(VitalAlertCard);
    await wait();
    expect(http.get).not.toHaveBeenCalled();
    show({ sanity: 10 });
    await wait();
    expect(w.text()).toContain('A pressão está alta');
    // continua crítico: não pergunta de novo
    show({ sanity: 5 });
    await wait();
    expect(http.get).toHaveBeenCalledTimes(1);
    await w.find('.is-primary').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/interventions\/v1\/accept$/), {});
    expect(w.find('.vital-alert').exists()).toBe(false);
  });

  it('com a Vigília ligada, o aviso dos vitais continua aqui, e some no modo foco', async () => {
    useSettings().settings.value = { monitoringEnabled: true, monitoringPaused: false } as any;
    http.get.mockResolvedValue([alert]);
    show({ energy: 5 });
    const w = mount(VitalAlertCard);
    const focused = mount(VitalAlertCard, { props: { focusMode: true } });
    await wait();
    expect(http.get).toHaveBeenCalled();
    expect(w.find('.vital-alert').exists()).toBe(true);
    expect(focused.find('.vital-alert').exists()).toBe(false);
  });
});
