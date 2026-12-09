import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import {
  diffTitle,
  safeSources,
  splitChoices,
  type PlanDiffView,
} from '~/features/projects/composables/usePlanReview';
import {
  resultError,
  resultPayload,
  type ResultDraft,
} from '~/features/projects/composables/useProjectResults';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => ({
    get: () => api.get(url),
    post: (body?: unknown) => api.post(url, body),
    remove: () => api.remove(url),
  }),
}));

import ResultDialog from '~/features/projects/components/dialogs/ResultDialog.vue';
import NormsChecklistDialog from '~/features/projects/components/dialogs/NormsChecklistDialog.vue';
import PlanReviewDialog from '~/features/projects/components/dialogs/PlanReviewDialog.vue';

const draft = (over: Partial<ResultDraft> = {}): ResultDraft => ({
  kind: 'simulado',
  title: 'Simulado 1',
  scorePct: 45,
  date: '2026-12-01',
  topics: [],
  note: '',
  ...over,
});

describe('resultado: validação e envio', () => {
  it('pede nome e nota de 0 a 100', () => {
    expect(resultError(draft({ title: '  ' }))).toContain('nome');
    expect(resultError(draft({ scorePct: null }))).toContain('0 a 100');
    expect(resultError(draft({ scorePct: 101 }))).toContain('0 a 100');
    expect(resultError(draft())).toBe('');
  });

  it('tópico só vale com nome e nota juntos', () => {
    expect(resultError(draft({ topics: [{ name: 'Lógica', scorePct: null }] }))).toContain(
      'nome e a nota',
    );
    expect(resultError(draft({ topics: [{ name: '', scorePct: 30 }] }))).toContain('nome e a nota');
    expect(resultError(draft({ topics: [{ name: 'Lógica', scorePct: 140 }] }))).toContain('0 a 100');
    expect(resultError(draft({ topics: [{ name: '', scorePct: null }] }))).toBe('');
  });

  it('o corpo enviado sai limpo: sem tópico vazio, textos aparados', () => {
    expect(
      resultPayload(
        draft({
          title: ' Simulado 1 ',
          note: ' difícil ',
          topics: [
            { name: ' Lógica ', scorePct: 20 },
            { name: '', scorePct: null },
          ],
        }),
      ),
    ).toEqual({
      kind: 'simulado',
      title: 'Simulado 1',
      scorePct: 45,
      date: '2026-12-01',
      topics: [{ name: 'Lógica', scorePct: 20 }],
      note: 'difícil',
    });
  });
});

describe('revisão: textos e escolhas', () => {
  const base = { id: 'd1', reason: 'r', evidence: 'e', decision: 'pending' } as const;

  it('descreve cada tipo de mudança', () => {
    const t = (d: Partial<PlanDiffView>) =>
      diffTitle({ ...base, action: 'resize', ...d } as PlanDiffView);
    expect(t({ packageName: 'Fund > Lógica', fromHours: 20, hours: 32 })).toBe(
      'Fund > Lógica: de 20h para 32h',
    );
    expect(t({ action: 'add', name: 'Jogos', hours: 20, parentName: 'Fund' })).toBe(
      'Jogos (20h), em "Fund"',
    );
    expect(t({ action: 'remove', packageName: 'Fund > Lógica' })).toBe('Tirar Fund > Lógica');
    expect(t({ action: 'reorder', packageName: 'Fund > Lógica', position: 1 })).toBe(
      'Fund > Lógica: passar para a posição 1',
    );
  });

  it('separa aceitas e recusadas; sem escolha, fica pendente', () => {
    expect(splitChoices({ d1: 'accept', d2: 'reject', d3: undefined })).toEqual({
      accepted: ['d1'],
      rejected: ['d2'],
    });
  });
});

