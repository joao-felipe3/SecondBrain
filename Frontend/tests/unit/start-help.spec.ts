// Ajuda para começar uma tarefa adiada (Fase 15B, item 18): o botão da folha e a aba "Começar".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
  }),
}));
vi.mock('~/features/cognitive/components/WoopCard.vue', () => ({
  default: { name: 'WoopCard', props: ['taskId'], template: '<div class="woop-stub" />' },
}));

import StartHelpTab from '~/features/mirror/components/StartHelpTab.vue';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import { DEFAULT_SETTINGS, resetSettingsState, useSettings } from '~/composables/useSettings';
import { useSuggestions } from '~/composables/useSuggestions';
import KanbanCardAccents from '~/features/tasks/components/kanban/KanbanCardAccents.vue';

const settingsHttp = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => settingsHttp }));

const ok = (data: unknown) => ({ data, error: null });
const task = { _id: 't1', name: 'Relatório', status: 'todo', postponeCount: 2 };
const helps = useStartHelps();
let wrapper: VueWrapper | null = null;
const open = async (view: Record<string, unknown>) => {
  http.get.mockResolvedValue(ok([{ taskId: 't1', ...view }]));
  await helps.load([task]);
  wrapper = mount(StartHelpTab, { props: { task } });
  return wrapper;
};
const press = async (text: string, view: unknown) => {
  http.post.mockResolvedValue(view === null ? { data: null, error: { status: 500 } } : ok(view));
  await wrapper!
    .findAll('button')
    .find((button) => button.text().startsWith(text))!
    .trigger('click');
  await flushPromises();
};

beforeEach(() => {
  vi.useFakeTimers();
  http.get.mockReset();
  http.post.mockReset();
});
afterEach(async () => {
  wrapper?.unmount();
  wrapper = null;
  await helps.load([]);
  vi.useRealTimers();
});

describe('quais tarefas mostram a ajuda', () => {
  it('nem pergunta ao servidor quando nenhuma foi adiada duas vezes ou todas terminaram', async () => {
    await helps.load([
      { ...task, postponeCount: 1 },
      { ...task, isConcluded: true },
    ]);
    expect(http.get).not.toHaveBeenCalled();
    expect(helps.helpOf(task)).toBeNull();
  });

  it('lê todas de uma vez; a resposta atrasada não desfaz uma escolha', async () => {
    http.get.mockResolvedValue(ok([{ taskId: 't1', status: 'offer' }]));
    await helps.load([task, { ...task, _id: 't2' }]);
    expect(http.get.mock.calls).toEqual([['/mirror/start-help']]);
    expect(helps.helpOf(task)).toEqual({ status: 'offer' });
    expect(helps.helpOf({ ...task, _id: 't2' })).toBeNull();
    const late = helps.load([task]);
    helps.set('t1', { status: 'hidden' });
    await late;
    expect(helps.helpOf(task)).toBeNull();
  });

  it('o pedido do botão vale uma vez, e só para aquela tarefa', () => {
    helps.request(task);
    expect(helps.takeRequest({ _id: 't2' })).toBe(false);
    expect(helps.takeRequest(task)).toBe(false);
    helps.request(task);
    expect(helps.takeRequest(task)).toBe(true);
    expect(helps.takeRequest(task)).toBe(false);
  });

  it('com o botão na folha, a etiqueta "Decompor" sai', async () => {
    const label = () => {
      const card = mount(KanbanCardAccents, { props: { task, column: 'todo' } });
      const text = card.text();
      card.unmount();
      return text;
    };
    expect(label()).toContain('Decompor');
    await open({ status: 'offer' });
    expect(label()).not.toContain('Decompor');
  });
});

describe('painel "Por que isto foi sugerido"', () => {
  it('desligada, some do mural e a etiqueta volta; o link leva a esta sugestão', async () => {
    resetSettingsState();
    settingsHttp.get.mockResolvedValue({ ...DEFAULT_SETTINGS });
    settingsHttp.patch.mockImplementation(async (_url: string, patch: object) => ({
      ...DEFAULT_SETTINGS,
      ...patch,
    }));
    await useSettings().fetchSettings();
    const { asked, setOn } = useSuggestions();
    await open({ status: 'offer' });
    await wrapper!.find('.why-link').trigger('click');
    expect(asked.value).toEqual({ id: 'start-help', detail: 'Relatório: adiada 2 vezes.' });
    asked.value = null;
    await setOn('start-help', false);
    expect(settingsHttp.patch.mock.lastCall?.[1]).toEqual({ mutedSuggestions: ['start-help'] });
    expect(helps.helpOf(task)).toBeNull();
    const card = mount(KanbanCardAccents, { props: { task, column: 'todo' } });
    expect(card.text()).toContain('Decompor');
    card.unmount();
    resetSettingsState();
  });
});

describe('aba "Começar"', () => {
  it('oferece os três jeitos; "Agora não" encerra sem tirar a folha da mão', async () => {
    await open({ status: 'offer' });
    expect(wrapper!.findAll('.way strong').map((way) => way.text())).toEqual([
      'Passo minúsculo',
      'Só olhar por 2 minutos',
      'Planejar o obstáculo',
    ]);
    await press('Agora não', { status: 'hidden' });
    expect(http.post).toHaveBeenCalledWith('/mirror/start-help/t1', { choice: 'not-now' });
    expect(wrapper!.text()).toContain('só volta se a tarefa for adiada de novo');
    expect(helps.helpOf(task)).toBeNull();
  });

  it('nos 2 minutos, só pergunta se ajudou quando o tempo acaba', async () => {
    await open({ status: 'offer' });
    await press('Só olhar', { status: 'asking', way: 'preview' });
    expect(wrapper!.text()).toContain('2:00');
    expect(wrapper!.text()).not.toContain('Ajudou a começar?');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wrapper!.text()).toContain('1:00');
    await vi.advanceTimersByTimeAsync(61_000);
    expect(wrapper!.text()).toContain('Ajudou a começar?');
  });

  it('o passo escrito não é enviado; se não ajudou, oferece outro jeito', async () => {
    await open({ status: 'offer' });
    await press('Passo minúsculo', { status: 'asking', way: 'tiny-step' });
    await wrapper!.find('input').setValue('abrir o arquivo');
    await press('Não ajudou', { status: 'offer' });
    expect(JSON.stringify(http.post.mock.calls)).not.toContain('abrir o arquivo');
    expect(wrapper!.text()).toContain('Quer tentar de outro jeito?');
    await press('Planejar o obstáculo', { status: 'asking', way: 'woop' });
    expect(wrapper!.find('.woop-stub').exists()).toBe(true);
  });

  it('ao reabrir, pergunta do que foi escolhido; no erro, a pergunta fica', async () => {
    await open({ status: 'asking', way: 'preview' });
    expect(wrapper!.text()).toContain('Você escolheu “Só olhar por 2 minutos”.');
    await press('Ajudou', null);
    expect(wrapper!.text()).toContain('Não foi possível guardar');
    expect(wrapper!.text()).toContain('Ajudou a começar?');
    await press('Ajudou', { status: 'hidden' });
    expect(wrapper!.text()).not.toContain('Ajudou a começar?');
  });
});
