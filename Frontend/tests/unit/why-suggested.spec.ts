import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { DEFAULT_SETTINGS, resetSettingsState, useSettings } from '~/composables/useSettings';
import { openWhy, useSuggestions } from '~/composables/useSuggestions';
import { useMonitoring } from '~/composables/useMonitoring';
import {
  SUGGESTIONS,
  SUGGESTION_GROUPS,
  interventionSuggestion,
  isSuggestionOn,
  suggestionBlocked,
  suggestionPatch,
  type SuggestionId,
} from '~/composables/utils/suggestions';
import { MUTABLE_SUGGESTIONS } from '../../../Backend/src/settings/muted-suggestions';
import KanbanCardAccents from '~/features/tasks/components/kanban/KanbanCardAccents.vue';
import AppChangesList from '~/features/settings/components/AppChangesList.vue';
import { useTaskStore } from '~/stores/task';
import WhySuggestedDialog from '~/features/settings/components/WhySuggestedDialog.vue';
import type { TaskLike } from '~/models/Task';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ get: () => api.get(path), post: () => api.post(path) }),
}));

const ids = Object.keys(SUGGESTIONS) as SuggestionId[];

beforeEach(async () => {
  setActivePinia(createPinia());
  api.get.mockReset().mockResolvedValue({ data: [], error: null });
  api.post.mockReset();
  resetSettingsState();
  useSuggestions().asked.value = null;
  for (const mock of Object.values(http)) mock.mockReset().mockResolvedValue({});
  // o servidor devolve o documento inteiro, com o que mudou
  let saved = { ...DEFAULT_SETTINGS };
  http.get.mockResolvedValue(saved);
  http.patch.mockImplementation(async (_url: string, patch: object) => (saved = { ...saved, ...patch }));
  await useSettings().fetchSettings();
});

describe('catálogo das sugestões', () => {
  it('cada uma aparece num grupo só, explica o motivo e desliga e liga sozinha', () => {
    expect(SUGGESTION_GROUPS.flatMap((g) => g.ids).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      expect(SUGGESTIONS[id].why(DEFAULT_SETTINGS)).toMatch(/\.$/);
      const off = { ...DEFAULT_SETTINGS, ...suggestionPatch(DEFAULT_SETTINGS, id, false) };
      expect(isSuggestionOn(off, id)).toBe(false);
      const on = { ...off, ...suggestionPatch(off, id, true) };
      expect(isSuggestionOn(on, id)).toBe(true);
      for (const other of ids.filter((x) => x !== id)) {
        expect(isSuggestionOn(off, other)).toBe(isSuggestionOn(DEFAULT_SETTINGS, other));
      }
    }
  });

  it('as sem chave própria são as mesmas que o servidor aceita', () => {
    const muted = ids.filter((id) => !SUGGESTIONS[id].key);
    expect(muted.sort()).toEqual([...MUTABLE_SUGGESTIONS].sort());
  });

  it('usa os números da pessoa e diz o que impede a sugestão', () => {
    const s = { ...DEFAULT_SETTINGS, idleMinutes: 45, silenceNotifications: true };
    expect(SUGGESTIONS.idle.why(s)).toContain('45 minutos');
    expect(suggestionBlocked(s, 'idle')).toContain('silenciadas');
    expect(suggestionBlocked(s, 'distraction-streak')).toContain('Vigília');
    expect(suggestionBlocked(s, 'next-step')).toBe('');
  });

  it('a regra que a pessoa escreveu não é uma sugestão do app', () => {
    const log = { triggerType: 'distraction-streak' };
    expect(interventionSuggestion(log)).toBe('distraction-streak');
    expect(interventionSuggestion({ ...log, ruleId: 'r1' })).toBeNull();
    expect(interventionSuggestion({ triggerType: 'time-of-day' })).toBeNull();
  });
});

