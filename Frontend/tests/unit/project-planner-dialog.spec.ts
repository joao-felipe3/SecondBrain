import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import ProjectPlannerDialog from '~/features/projects/components/dialogs/ProjectPlannerDialog.vue';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';

// ---------- API de mentira, compartilhada com o `useNuxtApp` que o componente chama várias vezes ----------
const api = vi.hoisted(() => ({ post: vi.fn() }));
// o planejador chama o cliente HTTP único; aqui ele cai na API de mentira (`api.post`)
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: async (url: string, opts: { body?: unknown }) => (await api.post(url, opts.body))?.data,
}));

type Handler = (body: any) => any;
let routes: Record<string, Handler> = {};
const calls = (suffix: string) => api.post.mock.calls.filter(([url]) => String(url).endsWith(suffix));

// ---------- componentes do Vuetify, simplificados ----------
const passthrough = (tag: string) =>
  defineComponent({
    setup:
      (_p, { slots }) =>
      () =>
        h(tag, slots.default?.()),
  });
const Btn = defineComponent({
  props: ['disabled', 'loading', 'icon', 'variant', 'color', 'size', 'prependIcon'],
  setup:
    (props, { slots }) =>
    () =>
      h(
        'button',
        { disabled: !!props.disabled, 'data-loading': props.loading ? 'true' : undefined },
        slots.default?.(),
      ),
});
const Alert = defineComponent({
  props: { type: String, closable: Boolean, variant: String, density: String },
  emits: ['click:close'],
  setup:
    (props, { slots, emit }) =>
    () =>
      h('div', { class: 'alert', 'data-type': props.type }, [
        h('div', { class: 'alert-body' }, slots.default?.()),
        props.closable
          ? h('button', { class: 'alert-close', onClick: () => emit('click:close') }, 'x')
          : null,
      ]),
});
const Textarea = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (props, { emit }) =>
    () =>
      h('textarea', {
        value: props.modelValue,
        onInput: (e: Event) => emit('update:modelValue', (e.target as HTMLTextAreaElement).value),
      }),
});
const stubs = {
  VDialog: passthrough('div'),
  VCard: passthrough('div'),
  VCardTitle: passthrough('div'),
  VCardText: passthrough('div'),
  VCardActions: passthrough('div'),
  VChip: passthrough('span'),
  VIcon: passthrough('i'),
  VSpacer: passthrough('span'),
  VDivider: passthrough('hr'),
  VProgressLinear: passthrough('div'),
  VProgressCircular: passthrough('div'),
  VBtn: Btn,
  VAlert: Alert,
  VTextarea: Textarea,
};

// ---------- respostas do servidor ----------
const QUESTIONS = ['Qual é a meta?', 'Quanto tempo você tem?', 'O que pode atrapalhar?'];
const SMART = {
  specific: 'Passar no HSK 4',
  measurable: '180 de 300 no simulado',
  achievable: 'Com 5h por semana',
  relevant: 'Estudar na China',
  temporal: 'Até 2028',
  summary: 'Resumo do plano',
  risks: ['Cansaço', 'Falta de tempo'],
  weeklyHours: 5,
};
const leaf = (name: string, hours: number) => ({ name, level: 3, estimatedHours: hours });
const WBS = [
  {
    name: 'Pacote A',
    description: 'Base do estudo',
    level: 1,
    estimatedHours: 0,
    children: [
      {
        name: 'Entrega 1',
        level: 2,
        estimatedHours: 0,
        children: [leaf('Item curto', 20), leaf('Item longo', 90)],
      },
    ],
  },
  { name: 'Pacote B', level: 1, estimatedHours: 40 },
];
const OVER_BUDGET = {
  budgetHours: 100,
  totalLeafHours: 150,
  overBudget: true,
  deltaHours: 50,
  utilizationPct: 150,
};

function defaultRoutes(): Record<string, Handler> {
  return {
    '/materials': () => ({ data: [] }),
    '/plan-with-ai': () => ({ data: { questions: QUESTIONS, conversationId: 'c1' } }),
    '/refine-objective': () => ({ data: { smart: { ...SMART } } }),
    '/generate-wbs': () => ({
      data: { nodes: WBS, validation: { valid: true, violations: [] }, budgetValidation: null },
    }),
    '/wbs/validate': () => ({ data: { valid: true, violations: [] } }),
    '/save-wbs': () => ({ data: {} }),
    '/generate-waves': () => ({ data: {} }),
    '/wbs/resolve-budget': () => ({ data: {} }),
    '/suggest-answer': () => ({ data: { suggestedAnswer: 'Resposta sugerida pela IA' } }),
  };
}

