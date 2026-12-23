// A conversa curta no "Encerrar o dia" (Fase 15B, Fatia 2).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
  }),
}));

import DebriefBlock from '~/features/mirror/components/DebriefBlock.vue';
import { optionsFor, reasonText, type Conversation } from '~/features/mirror/utils/debrief';

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const conversation = (extra: Partial<Conversation> = {}): Conversation => ({
  day: '2026-12-23',
  deviation: { time: 'over', postponed: false },
  questions: ['bottleneck', 'estimate', 'fix'],
  story: {
    task: { id: 't1', name: 'Escrever o relatório' },
    createdAt: null,
    startedAt: null,
    concludedAt: null,
    plannedMinutes: 50,
    minutes: 130,
    sessions: 3,
    days: 2,
    interruptions: 0,
    stopped: 0,
    pauses: { count: 0, minutes: 0 },
    postponeCount: 4,
    postpones: [],
  },
  ...extra,
});
const open = async (found: Conversation | null = conversation()) => {
  http.get.mockImplementation(() => ok({ conversation: found }));
  const wrapper = mount(DebriefBlock, { props: { day: '2026-12-23' } });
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
const sent = () => http.post.mock.calls.map(([, body]) => body);

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
  http.post.mockImplementation(() => ok({ saved: true }));
});

describe('textos da conversa', () => {
  it('diz só os números que chamaram a atenção', () => {
    expect(reasonText(conversation())).toBe('Ela levou 2 h 10 min, com 50 min no plano.');
    expect(reasonText(conversation({ deviation: { time: null, postponed: true } }))).toBe(
      'Ela mudou de data 4 vezes.',
    );
  });

  it('para ansiedade, a correção é uma das três intervenções guiadas', () => {
    const ids = (answers: object) =>
      optionsFor('fix', conversation(), answers).map((option) => option.id);
    expect(ids({ bottleneck: 'avoidance' })).toEqual(['tiny-step', 'preview', 'woop']);
    expect(ids({})).toHaveLength(9);
  });

  it('as opções da estimativa mudam quando sobrou tempo', () => {
    const under = conversation({ deviation: { time: 'under', postponed: false } });
    expect(optionsFor('estimate', under, {}).map((option) => option.id)).toEqual([
      'easier',
      'already-started',
      'one-off',
    ]);
  });
});

describe('DebriefBlock', () => {
  it('sem conversa ou com erro, não ocupa lugar', async () => {
    expect((await open(null)).find('section').exists()).toBe(false);
    http.get.mockImplementation(() => Promise.resolve({ data: null, error: { status: 500 } }));
    const wrapper = mount(DebriefBlock, { props: { day: '2026-12-23' } });
    await flushPromises();
    expect(wrapper.find('section').exists()).toBe(false);
  });

  it('uma pergunta por vez; "não sei" segue sem resposta; guarda no fim', async () => {
    const wrapper = await open();
    await press(wrapper, 'Era grande demais');
    expect(http.post).not.toHaveBeenCalled();
    await press(wrapper, 'Não sei, próxima');
    await press(wrapper, 'Dividir em passos menores');
    expect(sent()).toEqual([{ day: '2026-12-23', taskId: 't1', bottleneck: 'too-big', fix: 'split' }]);
    expect(wrapper.text()).toContain('Guardado');
    wrapper.unmount();
    expect(http.post).toHaveBeenCalledTimes(1);
  });

  it('"Hoje não" pula e some', async () => {
    const wrapper = await open();
    await press(wrapper, 'Hoje não');
    expect(sent()).toEqual([{ day: '2026-12-23', taskId: 't1' }]);
    expect(wrapper.find('section').exists()).toBe(false);
  });

  it('fechar o painel no meio guarda o que já foi respondido; sem resposta, não guarda nada', async () => {
    (await open()).unmount();
    expect(http.post).not.toHaveBeenCalled();
    const wrapper = await open();
    await press(wrapper, 'Cansaço');
    wrapper.unmount();
    expect(sent()).toEqual([{ day: '2026-12-23', taskId: 't1', bottleneck: 'fatigue' }]);
  });

  it('uma tarefa concluída com o painel aberto busca de novo, sem tirar quem está respondendo', async () => {
    const wrapper = await open(null);
    http.get.mockImplementation(() => ok({ conversation: conversation() }));
    await wrapper.setProps({ refresh: 1 });
    await flushPromises();
    expect(wrapper.text()).toContain('Escrever o relatório');
    await press(wrapper, 'Cansaço');
    http.get.mockImplementation(() => ok({ conversation: null }));
    await wrapper.setProps({ refresh: 2 });
    await flushPromises();
    expect(wrapper.text()).toContain('O que enganou a estimativa?');
  });
});
