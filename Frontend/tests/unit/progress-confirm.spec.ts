import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DayClosing from '~/features/day/components/DayClosing.vue';
import { useDayClosing } from '~/features/day/composables/useDayClosing';
import { addDays } from '~/composables/utils/dayKeys';
import { useTaskStore } from '~/stores/task';
import { todayKey } from '~/composables/utils/quickAddParser';
import {
  editedRange,
  suggestionText,
  type ProgressSuggestionView,
} from '~/features/progress/utils/progressSuggestions';

const TODAY = todayKey();
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
  }),
}));

const local = (hours: number, minutes: number, day = 9) =>
  new Date(2026, 11, day, hours, minutes, 42).toISOString();
const session = (over: Partial<ProgressSuggestionView> = {}): ProgressSuggestionView => ({
  id: 's1',
  kind: 'session',
  source: 'guardian',
  task: { id: 't1', name: 'Escrever o módulo' },
  dayKey: TODAY,
  step: null,
  startedAt: local(20, 10),
  endedAt: local(21, 0),
  minutes: 50,
  confidence: 0.8,
  reason: 'Tempo na pasta do projeto',
  ...over,
});
const done = (over: Partial<ProgressSuggestionView> = {}) =>
  session({ id: 's2', kind: 'task', task: { id: 't2', name: 'Revisar' }, minutes: null, ...over });

const pendingTask = (id: string) => ({ id, name: `Pendência ${id}`, kind: 'quest', minutes: 30 });
let suggestions: unknown;
let pending: unknown[];
let acceptMany: unknown;
let automatic: unknown[];
beforeEach(() => {
  setActivePinia(createPinia());
  vi.spyOn(useTaskStore(), 'loadTasks').mockResolvedValue();
  window.localStorage.clear();
  suggestions = [session(), done()];
  automatic = [];
  pending = [pendingTask('t1'), pendingTask('t2')];
  acceptMany = { accepted: ['s1', 's2'], failed: [] };
  api.get.mockReset().mockImplementation((path: string) => {
    if (path.startsWith('/progress/automatic')) return Promise.resolve({ data: automatic, error: null });
    if (path.startsWith('/progress')) {
      return Promise.resolve(
        suggestions ? { data: suggestions, error: null } : { data: null, error: { status: 500 } },
      );
    }
    return Promise.resolve({
      data: path.startsWith('/closing')
        ? {
            day: TODAY,
            closed: null,
            pending,
            suggestions: [],
            tomorrow: { day: addDays(TODAY, 1), anchor: null, slots: 0 },
            parkedCount: 0,
          }
        : [],
      error: null,
    });
  });
  api.post.mockReset().mockImplementation((path: string) =>
    Promise.resolve({
      data: path.includes('/close')
        ? { day: TODAY, alreadyClosed: false, prepared: [], items: [], notAnchored: [] }
        : path === '/progress/suggestions/accept'
          ? acceptMany
          : {},
      error: null,
    }),
  );
});

const open = async () => {
  const wrapper = mount(DayClosing);
  await useDayClosing().show(TODAY);
  await flushPromises();
  return wrapper;
};
type Screen = Awaited<ReturnType<typeof open>>;
const press = async (wrapper: Screen, label: string) => {
  await wrapper
    .findAll('button')
    .find((b) => (b.attributes('aria-label') ?? b.text()) === label)!
    .trigger('click');
  await flushPromises();
};