let wrapper: VueWrapper | null = null;

function mountDialog(props: Record<string, unknown> = {}) {
  wrapper = mount(ProjectPlannerDialog, {
    props: {
      modelValue: false,
      projectId: 'p1',
      projectName: 'Chinês',
      projectDescription: 'Aprender mandarim',
      ...props,
    },
    global: { components: stubs },
  });
  return wrapper;
}

/** Abre no passo dos materiais, sem seguir. */
async function openAtMaterials(w: VueWrapper) {
  await w.setProps({ modelValue: true });
  await flushPromises();
}

/** Abre e segue sem materiais: é aí que as perguntas são pedidas. */
async function openDialog(w: VueWrapper) {
  await openAtMaterials(w);
  await w.find('[data-testid="materials-continue"]').trigger('click');
  await flushPromises();
}

const button = (w: VueWrapper, text: string) => {
  const found = w.findAll('button').find((b) => b.text().replace(/\s+/g, ' ').includes(text));
  if (!found) throw new Error(`botão "${text}" não encontrado`);
  return found;
};
const hasButton = (w: VueWrapper, text: string) =>
  w.findAll('button').some((b) => b.text().includes(text));
const alerts = (w: VueWrapper) =>
  w.findAll('.alert').map((a) => `${a.attributes('data-type')}: ${a.find('.alert-body').text()}`);
const type = async (w: VueWrapper, text: string) => w.find('textarea').setValue(text);

/** abre, responde as 3 perguntas e gera o SMART */
async function reachSmart(w: VueWrapper) {
  await openDialog(w);
  for (const [i, answer] of ['a1', 'a2', 'a3'].entries()) {
    await type(w, answer);
    await button(w, i < 2 ? 'Próxima' : 'Gerar Objetivo SMART').trigger('click');
    await flushPromises();
  }
}

/** vai até a WBS */
async function reachWbs(w: VueWrapper) {
  await reachSmart(w);
  await button(w, 'Gerar WBS').trigger('click');
  await flushPromises();
}

beforeEach(() => {
  routes = defaultRoutes();
  api.post.mockReset().mockImplementation(async (url: string, body: unknown) => {
    const route = Object.keys(routes).find((suffix) => url.endsWith(suffix));
    if (!route) throw new Error(`rota inesperada: ${url}`);
    const result = routes[route]!(body);
    if (result instanceof Error) throw result;
    return result;
  });
  clearNotices();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.restoreAllMocks();
});

describe('ProjectPlannerDialog: materiais (antes das perguntas)', () => {
  it('ao abrir, mostra o envio de materiais e ainda não pede as perguntas', async () => {
    const w = mountDialog();
    await openAtMaterials(w);

    expect(w.find('[data-testid="materials-step"]').exists()).toBe(true);
    expect(w.find('[data-testid="materials-panel"]').exists()).toBe(true);
    expect(w.text()).toContain('Materiais');
    expect(calls('/plan-with-ai')).toHaveLength(0);
  });

  it('"Continuar" pede as perguntas e esconde o passo dos materiais', async () => {
    const w = mountDialog();
    await openAtMaterials(w);
    await w.find('[data-testid="materials-continue"]').trigger('click');
    await flushPromises();

    expect(calls('/plan-with-ai')).toHaveLength(1);
    expect(w.find('[data-testid="materials-step"]').exists()).toBe(false);
    expect(w.text()).toContain('1. Qual é a meta?');
  });

  it('"Cancelar" no passo dos materiais fecha sem pedir perguntas', async () => {
    const w = mountDialog();
    await openAtMaterials(w);
    await button(w, 'Cancelar').trigger('click');
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);
    expect(calls('/plan-with-ai')).toHaveLength(0);
  });
});