const Dialog = defineComponent({
  props: ['modelValue'],
  setup:
    (props, { slots }) =>
    () =>
      props.modelValue ? h('div', slots.default?.()) : null,
});
const Plain = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('div', slots.default?.()),
});
const Btn = defineComponent({
  props: ['disabled', 'loading'],
  setup:
    (props, { slots, attrs }) =>
    () =>
      h('button', { ...attrs, disabled: !!props.disabled }, slots.default?.()),
});
const stubs = {
  'v-dialog': Dialog,
  'v-card': Plain,
  'v-card-title': Plain,
  'v-card-text': Plain,
  'v-card-actions': Plain,
  'v-spacer': Plain,
  'v-progress-circular': Plain,
  'v-btn': Btn,
};

describe('ResultDialog', () => {
  beforeEach(() => {
    api.get.mockReset().mockResolvedValue({ data: [] });
    api.post.mockReset().mockResolvedValue({ data: {} });
  });

  it('não envia com nota inválida e mostra o aviso', async () => {
    const wrapper = mount(ResultDialog, {
      props: { projectId: 'p1', modelValue: true },
      global: { stubs },
    });
    await flushPromises();
    await wrapper.find('#result-title').setValue('Simulado 1');
    await wrapper.find('.result-save').trigger('click');
    await flushPromises();
    expect(api.post).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('0 a 100');
  });

  it('envia o resultado com os tópicos e recarrega a lista', async () => {
    const wrapper = mount(ResultDialog, {
      props: { projectId: 'p1', modelValue: true },
      global: { stubs },
    });
    await flushPromises();
    await wrapper.find('#result-title').setValue('Simulado 1');
    await wrapper.find('#result-score').setValue('45');
    await wrapper.find('[data-testid="topic-add"]').trigger('click');
    const name = wrapper.findAll('[data-testid="topic-row"] input')[0]!;
    const score = wrapper.findAll('[data-testid="topic-row"] input')[1]!;
    await name.setValue('Lógica');
    await score.setValue('20');
    await wrapper.find('.result-save').trigger('click');
    await flushPromises();

    expect(api.post).toHaveBeenCalledTimes(1);
    const [url, body] = api.post.mock.calls[0]!;
    expect(url).toBe('/projects/p1/results');
    expect(body).toMatchObject({
      kind: 'simulado',
      title: 'Simulado 1',
      scorePct: 45,
      topics: [{ name: 'Lógica', scorePct: 20 }],
    });
    // recarregou a lista (abertura + depois de salvar)
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('lista os resultados e apaga um', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          _id: 'r1',
          kind: 'simulado',
          title: 'Simulado 1',
          scorePct: 45,
          date: '2026-12-01T12:00:00.000Z',
          topics: [],
        },
      ],
    });
    api.remove.mockResolvedValue({ data: null });
    const wrapper = mount(ResultDialog, {
      props: { projectId: 'p1', modelValue: true },
      global: { stubs },
    });
    await flushPromises();
    expect(wrapper.findAll('[data-testid="result-item"]')).toHaveLength(1);
    await wrapper.find('[data-testid="result-item"] button').trigger('click');
    await flushPromises();
    expect(api.remove).toHaveBeenCalledWith('/projects/p1/results/r1');
    expect(wrapper.findAll('[data-testid="result-item"]')).toHaveLength(0);
  });
});

