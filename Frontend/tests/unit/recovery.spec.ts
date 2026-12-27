import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h } from 'vue';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import RecoveryDialog from '~/features/recovery/components/RecoveryDialog.vue';
import VitalAlertCard from '~/features/hero/components/VitalAlertCard.vue';
import { resetRecoveryState, useRecovery, useUltradianBreak } from '~/composables/useRecovery';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetEffortPrompt } from '~/composables/useEffortPrompt';
import { resetMonitoringState, useMonitoring } from '~/composables/useMonitoring';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { useSettings } from '~/composables/useSettings';
import {
  breakAt,
  breakIsDue,
  breathCount,
  breathPhase,
  gainedText,
  observeFocus,
  restOf,
  rewardsText,
  rhythmText,
  trackMinutes,
} from '~/composables/utils/recovery';
import {
  DEFAULT_POMODORO_CONFIG,
  initialState,
  pause,
  resume,
  start,
} from '~/composables/utils/pomodoroMachine';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

enableAutoUnmount(afterEach);

const MIN = 60_000;
const T0 = new Date('2026-12-22T12:00:00.000Z').getTime();

const VIEW = {
  active: true,
  quests: {
    sigh: { seconds: 120, sanity: 8, energy: 3 },
    walk: { seconds: 600, sanity: 12, energy: 8 },
  },
  rewards: { left: 3, nextAt: null },
  rhythm: { minutes: 80, source: 'default', samples: 2 },
};
const BREAK = {
  _id: 'b1',
  origin: 'vitals',
  triggerType: 'ultradian-break',
  actionType: 'suggest-break',
  title: 'O portal fecha em 5 minutos',
  message: 'Bom momento para respirar.',
};

let interventions: unknown[] = [];
const calls = (path: string) =>
  http.post.mock.calls.filter((c) => String(c[0]).endsWith(path)).map((c) => c[1]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  window.localStorage.clear();
  setActivePinia(createPinia());
  resetCharacterState();
  resetEffortPrompt();
  resetMonitoringState();
  resetPomodoroState();
  resetRecoveryState();
  useSettings().settings.value = null;
  interventions = [];
  Object.values(http).forEach((f) => f.mockReset());
  http.get.mockImplementation((path: string) =>
    Promise.resolve(
      path.endsWith('/interventions') ? interventions : path.startsWith('/recovery') ? VIEW : null,
    ),
  );
  http.post.mockResolvedValue({});
  useCharacter().snapshot.value = {
    status: 'active',
    hp: 100,
    maxHp: 100,
    energy: 60,
    sanity: 80,
  } as any;
});
afterEach(() => void vi.useRealTimers());

describe('sequência de foco no navegador', () => {
  const maker = start(initialState(), T0, 'maker', 't', DEFAULT_POMODORO_CONFIG, 120 * 60);

  it('conta o foco corrido, mesmo com a página fechada no meio', () => {
    const first = observeFocus(null, maker, T0 + 5 * MIN)!;
    expect(trackMinutes(first)).toBe(5);
    const later = observeFocus(first, maker, T0 + 80 * MIN)!;
    expect(trackMinutes(later)).toBe(80);
    expect(breakIsDue(later, 80, T0 + 80 * MIN)).toBe(true);
    expect(breakIsDue(later, 85, T0 + 80 * MIN)).toBe(false);
  });

  it('uma pausa de 3 min recomeça a conta; uma menor não', () => {
    const before = observeFocus(null, maker, T0 + 50 * MIN)!;
    const stopped = pause(maker, T0 + 50 * MIN);
    expect(observeFocus(before, stopped, T0 + 51 * MIN)).toBe(before);
    const quick = observeFocus(before, resume(stopped, T0 + 52 * MIN), T0 + 52 * MIN)!;
    expect(quick.startedAt).toBe(T0);
    expect(restOf(before, stopped, T0 + 54 * MIN)).toBe(4 * MIN);
    const rested = observeFocus(before, resume(stopped, T0 + 54 * MIN), T0 + 54 * MIN)!;
    expect(rested).toMatchObject({ startedAt: T0 + 54 * MIN, phase: 'none' });
  });

  it('o adiamento só volta quando vence', () => {
    const t = {
      ...observeFocus(null, maker, T0 + 85 * MIN)!,
      phase: 'snoozed' as const,
      snoozeUntil: T0 + 90 * MIN,
    };
    expect(breakIsDue(t, 80, T0 + 89 * MIN)).toBe(false);
    expect(breakIsDue(t, 80, T0 + 90 * MIN)).toBe(true);
    expect(breakIsDue({ ...t, phase: 'closed' }, 80, T0 + 95 * MIN)).toBe(false);
  });

  it('a hora da pausa não muda enquanto o relógio corre', () => {
    const t = observeFocus(null, maker, T0 + 5 * MIN)!;
    expect(breakAt(t, maker, 80)).toBe(T0 + 80 * MIN);
    expect(breakAt(observeFocus(t, maker, T0 + 30 * MIN), maker, 80)).toBe(T0 + 80 * MIN);
    const snoozed = { ...t, phase: 'snoozed' as const, snoozeUntil: T0 + 95 * MIN };
    expect(breakAt(snoozed, maker, 80)).toBe(T0 + 95 * MIN);
    // já sugerida, relógio parado, ou um trecho que a sequência ainda não viu
    expect(breakAt({ ...t, phase: 'asked' }, maker, 80)).toBeNull();
    expect(breakAt(t, pause(maker, T0 + 30 * MIN), 80)).toBeNull();
    expect(breakAt(t, { ...maker, endsAt: T0 + 90 * MIN }, 80)).toBeNull();
  });
});