describe('ProjectPlannerDialog: selo dos materiais usados', () => {
  const used = {
    sources: [{ material: 'aula.pdf', kind: 'aula', page: 3 }],
    topics: [{ name: 'Busca em largura', count: 3 }],
  };

  it('nas perguntas mostra em que arquivos e tópicos a IA se baseou', async () => {
    routes['/plan-with-ai'] = () => ({
      data: { questions: QUESTIONS, conversationId: 'c1', materialsUsed: used },
    });
    const w = mountDialog();
    await openDialog(w);
    const badge = w.find('[data-testid="materials-used"]');
    expect(badge.attributes('data-used')).toBe('yes');
    expect(badge.text()).toContain('aula.pdf p.3');
    expect(badge.text()).toContain('Busca em largura (3x)');
  });

  it('na WBS mostra a origem dos pacotes e mantém o selo com os materiais usados', async () => {
    const base = routes['/generate-wbs']!({}) as { data: Record<string, unknown> };
    routes['/generate-wbs'] = () => ({ data: { ...base.data, materialsUsed: used } });
    const w = mountDialog();
    await reachWbs(w);
    const badge = w.find('[data-testid="materials-used"]');
    expect(badge.attributes('data-used')).toBe('yes');
    expect(badge.text()).toContain('aula.pdf p.3');
  });

  it('sem materiais no projeto, avisa que nenhum entrou', async () => {
    const w = mountDialog();
    await openDialog(w);
    expect(w.find('[data-testid="materials-used"]').attributes('data-used')).toBe('no');
  });
});

describe('ProjectPlannerDialog: pesquisa do melhor método (antes da WBS)', () => {
  const found = {
    method: 'Imersão e revisão espaçada primeiro.',
    sources: [
      { title: 'exemplo.com', url: 'https://exemplo.com/a' },
      { title: 'ruim', url: 'javascript:alert(1)' },
    ],
    cached: false,
  };

  it('a WBS vai sem pesquisa quando o usuário não pesquisa', async () => {
    const w = mountDialog();
    await reachWbs(w);
    expect(calls('/plan-research')).toHaveLength(0);
    expect(calls('/generate-wbs')[0]![1]).not.toHaveProperty('useResearch');
    expect(w.find('[data-testid="research-used"]').exists()).toBe(false);
  });

  it('pesquisa com o texto do SMART, mostra método e fontes seguras, e a WBS leva useResearch', async () => {
    routes['/plan-research'] = () => ({ data: found });
    const base = routes['/generate-wbs']!({}) as { data: Record<string, unknown> };
    routes['/generate-wbs'] = () => ({
      data: { ...base.data, researchUsed: { sources: [found.sources[0]] } },
    });
    const w = mountDialog();
    await reachSmart(w);
    await w.find('[data-testid="research-run"]').trigger('click');
    await flushPromises();

    expect(calls('/plan-research')[0]![1]).toEqual({
      objective: expect.stringContaining('Passar no HSK 4'),
    });
    expect(w.find('[data-testid="research-text"]').text()).toContain('revisão espaçada');
    const links = w.findAll('[data-testid="research-panel"] a');
    expect(links).toHaveLength(1);
    expect(links[0]!.attributes('href')).toBe('https://exemplo.com/a');

    await button(w, 'Gerar WBS').trigger('click');
    await flushPromises();
    expect(calls('/generate-wbs')[0]![1]).toMatchObject({ useResearch: true });
    expect(w.find('[data-testid="research-used"]').text()).toContain('pesquisa na web');
  });

  it('desmarcar "usar" manda a WBS sem a pesquisa', async () => {
    routes['/plan-research'] = () => ({ data: found });
    const w = mountDialog();
    await reachSmart(w);
    await w.find('[data-testid="research-run"]').trigger('click');
    await flushPromises();
    await w.find('[data-testid="research-use"]').setValue(false);
    await button(w, 'Gerar WBS').trigger('click');
    await flushPromises();
    expect(calls('/generate-wbs')[0]![1]).not.toHaveProperty('useResearch');
  });

  it('se a pesquisa falha, avisa e a WBS continua possível sem ela', async () => {
    routes['/plan-research'] = () => new Error('limite');
    const w = mountDialog();
    await reachSmart(w);
    await w.find('[data-testid="research-run"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="research-error"]').exists()).toBe(true);
    await button(w, 'Gerar WBS').trigger('click');
    await flushPromises();
    expect(calls('/generate-wbs')).toHaveLength(1);
  });
});

