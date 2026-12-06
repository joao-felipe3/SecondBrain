import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import DayPlanDialog from '~/features/planning/components/DayPlanDialog.vue';
import {
  closeDayPlan,
  handleDayPlanShortcut,
  openDayPlan,
  useDayPlanDialog,
} from '~/composables/ui/useDayPlanDialog';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetSettingsState } from '~/composables/useSettings';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { exitFocusMode, useFocusMode } from '~/composables/ui/useFocusMode';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const Dialog = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (props, { slots, emit }) =>
    () =>
      props.modelValue
        ? h('div', { class: 'dialog' }, [
            h('button', { class: 'dialog-esc', onClick: () => emit('update:modelValue', false) }),
            slots.default?.(),
          ])
        : null,
});
const Card = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('div', { class: 'card' }, slots.default?.()),
});

const TODAY = '2026-12-03';
const task = (id: string, day: string | null, extra: Record<string, unknown> = {}) => ({
  _id: id,
  name: `Tarefa ${id}`,
  status: 'todo',
  priority: 1,
  pomodorosPlanned: 4,
  ...(day ? { deadline: dayToDeadline(day) } : {}),
  ...extra,
});

let wrapper: VueWrapper | null = null;
let updateTask: ReturnType<typeof vi.fn>;
let loadTasks: ReturnType<typeof vi.fn>;

