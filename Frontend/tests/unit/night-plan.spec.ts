// A sugestão da noite no Gabinete do Dia (Fase 16, ADR-036).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import DayRoom from '~/features/day/components/DayRoom.vue';
import NightPlanCard from '~/features/day/components/NightPlanCard.vue';
import type { NightFocus, NightPlan } from '~/features/day/composables/useNightPlan';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { todayKey } from '~/composables/utils/dayKeys';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
  }),
}));
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ path: '/day' }),
}));

const TODAY = todayKey();
const focus = (id: string, extra: Partial<NightFocus> = {}): NightFocus => ({
  id,
  name: `Missão ${id}`,
  why: 'Vence hoje',
  minutes: 60,
  start: 540,
  end: 720,
  cost: 10,
  canSwap: true,
  ...extra,
});
const plan = (status: NightPlan['status'], ids: string[] = [], swapped = false): NightPlan => ({
  status,
  focuses: ids.map((id) => focus(id)),
  swapped,
});
const budget = {
  date: TODAY,
  wakeMinute: 420,
  bedMinute: 1380,
  awakeMinutes: 960,
  routineMinutes: 0,
  freeMinutes: 480,
  reserveMinutes: 96,
  plannableMinutes: 384,
  longestWindowMinutes: 180,
  windows: [{ start: 540, end: 720, minutes: 180, fit: 'maker' }],
  fixed: [],
  hasRoutine: true,
};
const ok = (data: unknown) => Promise.resolve({ data, error: null });

let wrapper: VueWrapper<any> | null = null;
let offered: NightPlan;
let layout: { placements: unknown[]; resumeAt: number | null; savedAt: string | null };
const answers = () =>
  http.post.mock.calls.filter(([path]) => path === '/day-plan/night').map(([, body]) => body);
const button = (text: string) => wrapper!.findAll('button').find((item) => item.text().trim() === text)!;
const click = async (text: string) => {
  await button(text).trigger('click');
  await flushPromises();
};
const mountRoom = async () => {
  wrapper = mount(DayRoom, { attachTo: document.body });
  await flushPromises();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  setActivePinia(createPinia());
  window.localStorage.clear();
  resetPhoneLayout();
  // Uma tarefa que o Plano do dia não escolheu: sem prazo e sem começar
  useTaskStore().tasks = ['a', 'b', 'c', 'd'].map((id) => ({
    _id: id,
    name: `Missão ${id}`,
    pomodorosPlanned: 2,
    pomodorosDid: 0,
  })) as any;
  offered = plan('open', ['a', 'b', 'c']);
  layout = { placements: [], resumeAt: null, savedAt: null };
  http.get.mockReset();
  http.post.mockReset();
  http.get.mockImplementation((path: string) => {
    if (path.startsWith('/day-plan/night')) return ok(offered);
    if (path.startsWith('/day-layout')) return ok(layout);
    if (path.startsWith('/anchors')) return ok({ day: TODAY, anchors: [] });
    if (path.startsWith('/routine')) return ok(budget);
    return Promise.resolve({ data: null, error: { status: 503 } });
  });
  http.post.mockResolvedValue({ data: {}, error: null });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  wrapper?.unmount();
  wrapper = null;
});

describe('A sugestão da noite', () => {
  it('ocupa o pergaminho até a resposta; aceita, os focos entram no dia, e dá para desfazer', async () => {
    await mountRoom();
    expect(wrapper!.find('.night').text()).toContain('Missão a');
    expect(wrapper!.find('.night').text()).toContain('1h · Energia 1009:00 às 12:00');
    expect(wrapper!.find('.now').exists()).toBe(false);

    http.post.mockImplementation((path: string) => {
      if (path !== '/day-plan/night') return ok({});
      const placements = ['a', 'b', 'c'].map((taskId) => ({ taskId, window: 0 }));
      layout = { placements, resumeAt: null, savedAt: '2026-12-24T08:00:00.000Z' };
      return ok(plan('accepted', ['a', 'b', 'c']));
    });
    await click('Aceitar');
    expect(answers()).toEqual([
      { date: TODAY, nowMinute: 480, choice: 'accept', focusIds: ['a', 'b', 'c'] },
    ]);
    expect(wrapper!.find('.night').exists()).toBe(false);
    expect(wrapper!.find('.quest').text()).toBe('Missão a');

    http.post.mockImplementation((path: string) => {
      if (path !== '/day-plan/night') return ok({});
      layout = { placements: [], resumeAt: null, savedAt: '2026-12-24T08:01:00.000Z' };
      return ok(offered);
    });
    await click('Desfazer');
    expect(answers()[1]).toMatchObject({ choice: 'undo' });
    expect(wrapper!.find('.night').exists()).toBe(true);
  });

  it('trocar manda o foco que sai, e ignorar devolve o "agora"', async () => {
    await mountRoom();
    http.post.mockReturnValueOnce(ok(plan('open', ['a', 'c', 'd'], true)));
    await wrapper!.find('[aria-label="Trocar Missão b"]').trigger('click');
    await flushPromises();
    expect(answers()[0]).toMatchObject({ choice: 'swap', taskId: 'b' });
    expect(wrapper!.find('.night').text()).toContain('Missão d');
    expect(button('Desfazer troca')).toBeTruthy();

    http.post.mockReturnValueOnce(ok(plan('ignored')));
    await click('Ignorar');
    expect(wrapper!.find('.night').exists()).toBe(false);
    expect(wrapper!.find('.now').exists()).toBe(true);
    expect(wrapper!.text()).toContain('Sugestão ignorada.');
  });

  it('se a sugestão mudou, mostra a nova e diz por quê; sem servidor, avisa', async () => {
    await mountRoom();
    offered = plan('open', ['b', 'c']);
    http.post.mockResolvedValueOnce({
      data: null,
      error: { status: 409, message: 'A sugestão mudou. Veja de novo.' },
    });
    await click('Aceitar');
    expect(wrapper!.text()).toContain('A sugestão mudou. Veja de novo.');
    expect(wrapper!.find('.night').text()).not.toContain('Missão a');

    http.post.mockResolvedValueOnce({ data: null, error: { status: 503 } });
    await click('Aceitar');
    expect(wrapper!.text()).toContain('Não foi possível guardar agora.');
    expect(wrapper!.find('.night').exists()).toBe(true);
  });

  it('some quando o dia acabou ou quando não há sugestão', async () => {
    vi.setSystemTime(new Date(`${TODAY}T23:30:00`));
    await mountRoom();
    expect(wrapper!.find('.night').exists()).toBe(false);
    wrapper!.unmount();
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    offered = plan('none');
    await mountRoom();
    expect(wrapper!.find('.night').exists()).toBe(false);
  });

  it('no celular, aparece em cima do dia', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    resetPhoneLayout();
    await mountRoom();
    expect(wrapper!.find('.night.is-phone').text()).toContain('Missão c');
  });

  it('sem outra tarefa para pôr no lugar, o botão tira; sem janela, diz por quê', () => {
    wrapper = mount(NightPlanCard, {
      props: {
        focuses: [focus('a', { canSwap: false, start: null, end: null, cost: null })],
        swapped: false,
        busy: false,
      },
    });
    expect(button('Tirar')).toBeTruthy();
    expect(wrapper.find('.size').text()).toBe('1hnão cabe numa janela');
  });
});