describe('ProjectPlannerDialog: perguntas (fase 1)', () => {
  it('ao abrir, pede as perguntas ao servidor com o contexto do projeto e mostra a primeira', async () => {
    const w = mountDialog({ shortTermGoal: 'Aprender o pinyin', longTermGoal: 'Passar no HSK 4' });
    expect(api.post).not.toHaveBeenCalled();

    await openDialog(w);

    expect(calls('/plan-with-ai')).toHaveLength(1);
    expect(calls('/plan-with-ai')[0]![0]).toBe('/projects/p1/plan-with-ai');
    expect(calls('/plan-with-ai')[0]![1]).toEqual({
      projectName: 'Chinês',
      projectDescription: 'Aprender mandarim',
      shortTermGoal: 'Aprender o pinyin',
      midTermGoal: undefined,
      longTermGoal: 'Passar no HSK 4',
    });
    expect(w.text()).toContain('Refinamento (Catchball)');
    expect(w.text()).toContain('Pergunta 1 de 3');
    expect(w.text()).toContain('1. Qual é a meta?');
  });

  it('sem projeto salvo, avisa e não chama a IA', async () => {
    for (const projectId of ['', 'undefined', '  ']) {
      const w = mountDialog({ projectId });
      await openDialog(w);
      expect(api.post).not.toHaveBeenCalled();
      expect(alerts(w)[0]).toBe(
        'error: ❌ Erro: Project ID não definido. Salve o projeto antes de usar o planejador com IA.',
      );
      w.unmount();
    }
  });

  it('se o servidor falha ao gerar as perguntas, avisa e deixa o diálogo sem perguntas', async () => {
    routes['/plan-with-ai'] = () => new Error('fora do ar');
    const w = mountDialog();
    await openDialog(w);

    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'Erro ao gerar perguntas. Tente novamente.',
    ]);
    expect(w.text()).not.toContain('Pergunta 1');
    expect(w.find('[data-loading]').exists()).toBe(false);
  });

  it('só avança com uma resposta escrita, guarda o que foi digitado e volta com a resposta de antes', async () => {
    const w = mountDialog();
    await openDialog(w);

    expect(button(w, 'Próxima').attributes('disabled')).toBeDefined();
    expect(hasButton(w, 'Anterior')).toBe(false);

    await type(w, 'Passar no HSK 4');
    expect(button(w, 'Próxima').attributes('disabled')).toBeUndefined();
    await button(w, 'Próxima').trigger('click');
    await flushPromises();

    expect(w.text()).toContain('Pergunta 2 de 3');
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('');
    expect(hasButton(w, 'Anterior')).toBe(true);

    await button(w, 'Anterior').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Pergunta 1 de 3');
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('Passar no HSK 4');
  });

  it('na última pergunta o botão passa a gerar o objetivo SMART', async () => {
    const w = mountDialog();
    await openDialog(w);
    for (const answer of ['a1', 'a2']) {
      await type(w, answer);
      await button(w, 'Próxima').trigger('click');
      await flushPromises();
    }
    expect(w.text()).toContain('Pergunta 3 de 3');
    expect(hasButton(w, 'Próxima')).toBe(false);
    expect(hasButton(w, 'Gerar Objetivo SMART')).toBe(true);
  });
});