describe('PlanReviewDialog', () => {
  const review = {
    _id: 'rv1',
    summary: 'Atrasado em lógica.',
    diffs: [
      {
        id: 'd1',
        action: 'resize',
        packageName: 'Fund > Lógica',
        fromHours: 20,
        hours: 32,
        reason: 'foi mal',
        evidence: 'Simulado 1: 20%',
        decision: 'pending',
      },
      {
        id: 'd2',
        action: 'remove',
        packageName: 'Fund > Busca',
        reason: 'domina',
        evidence: 'Simulado: 90%',
        decision: 'pending',
      },
    ],
  };

  beforeEach(() => {
    api.get.mockReset().mockResolvedValue({ data: null });
    api.post.mockReset();
  });

  const open = async () => {
    const wrapper = mount(PlanReviewDialog, {
      props: { projectId: 'p1', modelValue: true },
      global: { stubs },
    });
    await flushPromises();
    return wrapper;
  };

  it('abre pedindo para analisar; ao analisar, mostra o resumo e cada mudança com motivo e evidência', async () => {
    api.post.mockResolvedValueOnce({ data: review });
    const wrapper = await open();
    expect(wrapper.find('[data-testid="review-start"]').exists()).toBe(true);

    await wrapper.find('[data-testid="review-start"]').trigger('click');
    await flushPromises();

    expect(api.post.mock.calls[0]![0]).toBe('/projects/p1/plan-review');
    expect(wrapper.find('[data-testid="review-summary"]').text()).toContain('Atrasado em lógica');
    const cards = wrapper.findAll('[data-testid="diff-card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]!.text()).toContain('de 20h para 32h');
    expect(cards[0]!.text()).toContain('Simulado 1: 20%');
  });

  it('retoma a revisão que ficou pendente ao abrir', async () => {
    api.get.mockResolvedValue({ data: review });
    const wrapper = await open();
    expect(wrapper.findAll('[data-testid="diff-card"]')).toHaveLength(2);
    expect(wrapper.find('[data-testid="review-start"]').exists()).toBe(false);
  });

  it('aplicar manda aceitas e recusadas; sem decisão, o botão fica desligado', async () => {
    api.get.mockResolvedValue({ data: review });
    api.post.mockResolvedValueOnce({
      data: {
        applied: ['d1'],
        skipped: [],
        review: {
          ...review,
          diffs: review.diffs.map((d) => ({ ...d, decision: d.id === 'd1' ? 'accepted' : 'rejected' })),
        },
      },
    });
    const wrapper = await open();
    const apply = () => wrapper.find('[data-testid="review-apply"]');
    expect(apply().attributes('disabled')).toBeDefined();

    const cards = wrapper.findAll('[data-testid="diff-card"]');
    await cards[0]!.find('[data-testid="diff-accept"]').trigger('click');
    await cards[1]!.find('[data-testid="diff-reject"]').trigger('click');
    expect(apply().text()).toContain('(2)');
    await apply().trigger('click');
    await flushPromises();

    expect(api.post).toHaveBeenCalledWith('/projects/p1/plan-review/rv1/decide', {
      accepted: ['d1'],
      rejected: ['d2'],
    });
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([false]);
  });

  it('clicar de novo na mesma escolha desfaz', async () => {
    api.get.mockResolvedValue({ data: review });
    const wrapper = await open();
    const accept = wrapper.findAll('[data-testid="diff-accept"]')[0]!;
    await accept.trigger('click');
    await accept.trigger('click');
    expect(wrapper.find('[data-testid="review-apply"]').attributes('disabled')).toBeDefined();
  });

  it('mostra o erro do servidor, como o limite diário', async () => {
    api.post.mockResolvedValueOnce({
      data: null,
      error: { serverMessage: 'Limite de 3 revisões por dia neste projeto.' },
    });
    const wrapper = await open();
    await wrapper.find('[data-testid="review-start"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Limite de 3 revisões por dia');
  });

  it('sem mudanças, diz que nada é necessário', async () => {
    api.post.mockResolvedValueOnce({ data: { _id: 'rv2', summary: 'Tudo certo.', diffs: [] } });
    const wrapper = await open();
    await wrapper.find('[data-testid="review-start"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="review-empty"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="review-apply"]').exists()).toBe(false);
  });

  it('pesquisar o melhor método chama a rota própria e mostra o método com as fontes', async () => {
    api.post.mockResolvedValueOnce({
      data: {
        ...review,
        kind: 'method',
        method: 'Prática espaçada primeiro.',
        sources: [
          { title: 'exemplo.com', url: 'https://exemplo.com/a' },
          { title: 'ruim', url: 'javascript:alert(1)' },
        ],
      },
    });
    const wrapper = await open();
    await wrapper.find('[data-testid="review-research"]').trigger('click');
    await flushPromises();
    expect(api.post.mock.calls[0]![0]).toBe('/projects/p1/method-research');
    expect(wrapper.find('[data-testid="review-method"]').text()).toContain('Prática espaçada');
    const links = wrapper.findAll('[data-testid="review-method"] a');
    expect(links).toHaveLength(1);
    expect(links[0]!.attributes('href')).toBe('https://exemplo.com/a');
    expect(wrapper.findAll('[data-testid="diff-card"]')).toHaveLength(2);
  });

  it('o limite diário da pesquisa aparece como aviso', async () => {
    api.post.mockResolvedValueOnce({
      data: null,
      error: { serverMessage: 'Limite de 1 pesquisa de método por dia neste projeto. Tente amanhã.' },
    });
    const wrapper = await open();
    await wrapper.find('[data-testid="review-research"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Limite de 1 pesquisa');
  });
});

