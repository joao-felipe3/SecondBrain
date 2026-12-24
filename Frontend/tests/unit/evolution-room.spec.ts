// A Evolução como sala (ADR-038): as visões que vieram da gaveta do Gabinete do Dia e o endereço de cada uma.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick, reactive } from 'vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
    remove: () => http.remove(path),
  }),
}));
const settings = vi.hoisted(() => ({ fetchSettings: vi.fn(), mutedSuggestions: [] as string[] }));
vi.mock('~/composables/useSettings', async () => {
  const { ref } = await import('vue');
  return {
    useSettings: () => ({
      effective: ref({ mutedSuggestions: settings.mutedSuggestions }),
      fetchSettings: settings.fetchSettings,
    }),
  };
});
const route = reactive<{ path: string; query: Record<string, string> }>({
  path: '/evolution',
  query: {},
});
const replace = vi.hoisted(() => vi.fn());
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ replace }) }));

import BiasPanel from '~/features/evolution/components/BiasPanel.vue';
import EvolutionRoom from '~/features/evolution/components/EvolutionRoom.vue';
import FlowPanel from '~/features/evolution/components/FlowPanel.vue';
import HelpPanel from '~/features/evolution/components/HelpPanel.vue';
import TimelinePanel from '~/features/evolution/components/TimelinePanel.vue';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const broken = () => Promise.resolve({ data: null, error: { status: 500 } });

let wrapper: VueWrapper;
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;
const click = async (text: string) => {
  await button(text).trigger('click');
  await flushPromises();
};

beforeEach(() => {
  for (const mock of [http.get, http.post, http.remove, replace, settings.fetchSettings])
    mock.mockReset();
  http.get.mockImplementation(broken);
  route.query = {};
  resetPhoneLayout();
});
afterEach(() => wrapper.unmount());

describe('as visões da Evolução', () => {
  const STUBS = {
    CyclePlanPanel: true,
    LoadPanel: true,
    PatternsPanel: true,
    TechniquesSection: true,
    HelpPanel: true,
    PortraitSection: true,
    TrainingLog: true,
    TimelinePanel: true,
  };
  const open = async () => {
    wrapper = mount(EvolutionRoom, { global: { stubs: STUBS } });
    await flushPromises();
  };
  const views = () => wrapper.findAll('.tabs button').map((b) => b.text());
  const shown = () => [...wrapper.find('main').element.children].map((el) => el.localName);

  it('abre no tempo; o ritmo, as descobertas e as sessões não têm período', async () => {
    await open();
    expect(views()).toEqual(['Tempo', 'Foco', 'Tarefas', 'Ritmo', 'Sobre mim', 'Sessões']);
    expect(wrapper.find('.controls').exists()).toBe(true);
    await click('Ritmo');
    expect(shown()).toEqual(['cycle-plan-panel-stub', 'load-panel-stub']);
    expect(wrapper.find('.controls').exists()).toBe(false);
    await click('Sobre mim');
    expect(shown()).toEqual([
      'patterns-panel-stub',
      'techniques-section-stub',
      'help-panel-stub',
      'portrait-section-stub',
    ]);
    await click('Sessões');
    expect(shown()).toEqual(['training-log-stub', 'timeline-panel-stub']);
  });

  it('a visão fica no endereço, e outro endereço troca de visão', async () => {
    route.query = { tab: 'rhythm' };
    await open();
    expect(shown()).toContain('cycle-plan-panel-stub');
    expect(replace).not.toHaveBeenCalled();
    await click('Sessões');
    expect(replace).toHaveBeenCalledWith({ query: { tab: 'log' } });
    route.query = { tab: 'me' };
    await nextTick();
    expect(shown()).toContain('patterns-panel-stub');
  });

  it('um endereço que não existe abre no tempo', async () => {
    route.query = { tab: 'xyz' };
    await open();
    expect(wrapper.find('.tabs [aria-pressed="true"]').text()).toBe('Tempo');
  });

  it('um padrão guardado como técnica atualiza a lista de técnicas', async () => {
    route.query = { tab: 'me' };
    await open();
    wrapper.findComponent({ name: 'PatternsPanel' }).vm.$emit('kept');
    await nextTick();
    expect(wrapper.find('techniques-section-stub').attributes('refresh')).toBe('1');
  });

  it('no celular as visões vêm na página, sem a sala pintada', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      await open();
      expect(wrapper.find('.stage').exists()).toBe(false);
      expect(views()).toHaveLength(6);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Onde eu mais erro a previsão?', () => {
  const row = {
    tag: 'escrita',
    sampleSize: 3,
    avgEstimatedMinutes: 25,
    avgActualMinutes: 35,
    suggestedMultiplier: 1.4,
    appliedMultiplier: null,
  };
  const open = async (view: unknown) => {
    http.get.mockImplementation(() => ok(view));
    wrapper = mount(BiasPanel);
    await flushPromises();
  };
  const bias = { minSamples: 3, categories: [row], learnedPreferences: { tagMultipliers: {} } };

  it('aplica a correção, mostra o que vale e volta atrás', async () => {
    http.post.mockImplementation(() => ok({ tagMultipliers: { escrita: 1.4 } }));
    http.remove.mockImplementation(() => ok({ tagMultipliers: {} }));
    await open(bias);
    expect(wrapper.text()).toContain('Previsto 25 min · real 35 min');
    await click('Aplicar ×1,4');
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/learned-preferences\/apply$/), {
      tag: 'escrita',
      multiplier: 1.4,
    });
    expect(button('✓ Aplicado').attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Valendo agora: #escrita ×1,4.');
    expect(settings.fetchSettings).toHaveBeenCalledTimes(1);
    await click('Zerar o que foi aprendido');
    expect(button('Aplicar ×1,4')).toBeDefined();
    expect(wrapper.text()).not.toContain('Valendo agora');
  });

  it('se não guardar, avisa e nada muda', async () => {
    http.post.mockImplementation(broken);
    await open(bias);
    await click('Aplicar ×1,4');
    expect(wrapper.text()).toContain('Não foi possível guardar agora');
    expect(button('Aplicar ×1,4')).toBeDefined();
  });

  it('sem tarefas que bastem, diz quantas faltam para a conta existir', async () => {
    await open({ ...bias, categories: [] });
    expect(wrapper.find('.evo-unknown').text()).toContain('Com 3 tarefas');
  });
});