describe('ProjectPlannerDialog: sugestão da IA', () => {
  it('com a resposta vazia, a sugestão entra no campo e aparece o aviso "sugerido pela IA"', async () => {
    const w = mountDialog();
    await openDialog(w);

    await w.find('[data-test="suggest-answer"]').trigger('click');
    await flushPromises();

    expect(calls('/suggest-answer')[0]![0]).toBe('/projects/p1/suggest-answer');
    expect(calls('/suggest-answer')[0]![1]).toMatchObject({
      conversationId: 'c1',
      questionIndex: 0,
      question: 'Qual é a meta?',
      previousAnswers: [],
    });
    expect((calls('/suggest-answer')[0]![1] as any).projectContext).toContain('Nome: Chinês');
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('Resposta sugerida pela IA');
    expect(w.text()).toContain('Sugerido pela IA — edite à vontade');
  });

  it('editar a resposta sugerida tira o aviso', async () => {
    const w = mountDialog();
    await openDialog(w);
    await w.find('[data-test="suggest-answer"]').trigger('click');
    await flushPromises();

    await w.find('textarea').trigger('input');
    expect(w.text()).not.toContain('Sugerido pela IA — edite à vontade');
  });

  it('com texto já escrito, a sugestão não sobrescreve: o usuário escolhe substituir ou descartar', async () => {
    const w = mountDialog();
    await openDialog(w);
    await type(w, 'Minha resposta');

    expect(w.find('[data-test="suggest-answer"]').text()).toBe('Sugerir outra resposta com IA');
    await w.find('[data-test="suggest-answer"]').trigger('click');
    await flushPromises();

    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('Minha resposta');
    expect(w.find('[data-test="pending-suggestion"]').text()).toContain('Resposta sugerida pela IA');

    await button(w, 'Descartar').trigger('click');
    expect(w.find('[data-test="pending-suggestion"]').exists()).toBe(false);

    await w.find('[data-test="suggest-answer"]').trigger('click');
    await flushPromises();
    await button(w, 'Substituir minha resposta').trigger('click');
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('Resposta sugerida pela IA');
    expect(w.find('[data-test="pending-suggestion"]').exists()).toBe(false);
  });

  it('se a IA falha, mostra o aviso amigável e deixa fechar', async () => {
    routes['/suggest-answer'] = () => Object.assign(new Error('x'), { response: { status: 429 } });
    const w = mountDialog();
    await openDialog(w);

    await w.find('[data-test="suggest-answer"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="suggestion-error"]').text()).toContain(
      'O limite de uso da IA foi atingido',
    );

    await w.find('[data-test="suggestion-error"] .alert-close').trigger('click');
    expect(w.find('[data-test="suggestion-error"]').exists()).toBe(false);
  });

  it('trocar de pergunta limpa a sugestão pendente', async () => {
    const w = mountDialog();
    await openDialog(w);
    await type(w, 'a1');
    await w.find('[data-test="suggest-answer"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="pending-suggestion"]').exists()).toBe(true);

    await button(w, 'Próxima').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="pending-suggestion"]').exists()).toBe(false);
  });
});

describe('ProjectPlannerDialog: objetivo SMART (fase 2)', () => {
  it('gera o SMART com as respostas e a conversa, e mostra cada parte', async () => {
    const w = mountDialog();
    await reachSmart(w);

    expect(calls('/refine-objective')[0]![0]).toBe('/projects/p1/refine-objective');
    expect(calls('/refine-objective')[0]![1]).toEqual({
      conversationId: 'c1',
      answers: ['a1', 'a2', 'a3'],
    });
    expect(w.text()).toContain('Objetivo SMART');
    for (const part of [
      'Resumo do plano',
      'Passar no HSK 4',
      '180 de 300 no simulado',
      'Com 5h por semana',
      'Estudar na China',
      'Até 2028',
      '5h por semana',
      'Cansaço',
      'Falta de tempo',
    ]) {
      expect(w.text(), part).toContain(part);
    }
    expect(button(w, 'Gerar WBS').attributes('disabled')).toBeUndefined();
  });

  it('sem horas por semana, avisa e não deixa gerar a WBS', async () => {
    routes['/refine-objective'] = () => ({ data: { smart: { ...SMART, weeklyHours: 0, risks: [] } } });
    const w = mountDialog();
    await reachSmart(w);

    expect(alerts(w)).toContain(
      'error: Informe horas semanais no SMART antes de gerar WBS. Replaneje se necessário.',
    );
    expect(w.text()).toContain('Não informada.');
    expect(button(w, 'Gerar WBS').attributes('disabled')).toBeDefined();
  });

  it('mostra a conta de esforço real × prazo quando o servidor a manda', async () => {
    routes['/refine-objective'] = () => ({
      data: {
        smart: { ...SMART, effort: { likelyHours: 100, minHours: 80, maxHours: 120, basis: 'HSK 4' } },
      },
    });
    const w = mountDialog();
    await reachSmart(w);

    expect(w.text()).toContain('Esforço real × prazo');
    expect(w.text()).toContain('Esforço estimado:');
    expect(w.text()).toContain('5h por semana → ~20 semanas de dedicação');
    expect(w.text()).toContain('Base da estimativa: HSK 4');
  });

  it('se o servidor falha ao gerar o SMART, avisa e continua nas perguntas', async () => {
    routes['/refine-objective'] = () => new Error('fora do ar');
    const w = mountDialog();
    await reachSmart(w);

    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'Erro ao gerar objetivo SMART. Tente novamente.',
    ]);
    expect(w.text()).toContain('Refinamento (Catchball)');
  });

  it('"Salvar SMART" entrega o objetivo ao pai e fecha', async () => {
    const w = mountDialog({ modelValue: true });
    await w.setProps({ modelValue: false });
    await openDialog(w);
    for (const [i, answer] of ['a1', 'a2', 'a3'].entries()) {
      await type(w, answer);
      await button(w, i < 2 ? 'Próxima' : 'Gerar Objetivo SMART').trigger('click');
      await flushPromises();
    }

    await button(w, 'Salvar SMART').trigger('click');
    expect(w.emitted('objective-generated')![0]![0]).toMatchObject({ specific: 'Passar no HSK 4' });
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);
    expect(w.emitted('wbs-generated')).toBeUndefined();
  });
});