describe('safeSources', () => {
  it('só deixa passar links http e https', () => {
    expect(
      safeSources([
        { title: 'a', url: 'https://a.com' },
        { title: 'b', url: 'http://b.com' },
        { title: 'c', url: 'data:text/html,x' },
      ]).map((s) => s.title),
    ).toEqual(['a', 'b']);
    expect(safeSources(undefined)).toEqual([]);
  });
});

describe('NormsChecklistDialog', () => {
  const found = {
    method: '**Visto X**: pedir com 60 dias.',
    sources: [
      { title: 'gov.cn', url: 'https://gov.cn' },
      { title: 'ruim', url: 'javascript:alert(1)' },
    ],
    cached: false,
    items: [{ item: 'Pedir o visto X', detail: '60 dias antes' }, { item: 'Renovar o passaporte' }],
  };
  const open = async () => {
    const wrapper = mount(NormsChecklistDialog, {
      props: { projectId: 'p1', modelValue: true },
      global: { stubs },
    });
    await flushPromises();
    return wrapper;
  };
  beforeEach(() => api.post.mockReset());

  it('pesquisa, mostra os itens marcados e cria a tarefa só com os que ficaram marcados', async () => {
    api.post.mockResolvedValueOnce({ data: found }).mockResolvedValueOnce({ data: { taskId: 't1' } });
    const wrapper = await open();
    await wrapper.find('[data-testid="norms-start"]').trigger('click');
    await flushPromises();
    expect(api.post.mock.calls[0]![0]).toBe('/projects/p1/norms-research');

    const boxes = wrapper.findAll('[data-testid="norms-item"]');
    expect(boxes).toHaveLength(2);
    expect(wrapper.find('[data-testid="norms-create"]').text()).toContain('2 item');
    await boxes[1]!.setValue(false);
    expect(wrapper.find('[data-testid="norms-create"]').text()).toContain('1 item');
    expect(wrapper.findAll('details a')).toHaveLength(1);

    await wrapper.find('[data-testid="norms-create"]').trigger('click');
    await flushPromises();
    expect(api.post.mock.calls[1]).toEqual(['/projects/p1/norms-tasks', { items: ['Pedir o visto X'] }]);
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([false]);
  });

  it('sem itens relevantes, avisa e não oferece criar tarefa', async () => {
    api.post.mockResolvedValueOnce({ data: { ...found, items: [] } });
    const wrapper = await open();
    await wrapper.find('[data-testid="norms-start"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="norms-empty"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="norms-create"]').exists()).toBe(false);
  });

  it('o limite diário aparece como aviso', async () => {
    api.post.mockResolvedValueOnce({
      data: null,
      error: { serverMessage: 'Limite de 1 pesquisa de método por dia neste projeto. Tente amanhã.' },
    });
    const wrapper = await open();
    await wrapper.find('[data-testid="norms-start"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="norms-error"]').text()).toContain('Limite de 1 pesquisa');
  });
});