describe('textos', () => {
  it('prêmios, ganhos, ritmo e respiração', () => {
    expect(rewardsText({ left: 0, nextAt: null })).toContain('acabaram');
    expect(rewardsText({ left: 1, nextAt: null })).toBe('Resta 1 quest com prêmio hoje.');
    expect(gainedText({ sanity: 8, energy: 0, xp: 5, herbs: 1 })).toBe('+8 de Sanidade, +5 XP e 1 erva');
    expect(rhythmText({ minutes: 80, source: 'default', samples: 9 })).toContain('Falta 1 sequência');
    expect(rhythmText({ minutes: 70, source: 'learned', samples: 12 })).toContain('12 sequências');
    expect([0, 2, 3, 4, 9, 10].map(breathCount)).toEqual([3, 1, 1, 6, 1, 3]);
    expect([0, 2, 3, 4, 9, 10].map(breathPhase)).toEqual([
      'inhale',
      'inhale',
      'top-up',
      'exhale',
      'exhale',
      'inhale',
    ]);
  });
});

describe('a pausa no foco longo', () => {
  const Host = defineComponent({
    setup() {
      useUltradianBreak();
      return () => h(VitalAlertCard, { focusMode: true });
    },
  });
  const mountHost = async () => {
    http.post.mockImplementation((path: string) => {
      if (path.endsWith('/break/due')) {
        interventions = [BREAK];
        return Promise.resolve({ show: true });
      }
      if (path.endsWith('/break/answer')) interventions = [];
      if (path.endsWith('/break/taken')) {
        return Promise.resolve({ rewarded: true, gained: { sanity: 5, xp: 5 }, character: null });
      }
      return Promise.resolve({});
    });
    const w = mount(Host);
    usePomodoro().startMaker('t1', 120);
    await flushPromises();
    return w;
  };
  const pass = async (minutes: number) => {
    await vi.advanceTimersByTimeAsync(minutes * MIN);
    await flushPromises();
  };
  const press = async (w: Awaited<ReturnType<typeof mountHost>>, label: string) => {
    await w
      .findAll('button')
      .find((b) => b.text() === label)!
      .trigger('click');
    await flushPromises();
  };

  it('aparece aos 80 min no modo foco; pausar para o relógio e, 3 min depois, premia', async () => {
    const w = await mountHost();
    await pass(79);
    expect(w.find('.vital-alert').exists()).toBe(false);
    await pass(2);
    expect(w.text()).toContain('O portal fecha em 5 minutos');
    expect(calls('/break/due')).toEqual([{ stretch: new Date(T0).toISOString() }]);

    await press(w, 'Pausar agora');
    expect(usePomodoro().isPaused.value).toBe(true);
    expect(usePomodoro().makerMeta.value.interruptions).toEqual([]);
    expect(w.find('.vital-alert').exists()).toBe(false);
    await pass(4);
    expect(calls('/break/taken')).toHaveLength(1);
    expect((calls('/break/taken')[0] as any).seconds).toBeGreaterThanOrEqual(180);
  });

  it('adiar volta em 10 min; deixar passar não volta nem premia', async () => {
    const w = await mountHost();
    await pass(81);
    await press(w, 'Adiar 10 min');
    await pass(8);
    expect(w.find('.vital-alert').exists()).toBe(false);
    await pass(3);
    expect(w.find('.vital-alert').exists()).toBe(true);
    await press(w, 'Deixar passar');
    await pass(15);
    expect(calls('/break/due')).toHaveLength(2);
    usePomodoro().pause();
    await pass(5);
    expect(calls('/break/taken')).toHaveLength(0);
    expect(calls('/break/answer').map((c: any) => c.answer)).toEqual(['snooze', 'bypass']);
  });

  it('um aviso esquecido de outra sessão não aparece e é encerrado', async () => {
    interventions = [{ ...BREAK, occurredAt: new Date(T0 - 60 * MIN).toISOString() }];
    const w = mount(Host);
    await useMonitoring().loadInterventions();
    await pass(1);
    expect(w.find('.vital-alert').exists()).toBe(false);
    expect((calls('/break/answer')[0] as any).answer).toBe('over');
  });

  it('adiada várias vezes, a que o servidor traz de volta não é tomada por esquecida', async () => {
    const w = await mountHost();
    await pass(81);
    for (let i = 0; i < 3; i++) {
      await press(w, 'Adiar 10 min');
      await pass(9);
      // com a tela parada, foi o servidor que a trouxe de volta primeiro
      interventions = [{ ...BREAK, occurredAt: new Date(T0 + 80 * MIN).toISOString() }];
      await useMonitoring().loadInterventions();
      await pass(2);
      expect(w.find('.vital-alert').exists()).toBe(true);
    }
    expect(calls('/break/answer').map((c: any) => c.answer)).toEqual(['snooze', 'snooze', 'snooze']);
  });

  it('não sugere com a opção desligada', async () => {
    useSettings().settings.value = { ultradianBreakEnabled: false } as any;
    await mountHost();
    await pass(100);
    expect(calls('/break/due')).toHaveLength(0);
  });
});