describe('ProjectPlannerDialog: WBS (fase 3)', () => {
  it('gera a WBS com o SMART e as horas, e mostra a árvore, as horas e o resumo da regra 8/80', async () => {
    routes['/generate-wbs'] = () => ({
      data: {
        nodes: WBS,
        validation: { valid: false, violations: [{ nodeName: 'Item longo', hours: 90 }] },
        budgetValidation: null,
      },
    });
    const w = mountDialog();
    await reachWbs(w);

    expect(calls('/generate-wbs')[0]![1]).toEqual({
      specific: 'Passar no HSK 4',
      measurable: '180 de 300 no simulado',
      achievable: 'Com 5h por semana',
      relevant: 'Estudar na China',
      temporal: 'Até 2028',
      weeklyHours: 5,
    });
    expect(w.text()).toContain('WBS (Work Breakdown Structure)');
    for (const name of [
      'Pacote A',
      'Base do estudo',
      'Entrega 1',
      'Item curto',
      'Item longo',
      'Pacote B',
    ]) {
      expect(w.text(), name).toContain(name);
    }
    // folhas: Item curto (20), Item longo (90) e Pacote B (40, sem filhos)
    expect(w.text()).toContain('Total de pacotes folha: 3');
    expect(w.text()).toContain('Horas estimadas: 150h');
    expect(w.text()).toContain('1 pacote(s) fora da regra 8/80.');
  });

  it('sem validação no corpo da resposta, pede a validação ao servidor; se ela falha, segue sem', async () => {
    routes['/generate-wbs'] = () => ({ data: { nodes: WBS } });
    const w = mountDialog();
    await reachWbs(w);
    expect(calls('/wbs/validate')).toHaveLength(1);
    expect(calls('/wbs/validate')[0]![1]).toEqual({ nodes: WBS });
    expect(w.text()).toContain('Todos os pacotes de trabalho respeitam a regra 8/80!');
    w.unmount();

    routes['/wbs/validate'] = () => new Error('falhou');
    const w2 = mountDialog();
    await reachWbs(w2);
    expect(w2.text()).toContain('Total de pacotes folha: 3');
    expect(w2.text()).not.toContain('regra 8/80!');
  });

  it('aceita a lista de pacotes em `wbs` ou na própria resposta; uma resposta torta vira erro', async () => {
    routes['/generate-wbs'] = () => ({ data: [{ name: 'Só um', level: 1, estimatedHours: 12 }] });
    const w = mountDialog();
    await reachWbs(w);
    expect(w.text()).toContain('Só um');
    w.unmount();

    routes['/generate-wbs'] = () => ({ data: { nodes: 'lixo' } });
    const w2 = mountDialog();
    await reachWbs(w2);
    expect(useNotices().notices.value.map((n) => n.text)).toContain(
      'Erro ao gerar WBS. Tente novamente.',
    );
    expect(w2.text()).toContain('Objetivo SMART');
  });

  it('"Voltar ao SMART" volta de fase', async () => {
    const w = mountDialog();
    await reachWbs(w);
    await button(w, 'Voltar ao SMART').trigger('click');
    expect(w.text()).toContain('Objetivo SMART');
    expect(hasButton(w, 'Gerar WBS')).toBe(true);
  });

  it('"Planejar Ondas e Concluir" salva a WBS, gera as ondas de 28 dias, avisa o pai e fecha', async () => {
    const w = mountDialog();
    await reachWbs(w);

    await button(w, 'Planejar Ondas e Concluir').trigger('click');
    await flushPromises();

    expect(calls('/save-wbs')[0]![0]).toBe('/projects/p1/save-wbs');
    expect(calls('/save-wbs')[0]![1]).toEqual({ nodes: WBS });
    expect(calls('/generate-waves')[0]![1]).toEqual({ waveLengthDays: 28 });
    expect(api.post.mock.calls.map(([u]) => String(u).split('/').pop())).toEqual(
      expect.arrayContaining(['save-wbs', 'generate-waves']),
    );
    expect(w.emitted('objective-generated')).toHaveLength(1);
    expect(w.emitted('wbs-generated')).toHaveLength(1);
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);
  });

  it('se planejar as ondas falha, avisa e não fecha nem avisa o pai', async () => {
    routes['/generate-waves'] = () => new Error('falhou');
    const w = mountDialog();
    await reachWbs(w);

    await button(w, 'Planejar Ondas e Concluir').trigger('click');
    await flushPromises();

    expect(useNotices().notices.value.map((n) => n.text)).toContain(
      'Erro ao planejar as ondas. Tente novamente.',
    );
    expect(w.emitted('wbs-generated')).toBeUndefined();
    expect(w.emitted('update:modelValue')).toBeUndefined();
  });

  it('"Salvar WBS" só salva a WBS, sem gerar ondas', async () => {
    const w = mountDialog();
    await reachWbs(w);

    await button(w, 'Salvar WBS').trigger('click');
    await flushPromises();

    expect(calls('/save-wbs')).toHaveLength(1);
    expect(calls('/generate-waves')).toHaveLength(0);
    expect(w.emitted('wbs-generated')).toHaveLength(1);
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);
  });
});

