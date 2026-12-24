import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import AgentRunDialog from '~/features/projects/components/dialogs/AgentRunDialog.vue';

const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: (url: string, opts?: { method?: string; body?: unknown }) => api.request(url, opts),
}));

const passthrough = (tag: string) =>
  defineComponent({
    setup:
      (_p, { slots }) =>
      () =>
        h(tag, slots.default?.()),
  });
const Btn = defineComponent({
  props: ['disabled', 'loading'],
  setup:
    (props, { slots, attrs }) =>
    () =>
      h('button', { ...attrs, disabled: !!props.disabled }, slots.default?.()),
});
const Check = defineComponent({
  inheritAttrs: false,
  props: ['modelValue', 'disabled'],
  emits: ['update:modelValue'],
  setup:
    (props, { emit, attrs, slots }) =>
    () =>
      h('label', [
        h('input', {
          type: 'checkbox',
          'data-testid': attrs['data-testid'],
          checked: !!props.modelValue,
          disabled: !!props.disabled,
          onChange: (e: Event) => emit('update:modelValue', (e.target as HTMLInputElement).checked),
        }),
        slots.label?.(),
      ]),
});
const Review = defineComponent({
  props: ['nodes'],
  emits: ['update:nodes'],
  setup:
    (props, { emit }) =>
    () =>
      h(
        'button',
        {
          class: 'review-stub',
          onClick: () =>
            emit('update:nodes', [
              {
                ...props.nodes[0],
                estimatedHours: 999,
                children: [{ name: 'A', level: 2, estimatedHours: 999 }],
              },
            ]),
        },
        'wbs',
      ),
});
const stubs = {
  VDialog: passthrough('div'),
  VCard: passthrough('div'),
  VCardTitle: passthrough('div'),
  VCardText: passthrough('div'),
  VCardActions: passthrough('div'),
  VSpacer: passthrough('span'),
  VProgressLinear: passthrough('div'),
  VAlert: passthrough('div'),
  VBtn: Btn,
  VCheckbox: Check,
  WbsReviewPanel: Review,
};

const step = (id: string, status: string, extra = {}) => ({
  id,
  status,
  attempts: status === 'pending' ? 0 : 1,
  violations: [],
  notes: [],
  ...extra,
});
const draft = {
  smart: { summary: 'Passar na prova', weeklyHours: 10, deadline: '2027-03-01T12:00:00.000Z' },
  wbs: {
    nodes: [
      {
        name: 'Entrega',
        level: 1,
        estimatedHours: 40,
        children: [{ name: 'A', level: 2, estimatedHours: 40 }],
      },
    ],
    budgetValidation: {
      budgetHours: 40,
      totalLeafHours: 40,
      overBudget: false,
      underBudget: false,
      deltaHours: 0,
      utilizationPct: 100,
    },
  },
  waves: {
    waves: [
      {
        waveNumber: 1,
        startDate: '2026-12-08T12:00:00Z',
        endDate: '2026-12-20T12:00:00Z',
        hours: 40,
        packages: ['A'],
      },
    ],
  },
  pace: { totalHours: 40, weeklyHours: 10, requiredWeeks: 4, weeksAvailable: 12 },
  risks: {
    risks: [
      { description: 'Perder o ritmo', severity: 'alta' },
      { description: 'Material ruim', severity: 'baixa' },
    ],
  },
};
const run = (status: string, over = {}) => ({
  id: 'run1',
  projectId: 'p1',
  status,
  steps: [
    step('smart', 'done'),
    step('wbs', status === 'running' ? 'running' : 'done'),
    ...(status === 'ready' || status === 'approved'
      ? [step('waves', 'done'), step('risks', 'done')]
      : []),
  ],
  draft: status === 'ready' || status === 'approved' ? draft : {},
  applied: [],
  spent: { calls: 4, searches: 0 },
  limits: { maxCalls: 20, maxSearches: 1 },
  ...over,
});

const mountDialog = (props = {}) =>
  mount(AgentRunDialog, { props: { modelValue: true, projectId: 'p1', ...props }, global: { stubs } });
const byId = (w: ReturnType<typeof mountDialog>, id: string) => w.find(`[data-testid="${id}"]`);

beforeEach(() => {
  api.request.mockReset();
  api.request.mockImplementation(async (url: string) => (url.endsWith('/open') ? null : undefined));
});

