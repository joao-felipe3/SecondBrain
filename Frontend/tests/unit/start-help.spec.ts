// Ajuda para começar uma tarefa adiada (Fase 15B, item 18): o botão da folha e a aba "Começar".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
    patch: (body: unknown) => http.patch(path, body),
    remove: () => http.remove(path),
  }),
}));
vi.mock('~/features/cognitive/components/WoopCard.vue', () => ({
  default: { name: 'WoopCard', props: ['taskId'], template: '<div class="woop-stub" />' },
}));

import StartScoreSection from '~/features/mirror/components/StartScoreSection.vue';
import StartHelpTab from '~/features/mirror/components/StartHelpTab.vue';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import { scoreSummary, type StartScoreView } from '~/features/mirror/utils/startHelp';
import {
  DEFAULT_LEARNING_REWARD,
  DEFAULT_SETTINGS,
  resetSettingsState,
  useSettings,
} from '~/composables/useSettings';
import { SUGGESTIONS } from '~/composables/utils/suggestions';
import { useSuggestions } from '~/composables/useSuggestions';
import KanbanCardAccents from '~/features/tasks/components/kanban/KanbanCardAccents.vue';
import type { TaskLike } from '~/models/Task';

const settingsHttp = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => settingsHttp }));

const ok = (data: unknown) => ({ data, error: null });
const task: TaskLike = { _id: 't1', name: 'Relatório', status: 'todo', postponeCount: 2 };
const score = (way: string, helped = 0, total = 0) => ({ way, helped, total });
const WAYS = [score('tiny-step'), score('preview'), score('woop')];
const offer = { status: 'offer', ways: WAYS, pick: null };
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
  http.patch.mockReset();
  http.remove.mockReset();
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
    http.get.mockResolvedValue(ok([{ taskId: 't1', ...offer }]));
    await helps.load([task, { ...task, _id: 't2' }]);
    expect(http.get.mock.calls).toEqual([['/mirror/start-help']]);
    expect(helps.helpOf(task)).toEqual(offer);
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
    await open(offer);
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
    await open(offer);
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
    await open(offer);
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
    await open(offer);
    await press('Só olhar', { status: 'asking', way: 'preview' });
    expect(wrapper!.text()).toContain('2:00');
    expect(wrapper!.text()).not.toContain('Ajudou a começar?');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wrapper!.text()).toContain('1:00');
    await vi.advanceTimersByTimeAsync(61_000);
    expect(wrapper!.text()).toContain('Ajudou a começar?');
  });

  it('o passo escrito não é enviado; se não ajudou, oferece outro jeito', async () => {
    await open(offer);
    await press('Passo minúsculo', { status: 'asking', way: 'tiny-step' });
    await wrapper!.find('input').setValue('abrir o arquivo');
    await press('Não ajudou', offer);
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

describe('o que ajuda quando você trava (Fase 16, itens 19 e 20)', () => {
  it('mostra na ordem do servidor, com o destaque e o placar de cada jeito', async () => {
    await open({
      status: 'offer',
      ways: [score('preview', 9, 12), score('tiny-step', 1, 1), score('woop')],
      pick: { way: 'preview', reason: 'helped' },
    });
    const [first, second, third] = wrapper!.findAll('.way');
    expect(first!.text()).toContain('O que mais ajudou você até agora');
    expect(first!.text()).toContain('Ajudou 9 de 12 vezes.');
    expect(second!.text()).toContain('Ajudou 1 de 1 vez.');
    expect(third!.text()).not.toContain('Ajudou');
    expect(wrapper!.findAll('.is-pick')).toHaveLength(1);
  });

  it('enquanto conhece, só convida; dá para escolher outro', async () => {
    await open({ ...offer, pick: { way: 'tiny-step', reason: 'trying' } });
    expect(wrapper!.get('.is-pick').text()).toContain('Que tal este hoje?');
    await press('Planejar o obstáculo', { status: 'asking', way: 'woop' });
    expect(http.post).toHaveBeenCalledWith('/mirror/start-help/t1', { choice: 'woop' });
  });

  const view = (extra: Partial<StartScoreView> = {}): StartScoreView => ({
    status: 'learning',
    answers: 3,
    missing: 5,
    leader: null,
    ways: [score('tiny-step', 1, 2), score('preview', 1, 1), score('woop')] as StartScoreView['ways'],
    ...extra,
  });

  it('o resumo não afirma mais do que as respostas mostram', () => {
    expect(scoreSummary(view())).toContain('Faltam pelo menos 5 respostas');
    expect(scoreSummary(view({ missing: 0 }))).toContain('de forma parecida');
    expect(scoreSummary(view({ status: 'fixed', missing: 0 }))).toContain('ordem de sempre');
    expect(scoreSummary(view({ status: 'leading', leader: 'preview' }))).toContain('Só olhar');
    expect(scoreSummary(view({ status: 'off', leader: 'preview' }))).toContain('desligado');
  });

  it('o placar some sem respostas; zerar pede confirmação', async () => {
    http.get.mockResolvedValue(ok(view({ answers: 0 })));
    const empty = mount(StartScoreSection);
    await flushPromises();
    expect(empty.text()).toBe('');
    empty.unmount();

    http.get.mockResolvedValue(ok(view()));
    wrapper = mount(StartScoreSection);
    await flushPromises();
    expect(wrapper.findAll('.row').map((row) => row.text())).toEqual([
      'Passo minúsculo1 de 2',
      'Só olhar por 2 minutos1 de 1',
      'Planejar o obstáculosem resposta',
    ]);
    const tap = async (text: string) => {
      await wrapper!
        .findAll('button')
        .find((button) => button.text() === text)!
        .trigger('click');
      await flushPromises();
    };
    await tap('Zerar placar');
    expect(http.remove).not.toHaveBeenCalled();
    http.remove.mockResolvedValue(ok(view({ answers: 0 })));
    await tap('Zerar');
    expect(http.remove).toHaveBeenCalledWith('/mirror/start-help/score');
    expect(wrapper.text()).toContain('Placar zerado.');
  });

  it('permite ligar feature flags, ajustar peso e restaurar padrão da função de recompensa (Fase 16, item 16)', async () => {
    const withReward = view({
      reward: {
        config: {
          explicitFeedback: { enabled: true, weight: 100 },
          completedSameDay: { enabled: false, weight: 80 },
          postponedAgain: { enabled: false, weight: 60 },
          ignoredSuggestion: { enabled: false, weight: 30 },
        },
        signals: {
          explicitFeedback: 3,
          completedSameDay: 2,
          postponedAgain: 1,
          ignoredSuggestion: 1,
        },
      },
    });
    http.get.mockResolvedValue(ok(withReward));
    wrapper = mount(StartScoreSection);
    await flushPromises();

    expect(wrapper.find('[data-testid="reward-details"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="reward-count-completedSameDay"]').text()).toContain('2 registros');

    const enabledView = view({
      reward: {
        config: {
          ...withReward.reward!.config,
          completedSameDay: { enabled: true, weight: 80 },
        },
        signals: withReward.reward!.signals,
      },
    });
    http.patch.mockResolvedValue(ok(enabledView));
    await wrapper.get('[data-testid="reward-flag-completedSameDay"]').setValue(true);
    await flushPromises();
    expect(http.patch).toHaveBeenCalledWith('/mirror/start-help/reward', {
      completedSameDay: { enabled: true, weight: 80 },
    });
    expect(wrapper.find('[data-testid="reward-reset"]').exists()).toBe(true);

    http.patch.mockResolvedValue(ok(withReward));
    await wrapper.get('[data-testid="reward-reset"]').trigger('click');
    await flushPromises();
    expect(http.patch).toHaveBeenLastCalledWith('/mirror/start-help/reward', DEFAULT_LEARNING_REWARD);

    // explicação do "Por que sugeriu isso?" acompanha as flags ligadas
    expect(SUGGESTIONS['start-help-learning'].why(DEFAULT_SETTINGS)).toContain('Ajudou a começar?');
    expect(
      SUGGESTIONS['start-help-learning'].why({
        ...DEFAULT_SETTINGS,
        learningReward: {
          ...DEFAULT_LEARNING_REWARD,
          completedSameDay: { enabled: true, weight: 80 },
        },
      }),
    ).toContain('concluir no mesmo dia');
  });
});