describe('ProjectPlannerDialog: budget da WBS', () => {
  const overBudgetRoutes = () => {
    routes['/generate-wbs'] = () => ({
      data: {
        nodes: WBS,
        validation: { valid: true, violations: [] },
        budgetValidation: { ...OVER_BUDGET },
      },
    });
  };

  it('com estouro, mostra o excesso, trava salvar e planejar e oferece normalizar ou rejeitar', async () => {
    overBudgetRoutes();
    const w = mountDialog();
    await reachWbs(w);

    expect(w.text()).toContain('Budget global:');
    expect(w.text()).toContain('150.0h / 100.0h (150.0%)');
    expect(w.text()).toContain('Excesso de 50.0h.');
    expect(hasButton(w, 'Normalizar para o budget')).toBe(true);
    expect(hasButton(w, 'Rejeitar e voltar ao SMART')).toBe(true);
    expect(button(w, 'Planejar Ondas e Concluir').attributes('disabled')).toBeDefined();
    expect(button(w, 'Salvar WBS').attributes('disabled')).toBeDefined();
  });

  it('normalizar troca a WBS pela do servidor e libera as ações quando o estouro some', async () => {
    overBudgetRoutes();
    routes['/wbs/resolve-budget'] = () => ({
      data: {
        nodes: [{ name: 'Pacote ajustado', level: 1, estimatedHours: 60 }],
        validation: { valid: true, violations: [] },
        budgetValidation: {
          ...OVER_BUDGET,
          totalLeafHours: 60,
          overBudget: false,
          deltaHours: 0,
          utilizationPct: 60,
        },
      },
    });
    const w = mountDialog();
    await reachWbs(w);

    await button(w, 'Normalizar para o budget').trigger('click');
    await flushPromises();

    expect(calls('/wbs/resolve-budget')[0]![1]).toEqual({
      nodes: WBS,
      budgetHours: 100,
      strategy: 'normalize',
    });
    expect(w.text()).toContain('Pacote ajustado');
    expect(w.text()).not.toContain('Excesso de');
    expect(button(w, 'Salvar WBS').attributes('disabled')).toBeUndefined();
  });

  it('ajustar as horas na revisão refaz o budget e o 8/80, libera salvar e salva o ajuste', async () => {
    overBudgetRoutes();
    const w = mountDialog();
    await reachWbs(w);

    // folhas: Item curto 20h, Item longo 90h, Pacote B 40h
    await w.findAll('[data-testid="wbs-hours"]')[1]!.trigger('click');
    const input = w.find('.review-edit-hours');
    await input.setValue('30');
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();

    expect(w.text()).toContain('90.0h / 100.0h (90.0%)');
    expect(w.text()).not.toContain('Excesso de');
    expect(w.text()).toContain('Todos os pacotes de trabalho respeitam a regra 8/80');

    await button(w, 'Salvar WBS').trigger('click');
    await flushPromises();
    const saved = calls('/save-wbs')[0]![1] as { nodes: typeof WBS };
    expect(saved.nodes[0]!.children![0]!.children![1]!.estimatedHours).toBe(30);
  });

  it('rejeitar descarta a WBS e volta ao SMART com o motivo', async () => {
    overBudgetRoutes();
    const w = mountDialog();
    await reachWbs(w);

    await button(w, 'Rejeitar e voltar ao SMART').trigger('click');
    await flushPromises();

    expect(calls('/wbs/resolve-budget')[0]![1]).toMatchObject({ strategy: 'reject' });
    expect(w.text()).toContain('Objetivo SMART');
    expect(alerts(w)).toContain(
      'error: WBS rejeitada por excesso de budget. Ajuste/replaneje o SMART e gere novamente.',
    );
  });

  it('se o servidor falha ao resolver o budget, mostra o erro e destrava o botão', async () => {
    overBudgetRoutes();
    routes['/wbs/resolve-budget'] = () => new Error('falhou');
    const w = mountDialog();
    await reachWbs(w);

    await button(w, 'Normalizar para o budget').trigger('click');
    await flushPromises();

    expect(alerts(w)).toContain('error: Não foi possível resolver o budget da WBS. Tente novamente.');
    expect(w.find('[data-loading="true"]').exists()).toBe(false);
  });
});