describe('bloco "O que você fez" no Encerrar o dia', () => {
  it('sem sugestão, ou com erro ao buscar, o bloco não aparece e o dia fecha', async () => {
    for (const answer of [[], null]) {
      suggestions = answer;
      const wrapper = await open();
      expect(wrapper.find('.confirm').exists()).toBe(false);
      await press(wrapper, 'Encerrar o dia');
      expect(wrapper.text()).toContain('Dia encerrado');
      wrapper.unmount();
    }
  });

  it('encerra sem responder: nada é aceito nem descartado', async () => {
    const wrapper = await open();
    expect(wrapper.find('.confirm').text()).toContain('Escrever o módulo');
    await press(wrapper, 'Encerrar o dia');
    expect(api.post.mock.calls.filter((c) => String(c[0]).startsWith('/progress'))).toEqual([]);
    wrapper.unmount();
  });

  it('aceitar tudo: a tarefa concluída sai das pendências e avisa a sala', async () => {
    const wrapper = await open();
    await press(wrapper, 'Aceitar tudo');
    expect(api.post).toHaveBeenCalledWith('/progress/suggestions/accept', { ids: ['s1', 's2'] });
    expect(wrapper.find('.confirm').text()).toContain('Tudo respondido');
    expect(useDayClosing().view.value!.pending.map((t) => t.id)).toEqual(['t1']);
    expect(wrapper.emitted('progress')).toHaveLength(1);
    wrapper.unmount();
  });

  it('aceitar tudo com uma recusada: ela continua na lista e o motivo aparece', async () => {
    acceptMany = { accepted: ['s2'], failed: ['s1'] };
    const wrapper = await open();
    suggestions = [session()];
    await press(wrapper, 'Aceitar tudo');
    expect(wrapper.findAll('.confirm .item')).toHaveLength(1);
    expect(wrapper.find('.confirm [role="status"]').text()).toContain('1 sugestão não pôde');
    wrapper.unmount();
  });

  it('descartar é um toque e não mexe nas pendências', async () => {
    const wrapper = await open();
    await press(wrapper, 'Descartar: Revisar');
    expect(api.post).toHaveBeenCalledWith('/progress/suggestions/s2/discard', {});
    expect(wrapper.findAll('.confirm .item')).toHaveLength(1);
    expect(useDayClosing().view.value!.pending).toHaveLength(2);
    wrapper.unmount();
  });

  it('o que várias fontes viram responde junto, com a certeza em palavras', async () => {
    suggestions = [session({ ids: ['s1', 's9'], confidence: 0.9 })];
    const wrapper = await open();
    expect(wrapper.find('.confirm').text()).toContain('quase certo: Tempo na pasta do projeto');
    await press(wrapper, 'Aceitar: Escrever o módulo');
    expect(api.post).toHaveBeenCalledWith('/progress/suggestions/s1/accept', { with: ['s9'] });
    wrapper.unmount();
  });

  it('o que uma regra registrou aparece mesmo sem sugestão, e dá para desfazer', async () => {
    suggestions = [];
    automatic = [session({ id: 'a1' })];
    const wrapper = await open();
    expect(wrapper.find('.confirm').text()).toContain('Registrado pelas regras');
    expect(wrapper.find('.confirm').text()).not.toContain('Tudo respondido');
    await press(wrapper, 'Desfazer: Escrever o módulo');
    expect(api.post).toHaveBeenCalledWith('/progress/suggestions/a1/undo', {});
    expect(wrapper.find('.confirm').exists()).toBe(false);
    wrapper.unmount();
  });

  it('ajusta o horário antes de aceitar; o erro do servidor mantém o formulário', async () => {
    const wrapper = await open();
    await press(wrapper, 'Ajustar: Escrever o módulo');
    await wrapper.findAll('input[type="time"]')[1]!.setValue('20:40');
    api.post.mockResolvedValueOnce({ data: null, error: { status: 409, message: 'Já registrado.' } });
    await wrapper.find('.edit').trigger('submit');
    await flushPromises();
    expect(api.post).toHaveBeenCalledWith('/progress/suggestions/s1/accept', {
      startedAt: local(20, 10),
      endedAt: new Date(2026, 11, 9, 20, 40).toISOString(),
      taskId: 't1',
    });
    expect(wrapper.find('.confirm').text()).toContain('Já registrado.');
    expect(wrapper.find('.edit').exists()).toBe(true);
    wrapper.unmount();
  });

  it('de manhã, ontem é oferecido também só por causa de uma sugestão', async () => {
    const morning = new Date();
    morning.setHours(8, 0, 0, 0);
    pending = [];
    const closing = useDayClosing();
    await closing.checkLate(morning);
    expect(closing.lateOffer.value).toBe(true);
    expect(api.get).toHaveBeenCalledWith(`/progress/suggestions?day=${addDays(TODAY, -1)}`);
    suggestions = [];
    await closing.checkLate(morning);
    expect(closing.lateOffer.value).toBe(false);
  });
});

describe('texto e horário da sugestão', () => {
  it('diz o dia só quando não é o que está sendo fechado', () => {
    expect(suggestionText(session(), TODAY)).toBe('20:10 às 21:00 · 50 min');
    expect(suggestionText(session({ dayKey: '2026-12-08' }), '2026-12-09')).toMatch(/^08\/12, /);
  });

  it('fim antes do começo passa da meia-noite, e sem mudança nada é arredondado', () => {
    expect(editedRange(session(), '23:30', '00:15')).toEqual({
      startedAt: new Date(2026, 11, 9, 23, 30).toISOString(),
      endedAt: new Date(2026, 11, 10, 0, 15).toISOString(),
    });
    expect(editedRange(session(), '20:10', '21:00')).toEqual({
      startedAt: local(20, 10),
      endedAt: local(21, 0),
    });
    expect(editedRange(session(), '', '21:00')).toBeNull();
  });
});
