// Ajustar a semana que não cabe (Fase 15B, item 24).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
  }),
}));

import { cyclePlanVersion } from '~/composables/useCyclePlan';
import { resetWeekFit, type GoalProposal, type MoveProposal } from '~/composables/useWeekFit';
import { addDays, dayToDeadline, todayKey } from '~/composables/utils/dayKeys';
import WeekFitCard from '~/features/mirror/components/WeekFitCard.vue';
import WeekFitLine from '~/features/mirror/components/WeekFitLine.vue';
import { leftOutText, proposalReason, proposalTitle, whenLabel } from '~/features/mirror/utils/weekFit';
import { useTaskStore } from '~/stores/task';

const TODAY = todayKey();
const move = (extra: Partial<MoveProposal> = {}): MoveProposal => ({
  key: 'move:t1',
  kind: 'move',
  taskId: 't1',
  name: 'Leitura',
  from: TODAY,
  to: addDays(TODAY, 1),
  until: TODAY,
  work: 240,
  free: 120,
  ...extra,
});
const goal: GoalProposal = {
  key: 'goal:p1',
  kind: 'goal',
  name: 'TCC',
  from: 300,
  to: 210,
  missing: 180,
  until: '2026-12-26',
  work: 540,
  free: 450,
};
const fit = (proposals: unknown[] = [], extra: object = {}) => ({
  tight: proposals.length > 0,
  proposals,
  undated: 0,
  overdue: 0,
  undo: null,
  ...extra,
});
const ok = (data: unknown) => Promise.resolve({ data, error: null });
const refuse = (status: number) => Promise.resolve({ data: null, error: { status } });

let wrapper: VueWrapper<any>;
let current: unknown;
beforeEach(() => {
  setActivePinia(createPinia());
  resetWeekFit();
  http.post.mockReset();
  current = fit();
  http.get
    .mockReset()
    .mockImplementation((path: string) =>
      ok(path.startsWith('/day-plan/week') ? current : path === '/mirror/plan' ? { plan: null } : {}),
    );
  useTaskStore().tasks = [{ _id: 't1', name: 'Leitura', deadline: 'antes' }] as never;
});
afterEach(() => wrapper?.unmount());

const card = async (proposals: unknown[], extra: object = {}) => {
  current = fit(proposals, extra);
  wrapper = mount(WeekFitCard);
  await flushPromises();
  return wrapper;
};
const press = async (text: string) => {
  await wrapper
    .findAll('button')
    .find((b) => b.text() === text)!
    .trigger('click');
  await flushPromises();
};
const deadline = () => useTaskStore().tasks[0]!.deadline;

describe('textos', () => {
  it('cada proposta diz o que muda, de quando para quando, e por quê', () => {
    expect(whenLabel('2026-12-26', '2026-12-23')).toBe('sábado, 26/12');
    expect(proposalTitle(move(), TODAY)).toBe('Passar “Leitura” de hoje para amanhã');
    expect(proposalReason(move(), TODAY)).toBe('Hoje há 4 h de trabalho para 2 h livres.');
    expect(proposalReason(move({ free: 0 }), TODAY)).toContain('nenhum tempo livre');
    expect(proposalTitle(goal, '2026-12-23')).toBe(
      'Baixar a meta de TCC, só nesta semana, de 5 h para 3 h 30 min',
    );
    expect(proposalReason(goal, '2026-12-23')).toBe(
      'Faltam 3 h da meta. Até sábado, 26/12 há 9 h de trabalho para 7 h 30 min livres.',
    );
  });

  it('conta o que ficou de fora', () => {
    expect(leftOutText({ undated: 0, overdue: 0 })).toBe('');
    expect(leftOutText({ undated: 3, overdue: 1 })).toBe(
      'Fora desta conta: 3 tarefas sem prazo e 1 atrasada.',
    );
  });
});

describe('WeekFitCard', () => {
  it('não aparece quando a semana cabe', async () => {
    expect((await card([])).find('section').exists()).toBe(false);
  });

  it('aceitar muda a data na hora, com o mesmo pedido da leitura, e dá para desfazer', async () => {
    await card([move()]);
    http.post.mockImplementation(() => ok(fit([], { undo: 'move:t1' })));
    await press('Aceitar');
    const sent = http.post.mock.calls[0]![1] as Record<string, unknown>;
    expect(sent).toMatchObject({
      choice: 'accept',
      key: 'move:t1',
      to: addDays(TODAY, 1),
      date: TODAY,
    });
    const asked = String(
      http.get.mock.calls.find(([path]) => String(path).startsWith('/day-plan/week'))![0],
    );
    expect(asked).toContain(`nowMinute=${sent.nowMinute}`);
    expect(deadline()).toBe(dayToDeadline(addDays(TODAY, 1)));
    expect(wrapper.text()).toContain('“Leitura” foi para amanhã.');

    await press('Desfazer');
    expect(http.post.mock.calls[1]![1]).toMatchObject({ choice: 'undo', key: 'move:t1' });
    expect(deadline()).toBe('antes');
    expect(wrapper.find('section').exists()).toBe(false);
  });

  it('ignorar só tira a proposta', async () => {
    await card([move(), goal]);
    http.post.mockImplementation(() => ok(fit([goal])));
    await press('Ignorar');
    expect(deadline()).toBe('antes');
    expect(wrapper.text()).not.toContain('Leitura');
    expect(wrapper.text()).toContain('TCC');
  });

  it('meta aceita recarrega o plano', async () => {
    await card([goal]);
    const before = cyclePlanVersion.value;
    http.post.mockImplementation(() => ok(fit([], { undo: 'goal:p1' })));
    await press('Aceitar');
    expect(http.post.mock.calls[0]![1]).toMatchObject({ to: '210' });
    expect(http.get).toHaveBeenCalledWith('/mirror/plan');
    expect(cyclePlanVersion.value).toBe(before + 1);
    expect(wrapper.text()).toContain('A meta de TCC ficou em 3 h 30 min nesta semana.');
  });

  it('se algo mudou, refaz a conta; sem resposta, nada muda', async () => {
    await card([move()]);
    http.post.mockImplementation(() => refuse(500));
    await press('Aceitar');
    expect(wrapper.text()).toContain('Não foi possível guardar agora.');
    expect(deadline()).toBe('antes');
    http.post.mockImplementation(() => refuse(409));
    current = fit([goal]);
    await press('Aceitar');
    expect(wrapper.text()).toContain('a conta foi refeita');
    expect(wrapper.text()).not.toContain('Leitura');
  });
});

describe('WeekFitLine', () => {
  it('só aparece quando há o que propor', async () => {
    wrapper = mount(WeekFitLine);
    await flushPromises();
    expect(wrapper.find('button').exists()).toBe(false);
    wrapper.unmount();
    current = fit([move()]);
    wrapper = mount(WeekFitLine);
    await flushPromises();
    expect(wrapper.text()).toBe('A semana ficou apertada. Ver ajustes');
    await wrapper.find('button').trigger('click');
    expect(wrapper.emitted('open')).toHaveLength(1);
  });
});
