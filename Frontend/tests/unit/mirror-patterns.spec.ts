// Padrões do Espelho (Fase 15B, Fatia 3).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
  }),
}));
vi.mock('~/composables/useSettings', () => ({
  useSettings: () => ({ effective: ref({ monitoringEnabled: false }) }),
}));

import PatternsPanel from '~/features/mirror/components/PatternsPanel.vue';
import {
  helpedText,
  patternBasis,
  patternTitle,
  type PatternView,
} from '~/features/mirror/utils/patterns';

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const pattern = (extra: Partial<PatternView> = {}): PatternView => ({
  key: 'fatigue@period:3',
  topic: 'fatigue',
  context: { type: 'period', value: '3' },
  count: 4,
  total: 5,
  rule: 'Se meu check-in vier baixo, então escolho uma tarefa leve.',
  ruleActive: false,
  ...extra,
});
const view = (patterns: PatternView[], extra: object = {}) => ({
  windowDays: 30,
  minCount: 4,
  conversations: 5,
  patterns,
  helped: [],
  ...extra,
});
const open = async (data: unknown) => {
  http.get.mockImplementation(() => ok(data));
  const wrapper = mount(PatternsPanel, {
    global: { stubs: { TechniquesSection: true, PortraitSection: true } },
  });
  await flushPromises();
  return wrapper;
};
const press = async (wrapper: Awaited<ReturnType<typeof open>>, text: string) => {
  await wrapper
    .findAll('button')
    .find((b) => b.text() === text)!
    .trigger('click');
  await flushPromises();
};

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
  http.post.mockImplementation(() => ok({}));
});

describe('textos dos padrões', () => {
  it('diz a situação e em quantas vezes se baseia', () => {
    expect(patternTitle(pattern())).toBe('“Cansaço” aparece mais à noite');
    expect(patternBasis(pattern())).toBe('4 de 5 conversas nessa situação');
    const postponed = pattern({ topic: 'postponed', context: { type: 'vague', value: null } });
    expect(patternTitle(postponed)).toBe('“Adiar” aparece mais em tarefas sem uma definição clara');
    expect(patternBasis(postponed)).toBe('4 adiamentos em 5 momentos parecidos');
    const any = pattern({ context: { type: 'any', value: null } });
    expect(patternTitle(any)).toBe('“Cansaço” se repete em situações variadas');
  });

  it('não mostra o id de um projeto', () => {
    const project = pattern({ context: { type: 'tag', value: 'project:6b2b29415cd5' } });
    expect(patternTitle(project)).toBe('“Cansaço” aparece mais num mesmo projeto');
  });

  it('lista o que ajudou, com a contagem', () => {
    expect(helpedText([{ way: 'silence', count: 3 }])).toBe('Silenciar avisos (3)');
  });
});

describe('PatternsPanel', () => {
  it('sem padrão, diz o que falta em vez de mostrar um número', async () => {
    expect((await open(view([]))).text()).toContain('Ainda não há um padrão');
  });

  it('a regra só nasce com o toque de quem usa', async () => {
    const wrapper = await open(view([pattern()]));
    expect(http.post).not.toHaveBeenCalled();
    http.get.mockImplementation(() => ok(view([pattern({ ruleActive: true })])));
    await press(wrapper, 'Usar esta regra');
    expect(http.post).toHaveBeenCalledWith('/mirror/patterns/rule', { key: 'fatigue@period:3' });
    expect(wrapper.text()).toContain('Regra ativa');
    expect(wrapper.text()).toContain('O monitoramento está desligado');
  });

  it('guardar como técnica avisa a lista de técnicas', async () => {
    const wrapper = await open(view([pattern({ ruleActive: true })]));
    await press(wrapper, 'Guardar como técnica');
    expect(http.post).toHaveBeenCalledWith('/mirror/patterns/technique', { key: 'fatigue@period:3' });
    expect(wrapper.find('techniques-section-stub').attributes('refresh')).toBe('1');
  });

  it('deixar pra lá tira o padrão da lista; no erro, avisa e mantém', async () => {
    const wrapper = await open(view([pattern()]));
    http.post.mockImplementation(() => Promise.resolve({ data: null, error: { status: 500 } }));
    await press(wrapper, 'Deixar pra lá');
    expect(wrapper.text()).toContain('Não foi possível guardar');
    expect(wrapper.findAll('.card')).toHaveLength(1);
    http.post.mockImplementation(() => ok({}));
    http.get.mockImplementation(() => ok(view([])));
    await press(wrapper, 'Deixar pra lá');
    expect(http.post).toHaveBeenLastCalledWith('/mirror/patterns/dismiss', {
      key: 'fatigue@period:3',
    });
    expect(wrapper.findAll('.card')).toHaveLength(0);
  });
});