describe('ProjectPlannerDialog: fechar', () => {
  it('"Cancelar" fecha e limpa tudo: ao abrir de novo, recomeça pelas perguntas', async () => {
    const w = mountDialog();
    await reachWbs(w);
    expect(w.text()).toContain('WBS (Work Breakdown Structure)');

    await button(w, 'Cancelar').trigger('click');
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);

    await w.setProps({ modelValue: false });
    api.post.mockClear();
    // recomeça pelo passo dos materiais; as perguntas só são pedidas ao seguir
    await openAtMaterials(w);
    expect(calls('/plan-with-ai')).toHaveLength(0);
    await w.find('[data-testid="materials-continue"]').trigger('click');
    await flushPromises();
    expect(calls('/plan-with-ai')).toHaveLength(1);
    expect(w.text()).toContain('Refinamento (Catchball)');
    expect(w.text()).toContain('Pergunta 1 de 3');
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('');
  });

  it('o aviso de erro pode ser fechado', async () => {
    const w = mountDialog({ projectId: '' });
    await openDialog(w);
    expect(w.findAll('.alert')).toHaveLength(1);

    await w.find('.alert-close').trigger('click');
    expect(w.findAll('.alert')).toHaveLength(0);
  });
});

describe('ProjectPlannerDialog: fluxo antigo, sem materiais e sem pesquisa', () => {
  it('perguntas, SMART, WBS e ondas seguem iguais e nenhum pedido carrega materiais ou pesquisa', async () => {
    const w = mountDialog();
    await reachWbs(w);
    expect(w.find('[data-testid="materials-used"]').attributes('data-used')).toBe('no');
    await button(w, 'Planejar Ondas e Concluir').trigger('click');
    await flushPromises();

    const sent = api.post.mock.calls.map(([, body]) => JSON.stringify(body ?? {})).join('');
    expect(sent).not.toMatch(/materialsContext|materialsUsed|useResearch|researchContext/);
    expect(calls('/save-wbs')).toHaveLength(1);
    expect(calls('/generate-waves')).toHaveLength(1);
    expect(w.emitted('wbs-generated')).toHaveLength(1);
  });
});