describe('ligar e desligar', () => {
  it('dois toques seguidos não perdem o primeiro', async () => {
    const { setOn, isOn } = useSuggestions();
    await Promise.all([setOn('next-step', false), setOn('light-week', false)]);
    expect(http.patch.mock.lastCall?.[1]).toEqual({ mutedSuggestions: ['next-step', 'light-week'] });
    expect(isOn('next-step')).toBe(false);
  });

  it('o cartão automático sai da tela; o da regra da pessoa fica', async () => {
    const { interventions } = useMonitoring();
    const log = { triggerType: 'distraction-streak' };
    interventions.value = [
      { ...log, _id: 'auto', ruleId: null },
      { ...log, _id: 'minha', ruleId: 'r1' },
    ] as never;
    await useSuggestions().setOn('distraction-streak', false);
    expect(interventions.value.map((i) => i._id)).toEqual(['minha']);
    interventions.value = [];
  });

  it('a etiqueta do cartão some quando desligada', async () => {
    const task: TaskLike = { name: 'Difícil', difficult: 5, status: 'todo' };
    const wrapper = mount(KanbanCardAccents, { props: { task, column: 'todo' } });
    expect(wrapper.text()).toContain('Decompor');
    await useSuggestions().setOn('task-flow', false);
    await flushPromises();
    expect(wrapper.text()).not.toContain('Decompor');
  });
});

describe('WhySuggestedDialog', () => {
  const open = async (id: SuggestionId | null, detail = '') => {
    const stubs = { 'v-dialog': { template: '<div><slot /></div>' } };
    const wrapper = mount(WhySuggestedDialog, { global: { stubs } });
    openWhy(id, detail);
    await flushPromises();
    return wrapper;
  };

  it('destaca a sugestão pedida, com os fatos desta vez', async () => {
    const wrapper = await open('next-step', 'Relatório: Adiada 2x.');
    expect(wrapper.findAll('.is-asked')).toHaveLength(1);
    expect(wrapper.get('.is-asked').text()).toContain('Desta vez: Relatório: Adiada 2x.');
    expect(wrapper.findAll('input')).toHaveLength(ids.length);
  });

  it('se não der para guardar, avisa e a caixa volta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const wrapper = await open(null);
    http.patch.mockRejectedValue(new Error('sem servidor'));
    const box = wrapper.get<HTMLInputElement>('[data-suggestion="light-week"] input');
    await box.setValue(false);
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('Não foi possível guardar');
    expect(box.element.checked).toBe(true);
  });
});

describe('o que o app mudou', () => {
  const change = (extra: object = {}) => ({
    id: 'c1',
    source: 'week-adjust',
    title: '“Leitura” foi de 24/12 para 26/12',
    reason: 'Você aceitou.',
    at: '2026-12-24T12:00:00.000Z',
    undone: false,
    canUndo: true,
    ...extra,
  });
  const show = async (...changes: object[]) => {
    api.get.mockResolvedValue({ data: changes, error: null });
    const wrapper = mount(AppChangesList);
    await flushPromises();
    return wrapper;
  };

  it('mostra cada mudança com o motivo, e só oferece desfazer o que ainda dá', async () => {
    const wrapper = await show(
      change(),
      change({ id: 'c2', undone: true, canUndo: false }),
      change({ id: 'c3', canUndo: false }),
    );
    expect(wrapper.get('summary').text()).toBe('O que o app mudou (3)');
    expect(wrapper.text()).toContain('Você aceitou.');
    expect(wrapper.findAll('button')).toHaveLength(1);
    expect(wrapper.text()).toContain('Desfeita');
    expect((await show()).text()).toContain('Nada por enquanto.');
  });

  it('desfaz e recarrega as tarefas; se não der, diz o motivo e nada muda', async () => {
    const reload = vi.spyOn(useTaskStore(), 'loadTasks').mockResolvedValue(undefined as never);
    const wrapper = await show(change());
    api.post.mockResolvedValueOnce({
      data: null,
      error: { status: 409, message: 'A tarefa já mudou de novo.' },
    });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe('A tarefa já mudou de novo.');
    expect(reload).not.toHaveBeenCalled();

    api.post.mockResolvedValueOnce({
      data: [change({ undone: true, canUndo: false })],
      error: null,
    });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(api.post).toHaveBeenLastCalledWith('/app-changes/c1/undo');
    expect(reload).toHaveBeenCalledWith(true);
    expect(wrapper.find('button').exists()).toBe(false);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });
});