describe('AgentRunDialog', () => {
  it('abre na introdução, com os dois opcionais, e começa com o que foi marcado', async () => {
    api.request.mockImplementation(async (url: string, opts?: { method?: string }) =>
      url.endsWith('/open') ? null : opts?.method === 'POST' ? run('running') : undefined,
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-intro').exists()).toBe(true);
    await byId(wrapper, 'agent-opt-calibrate').setValue(true);
    await byId(wrapper, 'agent-start').trigger('click');
    await flushPromises();
    expect(api.request).toHaveBeenCalledWith('/projects/p1/agent/runs', {
      method: 'POST',
      body: {
        useResearch: false,
        useAutonomousResearch: false,
        useDeepResearch: false,
        calibrate: true,
      },
    });
    expect(byId(wrapper, 'agent-step-wbs').text()).toContain('em andamento');
    expect(byId(wrapper, 'agent-budget').text()).toBe('✨ Mana de IA: 4 de 20 chamadas · 0 de 1 buscas');
    wrapper.unmount();
  });

  it('inicia em modo Pesquisa Autônoma quando a opção é marcada', async () => {
    api.request.mockImplementation(async (url: string, opts?: { method?: string }) =>
      url.endsWith('/open') ? null : opts?.method === 'POST' ? run('running') : undefined,
    );
    const wrapper = mountDialog();
    await flushPromises();
    await byId(wrapper, 'agent-opt-autonomous-research').setValue(true);
    await byId(wrapper, 'agent-start').trigger('click');
    await flushPromises();
    expect(api.request).toHaveBeenCalledWith('/projects/p1/agent/runs', {
      method: 'POST',
      body: {
        useResearch: false,
        useAutonomousResearch: true,
        useDeepResearch: false,
        calibrate: false,
      },
    });
    wrapper.unmount();
  });

  const deepChoice = async (status: object) => {
    api.request.mockImplementation(async (url: string, opts?: { method?: string }) => {
      if (url.endsWith('/open')) return null;
      if (url.endsWith('/deep-research')) return status;
      return opts?.method === 'POST' ? run('running') : undefined;
    });
    const wrapper = mountDialog();
    await flushPromises();
    await byId(wrapper, 'agent-opt-autonomous-research').setValue(true);
    await flushPromises();
    return wrapper;
  };

  it('Pesquisa Profunda disponível: mostra tempo e custo, e a escolha vai para o servidor', async () => {
    const wrapper = await deepChoice({ available: true, model: 'deep', estimatedUsd: 3 });
    expect(byId(wrapper, 'agent-deep-note').text()).toContain('US$ 3');
    await byId(wrapper, 'agent-opt-deep-research').setValue(true);
    await byId(wrapper, 'agent-start').trigger('click');
    await flushPromises();
    const started = api.request.mock.calls.find(([, opts]) => opts?.method === 'POST');
    expect(started?.[1].body).toMatchObject({ useAutonomousResearch: true, useDeepResearch: true });
    wrapper.unmount();
  });

  it('Pesquisa Profunda sem verba: a opção fica travada e o motivo aparece', async () => {
    const wrapper = await deepChoice({ available: false, model: 'deep', reason: 'Só restam US$ 1,00.' });
    const box = byId(wrapper, 'agent-opt-deep-research').element as HTMLInputElement;
    expect(box.disabled).toBe(true);
    expect(byId(wrapper, 'agent-deep-note').text()).toBe('Só restam US$ 1,00.');
    wrapper.unmount();
  });

  it('execução que falhou oferece tentar de novo e descartar', async () => {
    api.request.mockImplementation(async (url: string) =>
      url.endsWith('/open') ? run('failed') : run('running'),
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-stop').text()).toContain('tente de novo');
    expect(byId(wrapper, 'agent-discard').exists()).toBe(true);
    expect(byId(wrapper, 'agent-resume').text()).toBe('Tentar de novo');
    await byId(wrapper, 'agent-resume').trigger('click');
    await flushPromises();
    expect(api.request.mock.calls.some(([url]) => String(url).endsWith('/continue'))).toBe(true);
    wrapper.unmount();
  });

  it('projeto que já tem WBS: avisa da troca enquanto a WBS estiver marcada', async () => {
    api.request.mockResolvedValue(run('ready'));
    const wrapper = mountDialog({ hasPlan: true });
    await flushPromises();
    expect(byId(wrapper, 'agent-replaces-wbs').exists()).toBe(true);
    expect(byId(wrapper, 'agent-approve').text()).toBe('Aprovar e trocar a WBS');
    await byId(wrapper, 'agent-approve-wbs').setValue(false);
    expect(byId(wrapper, 'agent-replaces-wbs').exists()).toBe(false);
    expect(byId(wrapper, 'agent-approve').text()).toBe('Aprovar plano');
    wrapper.unmount();
  });

  it('abre só com as fontes principais, marcadas, e o resto no botão', async () => {
    const sources = Array.from({ length: 9 }, (_, i) => ({
      title: `Guia ${i}`,
      url: `https://example.org/${i}`,
      text: 'x',
      ...(i < 4 ? { recommended: true } : {}),
    }));
    api.request.mockResolvedValueOnce(
      run('ready', { draft: { ...draft, autonomousResearch: { summary: 'r', sources } } }),
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(wrapper.findAll('[data-testid="agent-web-source"]')).toHaveLength(4);
    expect(wrapper.findAll('.agent-source-main')).toHaveLength(4);
    expect(byId(wrapper, 'agent-source-toggle').text()).toContain('Mostrar mais 5 fontes');
    wrapper.unmount();
  });

  it('mostra as fontes registradas e aprova só a página marcada para indexação', async () => {
    const source = {
      title: 'Guia reconhecido',
      url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/token',
      text: 'Conteúdo extraído da página.',
    };
    api.request
      .mockResolvedValueOnce(
        run('ready', {
          draft: { ...draft, autonomousResearch: { summary: 'Pilares e marcos.', sources: [source] } },
        }),
      )
      .mockResolvedValueOnce(run('approved'));
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-autonomous-research').text()).toContain('Pilares e marcos');
    expect(byId(wrapper, 'agent-autonomous-research').find('a').attributes('href')).toBe(source.url);
    const sourceBox = byId(wrapper, 'agent-web-source');
    expect((sourceBox.element as HTMLInputElement).checked).toBe(false);
    await sourceBox.setValue(true);
    await byId(wrapper, 'agent-approve').trigger('click');
    await flushPromises();
    const approval = api.request.mock.calls.find(([url]) => url.endsWith('/approve'));
    expect(approval?.[1].body.webSources).toEqual([source.url]);
    wrapper.unmount();
  });

  it('mostra seis fontes da pesquisa por padrão e expande a lista completa', async () => {
    const sources = Array.from({ length: 8 }, (_, index) => ({
      title: `Guia ${index + 1}`,
      url: `https://example.org/guide-${index + 1}`,
      text: `Conteúdo ${index + 1}`,
    }));
    api.request.mockResolvedValueOnce(
      run('ready', {
        draft: { ...draft, autonomousResearch: { summary: 'Pilares e marcos.', sources } },
      }),
    );
    const wrapper = mountDialog();
    await flushPromises();

    expect(wrapper.findAll('[data-testid="agent-web-source"]')).toHaveLength(6);
    const toggle = byId(wrapper, 'agent-source-toggle');
    expect(toggle.text()).toContain('Mostrar mais 2 fontes');
    await toggle.trigger('click');
    expect(wrapper.findAll('[data-testid="agent-web-source"]')).toHaveLength(8);
    await toggle.trigger('click');
    expect(wrapper.findAll('[data-testid="agent-web-source"]')).toHaveLength(6);
    wrapper.unmount();
  });

  it('mostra a causa da falha ao indexar uma fonte', async () => {
    api.request.mockResolvedValueOnce(
      run('ready', {
        draft: {
          ...draft,
          autonomousResearch: {
            summary: 'Pilares e marcos.',
            sources: [
              {
                title: 'Guia reconhecido',
                url: 'https://example.org/guide',
                error: 'Invalid IP address: undefined',
              },
            ],
          },
        },
      }),
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-autonomous-research').text()).toContain('Invalid IP address: undefined');
    expect((byId(wrapper, 'agent-web-source').element as HTMLInputElement).disabled).toBe(true);
    wrapper.unmount();
  });

  it('dá retorno do que está acontecendo: etapa atual, frase do momento, relógio e resultado de cada etapa', async () => {
    const running = run('running', {
      createdAt: new Date(Date.now() - 75_000).toISOString(),
      steps: [step('smart', 'done'), step('wbs', 'running'), step('waves', 'pending')],
      draft: { smart: { weeklyHours: 10, deadline: '2027-03-01T12:00:00.000Z' } },
    });
    api.request.mockImplementation(async (url: string) => (url.endsWith('/open') ? running : undefined));
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-headline').text()).toContain('WBS · etapa 2 de 3');
    expect(byId(wrapper, 'agent-flavor').text()).not.toBe('');
    expect(byId(wrapper, 'agent-clock').text()).toMatch(/⏳ 1:1\d/);
    expect(byId(wrapper, 'agent-result-smart').text()).toBe('10h por semana · prazo 01/03/2027');
    expect(byId(wrapper, 'agent-step-waves').text()).toContain('aguardando');
    wrapper.unmount();
  });

  it('etapa refeita pelo conselho aparece no retorno, com a tentativa', async () => {
    const retry = run('running', {
      steps: [step('smart', 'done'), step('wbs', 'running', { attempts: 2 })],
    });
    api.request.mockImplementation(async (url: string) => (url.endsWith('/open') ? retry : undefined));
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-flavor').text()).toContain('tentativa 2');
    wrapper.unmount();
  });

  it('com o rascunho pronto, o resultado de cada etapa resume o que ela produziu', async () => {
    api.request.mockImplementation(async (url: string) =>
      url.endsWith('/open') ? run('ready') : undefined,
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-headline').text()).toContain('pronto para a sua aprovação');
    expect(byId(wrapper, 'agent-result-wbs').text()).toBe('1 pacotes · 40h');
    expect(byId(wrapper, 'agent-result-waves').text()).toBe('1 ondas');
    expect(byId(wrapper, 'agent-result-risks').text()).toBe('2 riscos (1 alto)');
    wrapper.unmount();
  });

  it('retoma a execução em aberto ao abrir, sem pedir nada de novo', async () => {
    api.request.mockImplementation(async (url: string) =>
      url.endsWith('/open') ? run('ready') : undefined,
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-intro').exists()).toBe(false);
    expect(byId(wrapper, 'agent-review').exists()).toBe(true);
    wrapper.unmount();
  });

  it('mostra o rascunho por seção e aprova só o que está marcado', async () => {
    api.request.mockImplementation(async (url: string, opts?: { method?: string }) => {
      if (url.endsWith('/open')) return run('ready');
      if (url.endsWith('/approve')) return run('approved', { applied: ['smart', 'wbs', 'risk:1'] });
      return undefined;
    });
    const wrapper = mountDialog();
    await flushPromises();
    expect(wrapper.text()).toContain('Passar na prova');
    expect(wrapper.text()).toContain('Onda 1');
    expect(byId(wrapper, 'agent-wbs-validation').text()).toContain('✅');
    expect(byId(wrapper, 'agent-pace').text()).toContain('4 semanas');
    // desmarca as ondas e o primeiro risco
    await byId(wrapper, 'agent-approve-waves').setValue(false);
    await wrapper.find('[data-testid="agent-risk-0"] input').setValue(false);
    await byId(wrapper, 'agent-approve').trigger('click');
    await flushPromises();
    expect(api.request).toHaveBeenLastCalledWith('/projects/p1/agent/runs/run1/approve', {
      method: 'POST',
      body: { smart: true, wbs: true, waves: false, risks: [1] },
    });
    expect(byId(wrapper, 'agent-approved').text()).toContain('gravados SMART, WBS, 1 risco(s)');
    expect(wrapper.emitted('approved')).toHaveLength(1);
    wrapper.unmount();
  });

  it('WBS acima do orçamento bloqueia o botão de aprovar e explica', async () => {
    api.request.mockImplementation(async (url: string) =>
      url.endsWith('/open') ? run('ready') : undefined,
    );
    const wrapper = mountDialog();
    await flushPromises();
    await wrapper.find('.review-stub').trigger('click');
    expect(byId(wrapper, 'agent-over-budget').exists()).toBe(true);
    expect(byId(wrapper, 'agent-approve').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('parada por reprovação mostra a violação e oferece tentar de novo ou seguir assim mesmo', async () => {
    const stopped = run('needs_attention', {
      steps: [
        step('smart', 'done'),
        step('pace', 'needs_attention', { violations: ['O prazo não cabe'] }),
      ],
    });
    api.request.mockImplementation(async (url: string, opts?: { method?: string }) =>
      url.endsWith('/open') ? stopped : url.endsWith('/continue') ? run('running') : undefined,
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-step-pace').text()).toContain('O prazo não cabe');
    expect(byId(wrapper, 'agent-stop').exists()).toBe(true);
    await byId(wrapper, 'agent-accept').trigger('click');
    await flushPromises();
    expect(api.request).toHaveBeenCalledWith('/projects/p1/agent/runs/run1/continue', {
      method: 'POST',
      body: { accept: true },
    });
    wrapper.unmount();
  });

  it('parada por teto oferece continuar e fechar não cancela a execução', async () => {
    api.request.mockImplementation(async (url: string) =>
      url.endsWith('/open') ? run('budget_exhausted') : undefined,
    );
    const wrapper = mountDialog();
    await flushPromises();
    expect(byId(wrapper, 'agent-stop').text()).toContain('20 chamadas');
    expect(byId(wrapper, 'agent-accept').exists()).toBe(false);
    await byId(wrapper, 'agent-close').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false]);
    // nenhuma chamada de descarte
    expect(api.request.mock.calls.some(([url]) => String(url).endsWith('/discard'))).toBe(false);
    wrapper.unmount();
  });

  it('descartar chama o servidor e fecha', async () => {
    api.request.mockImplementation(async (url: string) => (url.endsWith('/open') ? run('ready') : {}));
    const wrapper = mountDialog();
    await flushPromises();
    await byId(wrapper, 'agent-discard').trigger('click');
    await flushPromises();
    expect(api.request).toHaveBeenCalledWith('/projects/p1/agent/runs/run1/discard', {
      method: 'POST',
      body: {},
    });
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false]);
    wrapper.unmount();
  });
});

describe('AgentRunDialog: animação', () => {
  it('anima por padrão, pausa no botão e lembra a escolha', async () => {
    localStorage.clear();
    api.request.mockResolvedValue(null);
    const wrapper = mountDialog();
    await flushPromises();
    const button = wrapper.get('[data-testid="agent-motion"]');
    expect(button.text()).toContain('Pausar');
    await button.trigger('click');
    expect(button.text()).toContain('Animar');
    expect(localStorage.getItem('agent-dialog-motion')).toBe('off');
    wrapper.unmount();
  });
});

describe('AgentRunDialog: jornada', () => {
  const journey = {
    links: [{ packagePath: 'Entrega > A', packageName: 'A', item: 'Estudar todo dia' }],
    orphans: ['B'],
    uncovered: ['Falar com nativos'],
    totalPackages: 2,
  };
  const ready = run('ready', {
    draft: { ...draft, journey, balance: { alerts: ['Hábito começa tarde'] } },
  });

  it('mostra vínculos e alertas, e aprova a jornada junto com a WBS', async () => {
    api.request.mockImplementation((url: string) =>
      Promise.resolve(url.includes('approve') ? { ...ready, status: 'approved' } : ready),
    );
    const wrapper = mountDialog();
    await flushPromises();
    const section = byId(wrapper, 'agent-journey').text();
    expect(section).toContain('1 de 2 pacotes vinculados');
    expect(section).toContain('Falar com nativos');
    expect(byId(wrapper, 'agent-balance').text()).toContain('Hábito começa tarde');

    await byId(wrapper, 'agent-approve').trigger('click');
    await flushPromises();
    const call = api.request.mock.calls.find(([url]) => String(url).includes('approve'));
    expect(call![1]!.body).toMatchObject({ wbs: true, journey: true });
    wrapper.unmount();
  });
});

describe('AgentRunDialog: perguntas dirigidas', () => {
  it('pergunta só quando pedido e envia as respostas confirmadas ao iniciar', async () => {
    api.request.mockReset();
    api.request.mockImplementation((url: string, opts?: { method?: string }) => {
      if (url.endsWith('/agent/questions')) {
        return Promise.resolve([
          { question: 'Qual nível?', suggestedAnswer: 'HSK 4', source: 'edital.pdf, p.2' },
          { question: 'Horas por semana?', suggestedAnswer: '', source: null },
        ]);
      }
      return Promise.resolve(opts?.method === 'POST' ? run('running') : null);
    });
    const wrapper = mountDialog();
    await flushPromises();
    expect(api.request.mock.calls.some(([url]) => String(url).endsWith('/questions'))).toBe(false);

    await byId(wrapper, 'agent-ask').trigger('click');
    await flushPromises();
    expect(byId(wrapper, 'agent-question-0').text()).toContain('edital.pdf, p.2');

    await byId(wrapper, 'agent-start').trigger('click');
    await flushPromises();
    const start = api.request.mock.calls.find(([url]) => String(url).endsWith('/agent/runs'));
    // a sem resposta não é enviada
    expect((start![1]!.body as { answers: string[] }).answers).toEqual(['Qual nível? HSK 4']);
    wrapper.unmount();
  });
});