describe('Que tarefas estão fora da medida?', () => {
  const item = { taskId: 't1', name: 'TCC', reason: 'Muito difícil', suggestion: 'Divida em partes' };
  afterEach(() => {
    settings.mutedSuggestions = [];
  });

  it('lista os dois lados, e sem nenhuma diz que está tudo bem', async () => {
    http.get.mockImplementation(() => ok({ anxious: [item], bored: [] }));
    wrapper = mount(FlowPanel);
    await flushPromises();
    expect(wrapper.findAll('.card')).toHaveLength(1);
    expect(wrapper.text()).toContain('Divida em partes');
    wrapper.unmount();
    http.get.mockImplementation(() => ok({ anxious: [], bored: [] }));
    wrapper = mount(FlowPanel);
    await flushPromises();
    expect(wrapper.text()).toContain('Nenhuma tarefa está difícil');
  });

  it('com a sugestão desligada, o painel não existe', async () => {
    settings.mutedSuggestions = ['task-flow'];
    wrapper = mount(FlowPanel);
    await flushPromises();
    expect(wrapper.find('section').exists()).toBe(false);
  });
});

describe('O que me ajuda a destravar?', () => {
  it('com poucas respostas diz o que falta, e o placar da ajuda continua ali', async () => {
    wrapper = mount(HelpPanel, {
      props: {
        view: { helped: [{ id: 'split', count: 2 }], needs: { minAnswers: 6 } } as never,
        state: 'ready',
        period: 12,
      },
      global: { stubs: { StartScoreSection: true } },
    });
    expect(wrapper.find('.evo-unknown').text()).toContain('Você já deu 2 respostas');
    expect(wrapper.find('start-score-section-stub').exists()).toBe(true);
    await wrapper.setProps({
      view: { helped: [{ id: 'split', count: 7 }], needs: { minAnswers: 6 } } as never,
    });
    expect(wrapper.text()).toContain('Últimas 12 semanas');
  });
});

describe('linha do tempo', () => {
  it('mostra o que ficou pronto, e uma falha oferece tentar de novo', async () => {
    wrapper = mount(TimelinePanel);
    await flushPromises();
    http.get.mockImplementation(() =>
      ok({
        timeline: [
          { id: '1', title: 'Vogais', subtitle: 'Chinês', occurredAt: '2026-12-18T12:00:00.000Z' },
        ],
      }),
    );
    await click('Tentar de novo');
    expect(wrapper.find('li').text()).toContain('18/12');
    expect(wrapper.find('li').text()).toContain('Vogais');
  });
});
