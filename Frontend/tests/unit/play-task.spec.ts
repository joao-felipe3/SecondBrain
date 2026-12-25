import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PomodoroWidget from '~/features/pomodoro/components/PomodoroWidget.vue';
import { playTask } from '~/composables/usePlayTask';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetSettingsState } from '~/composables/useSettings';
import { exitFocusMode, useFocusMode } from '~/composables/ui/useFocusMode';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const T0 = new Date('2026-12-03T12:00:00.000Z').getTime();
const DOING: TaskLike = { _id: 'b', name: 'Andando', status: 'doing' };
let wrapper: VueWrapper | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  setActivePinia(createPinia());
  useTaskStore().tasks = [
    DOING,
    { _id: 'a', name: 'Aberta', status: 'todo' },
    { _id: 'e', name: 'Outra', status: 'doing' },
  ] as any;
  resetPomodoroState();
  resetSettingsState();
  exitFocusMode();
  window.localStorage.clear();
  http.post.mockReset().mockResolvedValue({});
  clearNotices();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  exitFocusMode();
  resetPomodoroState();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('playTask (botão play do cartão)', () => {
  it('começa o foco na missão e abre a tela de foco', () => {
    expect(playTask(DOING)).toBe('started');
    const pomodoro = usePomodoro();
    expect(pomodoro.state.value).toMatchObject({ kind: 'focus', taskId: 'b' });
    expect(pomodoro.isRunning.value).toBe(true);
    expect(useFocusMode().isFocusMode.value).toBe(true);
  });

  it('aceita a tarefa com só `id` (a API devolve assim)', () => {
    expect(playTask({ id: 'b', name: 'Andando', status: 'doing' })).toBe('started');
    expect(usePomodoro().state.value.taskId).toBe('b');
  });

  it('fora de "Em Andamento", avisa mas começa', () => {
    expect(playTask({ _id: 'a', name: 'Aberta', status: 'todo' })).toBe('started');
    expect(
      useNotices()
        .notices.value.map((n) => n.text)
        .join(' '),
    ).toContain('Em Andamento');
  });

  it('já em foco na mesma missão: só volta para a tela de foco, sem reiniciar o relógio', () => {
    playTask(DOING);
    exitFocusMode();
    vi.setSystemTime(T0 + 60_000);
    expect(playTask(DOING)).toBe('resumed');
    usePomodoro().tick();
    expect(useFocusMode().isFocusMode.value).toBe(true);
    expect(usePomodoro().display.value).toBe('24:00'); // o relógio seguiu, não recomeçou
  });

  it('foco em outra missão: avisa e não troca nem abre a tela', () => {
    playTask(DOING);
    exitFocusMode();
    expect(playTask({ _id: 'e', name: 'Outra', status: 'doing' })).toBe('busy');
    expect(usePomodoro().state.value.taskId).toBe('b');
    expect(useFocusMode().isFocusMode.value).toBe(false);
    expect(useNotices().notices.value.length).toBeGreaterThan(0);
  });

  it('tarefa sem id ou concluída não começa nada', () => {
    expect(playTask({ name: 'sem id' })).toBe('invalid');
    expect(playTask({ _id: 'x', isConcluded: true })).toBe('invalid');
    expect(usePomodoro().isIdle.value).toBe(true);
    expect(useFocusMode().isFocusMode.value).toBe(false);
  });
});

describe('tela de foco', () => {
  const mountWidget = async () => {
    wrapper = mount(PomodoroWidget, { attachTo: document.body });
    await flushPromises();
  };

  it('mostra o anel, o nome, a descrição e o checklist inteiro na lateral', async () => {
    useTaskStore().tasks = [
      {
        _id: 'b',
        name: 'Lavar a louça',
        description: 'Cozinha toda',
        status: 'doing',
        checklist: [
          { item: 'feito', completed: true },
          { item: 'guardar pratos', completed: false },
          'limpar a pia',
        ],
      },
    ] as any;
    await mountWidget();
    playTask({ _id: 'b', status: 'doing' });
    await flushPromises();

    const screen = wrapper!.find('.focus-screen');
    expect(screen.exists()).toBe(true);
    expect(screen.find('.ring-progress').exists()).toBe(true);
    expect(screen.find('.focus-task').text()).toBe('Lavar a louça');
    expect(screen.find('.focus-desc').text()).toBe('Cozinha toda');
    const items = screen.findAll('.focus-checklist li');
    expect(items.map((li) => li.text())).toEqual(['feito', 'guardar pratos', 'limpar a pia']);
    expect(items.map((li) => li.find<HTMLInputElement>('input').element.checked)).toEqual([
      true,
      false,
      false,
    ]);
    expect(screen.find('.focus-checklist-count').text()).toBe('1/3');
  });

  it('marcar um passo (objeto) chama o item da API; desmarcar também', async () => {
    const item = vi.fn().mockResolvedValue({});
    const store = useTaskStore();
    store.updateMicroTaskChecklistItem = item as any;
    store.tasks = [
      {
        _id: 'b',
        name: 'X',
        status: 'doing',
        checklist: [
          { item: 'um', completed: false },
          { item: 'dois', completed: true },
        ],
      },
    ] as any;
    await mountWidget();
    playTask({ _id: 'b', status: 'doing' });
    await flushPromises();

    const boxes = wrapper!.findAll<HTMLInputElement>('.focus-checklist input');
    await boxes[0]!.trigger('change');
    await boxes[1]!.trigger('change');
    expect(item.mock.calls).toEqual([
      ['b', 0, true],
      ['b', 1, false],
    ]);
  });

  it('passo antigo (só texto) grava a lista inteira convertida, com ele marcado', async () => {
    const full = vi.fn().mockResolvedValue({});
    const store = useTaskStore();
    store.updateMicroTaskChecklistFull = full as any;
    store.tasks = [
      { _id: 'b', name: 'X', status: 'doing', checklist: ['antigo', { item: 'novo', completed: true }] },
    ] as any;
    await mountWidget();
    playTask({ _id: 'b', status: 'doing' });
    await flushPromises();

    await wrapper!.findAll<HTMLInputElement>('.focus-checklist input')[0]!.trigger('change');
    expect(full).toHaveBeenCalledWith('b', [
      { item: 'antigo', completed: true, completedAt: new Date().toISOString() },
      { item: 'novo', completed: true },
    ]);
  });

  it('o anel enche com o tempo (offset diminui)', async () => {
    await mountWidget();
    playTask(DOING);
    await flushPromises();
    const offset = () => Number(wrapper!.find('.ring-progress').attributes('stroke-dashoffset'));
    const start = offset();
    vi.setSystemTime(T0 + 5 * 60_000);
    usePomodoro().tick();
    await flushPromises();
    expect(offset()).toBeLessThan(start);
  });

  it('sem descrição nem passos, não desenha esses blocos', async () => {
    await mountWidget();
    playTask(DOING);
    await flushPromises();
    expect(wrapper!.find('.focus-desc').exists()).toBe(false);
    expect(wrapper!.find('.focus-checklist').exists()).toBe(false);
  });
});