describe('Quests de Recuperação', () => {
  const stubs = { 'v-dialog': { props: ['modelValue'], template: '<div><slot /></div>' } };
  const result = {
    rewarded: true,
    gained: { sanity: 8, energy: 3, xp: 5, herbs: 1 },
    rewards: { left: 2, nextAt: null },
    character: { status: 'active', sanity: 88 },
  };

  it('o suspiro para o foco, guia por 2 min e conclui sozinho', async () => {
    usePomodoro().startFocus('t1');
    const w = mount(RecoveryDialog, { global: { stubs } });
    useRecovery().open();
    await flushPromises();
    expect(w.text()).toContain('Restam 3 quests com prêmio hoje.');
    http.post.mockResolvedValue(result);
    await w.findAll('.quest')[0]!.trigger('click');
    expect(usePomodoro().isPaused.value).toBe(true);
    expect(w.text()).toContain('Inspire pelo nariz');
    // a mesma cena do aquecimento do foco, com o ritmo do suspiro
    expect(w.find('.vfe-overlay').text()).toContain('Complete 1s');
    await vi.advanceTimersByTimeAsync(5000);
    expect(w.text()).toContain('Solte devagar pela boca');
    await vi.advanceTimersByTimeAsync(116_000);
    await flushPromises();
    expect(calls('/complete')).toEqual([{ quest: 'sigh', seconds: 120 }]);
    expect(w.text()).toContain('+8 de Sanidade, +3 de Energia, +5 XP e 1 erva');
    expect(useCharacter().snapshot.value?.sanity).toBe(88);
  });

  it('a caminhada segue com a janela fechada e volta no fim', async () => {
    const w = mount(RecoveryDialog, { global: { stubs } });
    useRecovery().open();
    await flushPromises();
    await w.findAll('.quest')[1]!.trigger('click');
    const done = () => w.findAll('button').find((b) => b.text() === 'Terminei a caminhada')!;
    expect(done().attributes('disabled')).toBeDefined();
    await w.find('.close').trigger('click');
    expect(w.find('.rec').exists()).toBe(false);
    await vi.advanceTimersByTimeAsync(601_000);
    expect(w.find('.rec').exists()).toBe(true);
    http.post.mockResolvedValue({ ...result, rewarded: false });
    await done().trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Desta vez sem prêmio');
  });

  it('o aviso de Sanidade crítica abre as quests; o de Vida só pede um "Entendido"', async () => {
    const vital = { ...BREAK, _id: 'v1', triggerType: 'vital-critical', title: 'A pressão está alta' };
    interventions = [{ ...vital, actionType: 'suggest-recovery' }];
    useCharacter().snapshot.value = {
      status: 'active',
      hp: 100,
      maxHp: 100,
      energy: 60,
      sanity: 10,
    } as any;
    const w = mount(VitalAlertCard);
    await vi.advanceTimersByTimeAsync(2000);
    await flushPromises();
    await w.find('.is-primary').trigger('click');
    await flushPromises();
    expect(useRecovery().isOpen.value).toBe(true);
    expect(calls('/v1/accept')).toHaveLength(1);
  });
});