const mountDialog = async (tasks: any[] = []) => {
  useTaskStore().tasks = tasks as any;
  wrapper = mount(DayPlanDialog, {
    attachTo: document.body,
    global: { components: { VDialog: Dialog, VCard: Card } },
  });
  openDayPlan();
  await flushPromises();
  return wrapper;
};
const section = (label: string) => wrapper!.find(`[aria-label="${label}"]`);
const names = (label: string) =>
  section(label)
    .findAll('.dp-name')
    .map((n) => n.text());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 3, 10, 0)); // 3/12/2026, 10h local
  setActivePinia(createPinia());
  const store = useTaskStore();
  updateTask = vi.fn().mockResolvedValue({ _id: 'x' });
  loadTasks = vi.fn().mockResolvedValue(undefined);
  store.updateTask = updateTask as any;
  store.loadTasks = loadTasks as any;
  store.incrementPomodoro = vi.fn().mockResolvedValue({}) as any;
  resetPomodoroState();
  resetSettingsState();
  window.localStorage.clear();
  http.get.mockReset().mockResolvedValue({});
  http.post.mockReset().mockResolvedValue({});
  clearNotices();
  closeDayPlan();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  closeDayPlan();
  resetPomodoroState();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('DayPlanDialog', () => {
  it('fechado não mostra nada; aberto, recarrega as tarefas', async () => {
    wrapper = mount(DayPlanDialog, { global: { components: { VDialog: Dialog, VCard: Card } } });
    expect(wrapper.find('.dialog').exists()).toBe(false);
    openDayPlan();
    await flushPromises();
    expect(loadTasks).toHaveBeenCalledTimes(1);
    expect(wrapper.find('.dp-empty').text()).toContain('Nada pede pressa hoje');
  });

  it('mostra o Top do dia com as razões, na ordem dos pontos', async () => {
    await mountDialog([task('a', '2026-12-01'), task('b', TODAY), task('longe', '2026-12-30')]);
    expect(names('Para hoje')).toEqual(['Tarefa a', 'Tarefa b']);
    const chips = section('Para hoje')
      .findAll('.dp-item')[0]!
      .findAll('.dp-chip')
      .map((c) => c.text());
    expect(chips).toContain('Atrasada há 2 dias');
  });

  it('sugere blocos com a capacidade padrão de 8 pomodoros e o botão Iniciar começa o foco e fecha', async () => {
    await mountDialog([
      task('a', '2026-12-01', { pomodorosPlanned: 4 }),
      task('b', TODAY, { pomodorosPlanned: 3 }),
    ]);
    expect(section('Blocos sugeridos').find('.dp-note').text()).toContain('8 pomodoros de capacidade');
    expect(
      section('Blocos sugeridos')
        .findAll('.dp-chip')
        .map((c) => c.text()),
    ).toEqual(['4 pomodoros', '3 pomodoros']);

    await section('Blocos sugeridos').find('.dp-btn').trigger('click');
    expect(usePomodoro().state.value).toMatchObject({ kind: 'focus', taskId: 'a', status: 'running' });
    expect(useDayPlanDialog().isOpen.value).toBe(false);
    expect(useFocusMode().isFocusMode.value).toBe(true); // o bloco abre a tela de foco
    exitFocusMode();
  });

  it('o botão Explicar com IA aparece com tarefas no topo; sem servidor, avisa e o plano segue', async () => {
    await mountDialog([task('a', TODAY)]);
    const button = section('Para hoje').find('.dp-explain');
    expect(button.text()).toBe('✨ Explicar com IA');
    await button.trigger('click');
    await flushPromises();
    expect(section('Para hoje').text()).toContain('A IA não respondeu agora');
    expect(section('Para hoje').findAll('.dp-item')).toHaveLength(1); // o plano das regras continua
  });

  it('com um foco já em andamento, os blocos não oferecem Iniciar', async () => {
    usePomodoro().startFocus('a');
    await mountDialog([task('a', TODAY), task('b', TODAY)]);
    expect(section('Blocos sugeridos').find('.dp-btn').exists()).toBe(false);
  });

  it('lista o que está em risco com o dia sugerido e Replanejar grava o prazo novo', async () => {
    await mountDialog([task('velha', '2026-12-01'), task('hoje', TODAY, { pomodorosPlanned: 8 })]);
    expect(names('Em risco')).toEqual(['Tarefa velha', 'Tarefa hoje']);
    const buttons = section('Em risco').findAll('.dp-btn');
    expect(buttons.map((b) => b.text())).toEqual(['Replanejar para 04/12', 'Replanejar para 04/12']);

    await buttons[0]!.trigger('click');
    await flushPromises();
    expect(updateTask).toHaveBeenCalledWith('velha', { deadline: dayToDeadline('2026-12-04') });
    expect(useNotices().notices.value.map((n) => n.text)).toEqual(['“Tarefa velha” foi para 04/12.']);
  });

  it('se não conseguir replanejar, avisa', async () => {
    updateTask.mockResolvedValue(null);
    await mountDialog([task('velha', '2026-12-01')]);
    await section('Em risco').find('.dp-btn').trigger('click');
    await flushPromises();
    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'Não foi possível replanejar a tarefa.',
    ]);
  });

  it('"Hoje" mostra 7 e junta o resto em "mais N", que abre e fecha', async () => {
    const many = Array.from({ length: 9 }, (_, i) => task(`t${i}`, TODAY));
    await mountDialog(many);
    expect(section('Hoje').findAll('.dp-item')).toHaveLength(7);
    const more = section('Hoje').find('.dp-more');
    expect(more.text()).toBe('mais 2');
    await more.trigger('click');
    expect(section('Hoje').findAll('.dp-item')).toHaveLength(9);
    expect(section('Hoje').find('.dp-more').text()).toBe('Mostrar menos');
    await section('Hoje').find('.dp-more').trigger('click');
    expect(section('Hoje').findAll('.dp-item')).toHaveLength(7);
  });

  it('com 7 ou menos em "Hoje" não há "mais N"', async () => {
    await mountDialog(Array.from({ length: 7 }, (_, i) => task(`t${i}`, TODAY)));
    expect(section('Hoje').find('.dp-more').exists()).toBe(false);
  });

  it('ao reabrir no dia seguinte, o plano usa o dia novo', async () => {
    await mountDialog([task('a', TODAY)]);
    expect(names('Em risco')).toEqual(['Tarefa a']); // vence hoje e não começou
    expect(section('Em risco').find('.dp-chip').text()).toBe('Vence hoje e ainda não começou');
    closeDayPlan();
    await flushPromises();
    vi.setSystemTime(new Date(2026, 11, 4, 9, 0)); // virou o dia com o app aberto
    openDayPlan();
    await flushPromises();
    expect(section('Em risco').find('.dp-chip').text()).toBe('Atrasada há 1 dia');
  });

  it('ao reabrir, "Hoje" volta recolhido', async () => {
    await mountDialog(Array.from({ length: 9 }, (_, i) => task(`t${i}`, TODAY)));
    await section('Hoje').find('.dp-more').trigger('click');
    expect(section('Hoje').findAll('.dp-item')).toHaveLength(9);
    closeDayPlan();
    await flushPromises();
    openDayPlan();
    await flushPromises();
    expect(section('Hoje').findAll('.dp-item')).toHaveLength(7);
  });

  it('o botão de fechar e o Esc fecham', async () => {
    await mountDialog([task('a', TODAY)]);
    await wrapper!.find('.scroll-close').trigger('click');
    expect(useDayPlanDialog().isOpen.value).toBe(false);
    openDayPlan();
    await flushPromises();
    await wrapper!.find('.dialog-esc').trigger('click');
    expect(useDayPlanDialog().isOpen.value).toBe(false);
  });

  it('a tecla H abre de qualquer lugar; depois de desmontar, não mais', async () => {
    await mountDialog([]);
    closeDayPlan();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', cancelable: true }));
    expect(useDayPlanDialog().isOpen.value).toBe(true);
    closeDayPlan();
    wrapper!.unmount();
    wrapper = null;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', cancelable: true }));
    expect(useDayPlanDialog().isOpen.value).toBe(false);
  });
});

describe('atalho H', () => {
  const key = (init: KeyboardEventInit, target?: Element) => {
    const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init });
    if (target) Object.defineProperty(event, 'target', { value: target });
    return event;
  };

  it('abre com "h" e "H", mas não com Ctrl/Cmd/Alt, outra tecla, digitando ou já aberto', () => {
    expect(handleDayPlanShortcut(key({ key: 'h', ctrlKey: true }))).toBe(false);
    expect(handleDayPlanShortcut(key({ key: 'h', metaKey: true }))).toBe(false);
    expect(handleDayPlanShortcut(key({ key: 'h', altKey: true }))).toBe(false);
    expect(handleDayPlanShortcut(key({ key: 'g' }))).toBe(false);
    expect(handleDayPlanShortcut(key({ key: 'h' }, document.createElement('input')))).toBe(false);
    const handled = key({ key: 'h' });
    handled.preventDefault();
    expect(handleDayPlanShortcut(handled)).toBe(false);

    const event = key({ key: 'H' });
    expect(handleDayPlanShortcut(event)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(handleDayPlanShortcut(key({ key: 'h' }))).toBe(false); // já aberto
  });
});
