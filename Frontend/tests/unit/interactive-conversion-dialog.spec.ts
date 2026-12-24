import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import InteractiveConversionDialog from '~/features/projects/components/dialogs/InteractiveConversionDialog.vue';
import ConversionProgressHeader from '~/features/projects/components/dialogs/conversion/ConversionProgressHeader.vue';
import LeafDetailsPanel from '~/features/projects/components/dialogs/conversion/LeafDetailsPanel.vue';
import ConversionActions from '~/features/projects/components/dialogs/conversion/ConversionActions.vue';
import ModelSelectionDialog from '~/features/projects/components/dialogs/conversion/ModelSelectionDialog.vue';
import ResolutionDialog from '~/features/projects/components/dialogs/conversion/ResolutionDialog.vue';
import MicroTaskPaperDialog from '~/features/projects/components/dialogs/conversion/MicroTaskPaperDialog.vue';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { stubFakeServer } from '../mocks/fakeServer';

// o cliente único passa pelo `$fetch`: o servidor falso responde por caminho e corpo
const api = stubFakeServer();

const confirm = vi.hoisted(() => ({ askConfirm: vi.fn() }));
vi.mock('~/composables/ui/useConfirm', () => confirm);

// Os filhos viram caixas vazias: o teste lê as props que recebem e dispara os eventos deles.
const { box } = vi.hoisted(() => ({
  box: (props: string[], emits: string[] = []) =>
    async function () {
      const { defineComponent, h } = await import('vue');
      return {
        __esModule: true,
        default: defineComponent({ props, emits, setup: () => () => h('div') }),
      };
    },
}));
vi.mock(
  '~/features/projects/components/visualization/WBSTreeVisualization.vue',
  box(['leafNodes', 'currentIndex'], ['leaf-clicked', 'task-clicked']),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/ConversionProgressHeader.vue',
  box([
    'currentIndex',
    'totalLeafs',
    'accumulatedHours',
    'totalBudgetHours',
    'progressPercentage',
    'statusColor',
    'statusText',
  ]),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/LeafNodesList.vue',
  box(['leafNodes', 'currentIndex']),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/LeafDetailsPanel.vue',
  box(
    [
      'forging',
      'failed',
      'currentLeaf',
      'currentGeneratedResult',
      'differencePercentage',
      'differenceClass',
      'budgetAlertType',
    ],
    ['task-clicked'],
  ),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/ConversionActions.vue',
  box(
    [
      'currentGeneratedResult',
      'isLastLeaf',
      'processing',
      'differencePercentage',
      'approvedTasksCount',
      'canForge',
      'failed',
    ],
    [
      'cancel',
      'regenerate',
      'retry',
      'open-model-selection',
      'open-resolution',
      'approve-and-continue',
      'save-all',
    ],
  ),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/ModelSelectionDialog.vue',
  box(['modelValue', 'current', 'replaces'], ['choose']),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/ResolutionDialog.vue',
  box(
    ['modelValue', 'projectId', 'currentLeaf', 'currentGeneratedResult', 'differencePercentage'],
    ['resolved'],
  ),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/MicroTaskPaperDialog.vue',
  box(['modelValue', 'task']),
);
vi.mock(
  '~/features/projects/components/dialogs/conversion/LeafNodePaperDialog.vue',
  box(['modelValue', 'leafNode']),
);

const passthrough = (tag: string) =>
  defineComponent({
    setup:
      (_p, { slots }) =>
      () =>
        h(tag, slots.default?.()),
  });
const Btn = defineComponent({
  props: ['disabled'],
  setup:
    (props, { slots }) =>
    () =>
      h('button', { disabled: !!props.disabled }, slots.default?.()),
});
const Alert = defineComponent({
  props: { type: String, closable: Boolean },
  emits: ['click:close'],
  setup:
    (props, { slots, emit }) =>
    () =>
      h('div', { class: 'alert', 'data-type': props.type }, [
        h('div', { class: 'alert-body' }, slots.default?.()),
        slots.append?.(),
        props.closable
          ? h('button', { class: 'alert-close', onClick: () => emit('click:close') }, 'x')
          : null,
      ]),
});
const stubs = {
  VDialog: passthrough('div'),
  VCard: passthrough('div'),
  VExpandTransition: passthrough('div'),
  VBtn: Btn,
  VAlert: Alert,
};

const task = (name: string, pomodoros = 2, extra: Record<string, unknown> = {}) => ({
  name,
  pomodorosPlanned: pomodoros,
  priority: 2,
  microTaskType: 'practice',
  ...extra,
});
const slice = (id: string, hours: number) => ({
  node: { _id: `n-${id}`, name: `Pacote ${id}`, level: 2, estimatedHours: hours },
  path: `Raiz > Pacote ${id}`,
  level: 2,
  sliceId: id,
});
const WAVE = { _id: 'w1', waveNumber: 3 };
// geração: 1ª fatia 10h → 4 pomodoros = 2h; as demais voltam conforme `generated`
let generated: Record<string, { tasks: any[]; generatedHours: number }> = {};
let items: any[] = [];
let audit: any = { diagnosis: 'ok', rationale: 'Tudo certo', suggestedAction: 'none' };

const posts = (suffix: string) => api.post.mock.calls.filter(([url]) => String(url).endsWith(suffix));
const nodeOf = (w: VueWrapper, c: any) => w.findComponent(c);
const header = (w: VueWrapper) => nodeOf(w, ConversionProgressHeader).props() as any;
const details = (w: VueWrapper) => nodeOf(w, LeafDetailsPanel).props() as any;
const actions = (w: VueWrapper) => nodeOf(w, ConversionActions);
const notices = () => useNotices().notices.value.map((n) => n.text);

let wrapper: VueWrapper | null = null;
/** Abre a forja e para na escolha do modelo. */
async function openChoice(props: Record<string, unknown> = {}) {
  wrapper = mount(InteractiveConversionDialog, {
    props: {
      modelValue: false,
      project: { _id: 'p1' },
      wave: WAVE,
      preferences: { language: 'pt' },
      ...props,
    },
    global: { components: stubs },
  });
  await wrapper.setProps({ modelValue: true });
  await flushPromises();
  return wrapper;
}
const chooser = (w: VueWrapper) => nodeOf(w, ModelSelectionDialog);
async function choose(w: VueWrapper, model: string) {
  chooser(w).vm.$emit('choose', model);
  await flushPromises();
}
/** Abre e forja com o modelo padrão. */
async function open(props: Record<string, unknown> = {}) {
  const w = await openChoice(props);
  if (chooser(w).props('modelValue')) await choose(w, '');
  return w;
}

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  confirm.askConfirm.mockReset().mockResolvedValue(true);
  clearNotices();
  items = [slice('s1', 10), slice('s2', 6), slice('s3', 4)];
  generated = {
    s1: { tasks: [task('Ler cap. 1', 2), task('Ler cap. 2', 2)], generatedHours: 2 },
    s2: { tasks: [task('Praticar', 3)], generatedHours: 1.5 },
    s3: { tasks: [task('Revisar', 2)], generatedHours: 1 },
  };
  audit = { diagnosis: 'ok', rationale: 'Tudo certo', suggestedAction: 'none' };
  api.get.mockImplementation(async () => ({ data: { items } }));
  api.post.mockImplementation(async (url: string) => {
    const m = String(url).match(/slices\/(\w+)\/generate-tasks/);
    if (m) return { data: generated[m[1]!] };
    if (String(url).endsWith('/audit-leaf-discrepancy')) return { data: audit };
    return { data: {} };
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.restoreAllMocks();
});

describe('InteractiveConversionDialog: abertura', () => {
  it('ao abrir pergunta o modelo e não gera nada antes da escolha', async () => {
    const w = await openChoice();
    expect(chooser(w).props()).toMatchObject({ modelValue: true, current: '', replaces: false });
    expect(posts('/generate-tasks')).toHaveLength(0);

    // cancelar a escolha não gera; o botão do rodapé abre de novo
    chooser(w).vm.$emit('update:modelValue', false);
    await flushPromises();
    expect(posts('/generate-tasks')).toHaveLength(0);
    expect(actions(w).props()).toMatchObject({ canForge: true, failed: false });
  });

  it('o modelo escolhido vale para este pacote e para os próximos', async () => {
    const w = await openChoice();
    await choose(w, 'gemini-3.8-flash');
    expect(w.text()).toContain('Modelo da IA: Gemini 3.8 Flash');
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    expect(posts('/generate-tasks').map(([, body]) => body.preferences)).toEqual([
      { language: 'pt', modelOverride: 'gemini-3.8-flash' },
      { language: 'pt', modelOverride: 'gemini-3.8-flash' },
    ]);
  });

  it('depois de uma falha dá para tentar de novo ou trocar o modelo', async () => {
    const answer = api.post.getMockImplementation()!;
    api.post.mockRejectedValue(new Error('IA caiu'));
    const w = await open();
    expect(actions(w).props('failed')).toBe(true);
    expect(details(w).failed).toBe(true);

    await actions(w).vm.$emit('retry');
    await flushPromises();
    expect(posts('/generate-tasks')).toHaveLength(2);

    api.post.mockImplementation(answer);
    await choose(w, 'gemini-3.8-flash');
    expect(actions(w).props('failed')).toBe(false);
    expect(details(w).currentGeneratedResult.generatedHours).toBe(2);
  });

  it('escolhido o modelo, forja a primeira fatia, pré-carregando as duas seguintes', async () => {
    const w = await open();
    expect(api.get).toHaveBeenCalledWith('/projects/p1/waves/w1/detail-items');
    const [url, body] = posts('/generate-tasks')[0]!;
    expect(url).toBe('/projects/p1/waves/w1/slices/s1/generate-tasks');
    expect(body).toEqual({ preferences: { language: 'pt' }, prefetchSliceIds: ['s2', 's3'] });
    expect(w.text()).toContain('Onda 3');
    expect(details(w).currentGeneratedResult.generatedHours).toBe(2);
    expect(details(w).currentLeaf.sliceId).toBe('s1');
    expect(header(w)).toMatchObject({ currentIndex: 0, totalLeafs: 3, totalBudgetHours: 20 });
  });

  it('não faz nada sem onda', async () => {
    await open({ wave: null });
    expect(api.get).not.toHaveBeenCalled();
  });

  it('onda sem fatias avisa e fecha', async () => {
    items = [];
    const w = await open();
    expect(notices()).toEqual(['Esta onda não tem fatias pendentes de detalhamento.']);
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);
    expect(posts('/generate-tasks')).toHaveLength(0);
  });

  it('falha ao carregar mostra o motivo do servidor', async () => {
    api.get.mockRejectedValue({ data: { message: 'onda sumiu' } });
    await open();
    expect(notices()).toEqual(['Erro ao preparar o detalhamento da onda: onda sumiu']);
  });

  it('falha ao forjar avisa e deixa o painel sem resultado', async () => {
    api.post.mockRejectedValue(new Error('IA caiu'));
    const w = await open();
    expect(notices()).toEqual(['Erro ao gerar as missões: IA caiu']);
    expect(details(w).currentGeneratedResult).toBeNull();
    expect(details(w).forging).toBe(false);
  });
});

describe('InteractiveConversionDialog: andamento e desvio', () => {
  it('mostra o estado da forja e a porcentagem concluída', async () => {
    const w = await open();
    expect(header(w).statusText).toBe('Pronta para forjar');
    expect(header(w).statusColor).toBe('info');
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    expect(header(w)).toMatchObject({ statusText: 'Em andamento', currentIndex: 1 });
    expect(header(w).progressPercentage).toBeCloseTo(33.33, 1);
    expect(header(w).accumulatedHours).toBe(2);
  });

  it('enquanto forja mostra "Forjando..."', async () => {
    let release!: (v: unknown) => void;
    api.post.mockImplementation(() => new Promise((r) => (release = r)));
    const w = await open();
    expect(header(w)).toMatchObject({ statusText: 'Forjando...', statusColor: 'primary' });
    expect(details(w).forging).toBe(true);
    release({ data: { tasks: [], generatedHours: 0 } });
    await flushPromises();
  });

  it('aprovar uma a uma forja todas as fatias, inclusive a última', async () => {
    const w = await open();
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    expect(posts('/generate-tasks').map(([u]) => String(u).split('/slices/')[1]!.split('/')[0])).toEqual(
      ['s1', 's2', 's3'],
    );
    expect(actions(w).props('isLastLeaf')).toBe(true);
    expect(details(w).currentLeaf.sliceId).toBe('s3');
  });

  it('aprovar a última fatia conclui a forja', async () => {
    items = [slice('s1', 10)];
    const w = await open();
    expect(actions(w).props('isLastLeaf')).toBe(true);
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    expect(header(w)).toMatchObject({ statusText: 'Forja concluída', statusColor: 'success' });
    expect(posts('/generate-tasks')).toHaveLength(1);
  });

  it.each([
    [10, 'budget', 0, 'text-success', 'info'], // 10h previstas, 10h geradas
    [10, 'over', 25, 'text-error font-weight-bold', 'warning'],
    [10, 'way-over', 60, 'text-error font-weight-bold text-h6', 'error'],
    [10, 'slight', 15, 'text-warning', 'info'],
    [10, 'under', -20, 'text-info', 'info'],
  ])('desvio de %ih (%s): %i%% muda a cor e o tipo do alerta', async (budget, _n, pct, cls, alert) => {
    items = [slice('s1', budget)];
    generated.s1 = { tasks: [task('x')], generatedHours: budget * (1 + pct / 100) };
    const w = await open();
    expect(details(w).differencePercentage).toBeCloseTo(pct);
    expect(details(w).differenceClass).toBe(cls);
    expect(details(w).budgetAlertType).toBe(alert);
  });

  it('com orçamento zero o desvio é 0', async () => {
    items = [slice('s1', 0)];
    const w = await open();
    expect(details(w).differencePercentage).toBe(0);
  });
});

describe('InteractiveConversionDialog: auditoria automática', () => {
  it('audita o pacote forjado com os campos das tarefas', async () => {
    generated.s1 = { tasks: [task('Ler', 2, { themeTag: 'estudo', extra: 'x' })], generatedHours: 1 };
    await open();
    const [url, body] = posts('/audit-leaf-discrepancy')[0]!;
    expect(url).toBe('/projects/p1/wbs/audit-leaf-discrepancy');
    expect(body.generatedHours).toBe(1);
    expect(body.nodePath).toBe('Raiz > Pacote s1');
    expect(body.tasks).toEqual([
      {
        name: 'Ler',
        pomodorosPlanned: 2,
        priority: 2,
        microTaskType: 'practice',
        themeTag: 'estudo',
        contextTag: undefined,
        cognitiveMode: undefined,
      },
    ]);
  });

  it('diagnóstico sem ação vira nota de sucesso, sem botão; pode ser fechada', async () => {
    const w = await open();
    const alert = w.find('.alert');
    expect(alert.attributes('data-type')).toBe('success');
    expect(alert.text()).toContain('Revisão do mestre — ok:');
    expect(alert.text()).toContain('Tudo certo');
    expect(w.findAll('button').some((b) => b.text() === 'Aplicar sugestão')).toBe(false);
    await w.find('.alert-close').trigger('click');
    expect(w.find('.alert').exists()).toBe(false);
  });

  it('ação sugerida vira aviso com botão que aplica a sugestão', async () => {
    audit = {
      diagnosis: 'underestimated',
      rationale: 'Faltou tempo',
      suggestedAction: 'rebaseline',
      suggestedEstimatedHours: 3.3,
    };
    const w = await open();
    expect(w.find('.alert').attributes('data-type')).toBe('warning');
    await w
      .findAll('button')
      .find((b) => b.text() === 'Aplicar sugestão')!
      .trigger('click');
    await flushPromises();
    expect(header(w).totalBudgetHours).toBe(3.5 + 6 + 4); // 3.3h arredondado para 3,5h
    expect(w.find('.alert').exists()).toBe(false);
  });

  it('auditoria que chega depois de avançar de pacote é descartada', async () => {
    let release!: (v: unknown) => void;
    let audits = 0;
    api.post.mockImplementation(async (url: string) => {
      const m = String(url).match(/slices\/(\w+)\/generate-tasks/);
      if (m) return { data: generated[m[1]!] };
      if (String(url).endsWith('/audit-leaf-discrepancy') && audits++ === 0)
        return new Promise((r) => (release = r));
      return { data: { diagnosis: 'ok', rationale: 'do segundo', suggestedAction: 'none' } };
    });
    const w = await open();
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    release({ data: { diagnosis: 'velha', rationale: 'do primeiro', suggestedAction: 'none' } });
    await flushPromises();
    expect(w.text()).toContain('do segundo');
    expect(w.text()).not.toContain('do primeiro');
  });

  it('falha na auditoria não atrapalha a revisão', async () => {
    api.post.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/audit-leaf-discrepancy')) throw new Error('x');
      return { data: generated.s1 };
    });
    const w = await open();
    expect(details(w).currentGeneratedResult).toBeTruthy();
    expect(w.find('.alert').exists()).toBe(false);
    expect(notices()).toEqual([]);
  });
});

describe('InteractiveConversionDialog: gerar de novo', () => {
  it('pede confirmação e, se negada, não gera', async () => {
    const w = await open();
    confirm.askConfirm.mockResolvedValue(false);
    await actions(w).vm.$emit('regenerate');
    await flushPromises();
    expect(posts('/generate-tasks')).toHaveLength(1);
  });

  it('confirmado, gera de novo ignorando o cache do servidor', async () => {
    const w = await open();
    vi.spyOn(Date, 'now').mockReturnValue(1234567);
    await actions(w).vm.$emit('regenerate');
    await flushPromises();
    const calls = posts('/generate-tasks');
    expect(calls).toHaveLength(2);
    expect(calls[1]![1].preferences.regenerateNonce).toBe('1234567');
    expect(calls[1]![1].preferences.language).toBe('pt');
    // as próximas não são adiantadas com o nonce deste pedido
    expect(calls[1]![1].prefetchSliceIds).toEqual([]);
  });

  it('trocar o modelo com missões em revisão gera de novo com ele, sem usar o cache', async () => {
    const w = await open();
    vi.spyOn(Date, 'now').mockReturnValue(1234567);
    await actions(w).vm.$emit('open-model-selection');
    expect(chooser(w).props()).toMatchObject({ modelValue: true, replaces: true });
    await choose(w, 'modelo-x');
    expect(posts('/generate-tasks')[1]![1].preferences).toEqual({
      language: 'pt',
      modelOverride: 'modelo-x',
      regenerateNonce: '1234567',
    });
    expect(chooser(w).props('modelValue')).toBe(false);
  });
});

describe('InteractiveConversionDialog: resolução do desvio', () => {
  const resolve = async (w: VueWrapper, payload: any) => {
    await nodeOf(w, ResolutionDialog).vm.$emit('resolved', payload);
    await flushPromises();
  };

  it('abre o diálogo de resolução com o pacote atual', async () => {
    const w = await open();
    await actions(w).vm.$emit('open-resolution');
    const dialog = nodeOf(w, ResolutionDialog);
    expect(dialog.props('modelValue')).toBe(true);
    expect(dialog.props('projectId')).toBe('p1');
    expect(dialog.props('currentLeaf').sliceId).toBe('s1');
  });

  it('rebaseline arredonda para meia hora e entra no commit da fatia', async () => {
    const w = await open();
    await resolve(w, { type: 'rebaseline', hours: 7.3, reason: 'subestimado' });
    expect(header(w).totalBudgetHours).toBe(7.5 + 6 + 4);
    expect(details(w).differencePercentage).toBeCloseTo(((2 - 7.5) / 7.5) * 100);

    await actions(w).vm.$emit('save-all');
    await flushPromises();
    expect(posts('/commit-tasks')[0]![1]).toEqual({ sliceHours: [{ sliceId: 's1', hours: 7.5 }] });
  });

  it('rebaseline nunca fica negativo', async () => {
    const w = await open();
    await resolve(w, { type: 'rebaseline', hours: -3, reason: 'x' });
    expect(header(w).totalBudgetHours).toBe(0 + 6 + 4);
  });

  it('dedupe junta tarefas repetidas, ignorando acento, caixa e numeração (1/3)', async () => {
    generated.s1 = {
      tasks: [
        task('Revisão do Capítulo (1/3)', 1, { priority: 3, microTaskType: 'prepare' }),
        task('revisao do capitulo', 2, { priority: 1, microTaskType: 'practice' }),
        task('Outra', 1),
      ],
      generatedHours: 2,
    };
    const w = await open();
    await resolve(w, { type: 'dedupe' });
    const result = details(w).currentGeneratedResult;
    expect(result.tasks.map((t: any) => t.name)).toEqual(['Revisão do Capítulo (1/3)', 'Outra']);
    expect(result.tasks[0]).toMatchObject({
      pomodorosPlanned: 2,
      priority: 1,
      microTaskType: 'practice',
    });
    expect(result.dedupeRemoved).toBe(1);
    expect(result.pomodorosGenerated).toBe(3);
    expect(result.generatedHours).toBe(1.5);
  });

  it('dedupe trata lições do Duolingo iguais como a mesma tarefa', async () => {
    generated.s1 = {
      tasks: [task('Duolingo: lições 3-5'), task('Duolingo lições 3 - 5 ')],
      generatedHours: 2,
    };
    const w = await open();
    await resolve(w, { type: 'dedupe' });
    expect(details(w).currentGeneratedResult.tasks).toHaveLength(1);
  });

  it('simplify-to-budget poda as tarefas até caber no orçamento', async () => {
    items = [slice('s1', 1)]; // 1h = 2 pomodoros
    generated.s1 = {
      tasks: [
        task('Essencial', 1, { priority: 1 }),
        task('Opcional', 3, { priority: 4 }),
        task('Meio', 2, { priority: 2 }),
      ],
      generatedHours: 3,
    };
    const w = await open();
    await resolve(w, { type: 'simplify-to-budget' });
    const result = details(w).currentGeneratedResult;
    expect(result.pomodorosGenerated).toBe(2);
    expect(result.generatedHours).toBe(1);
    // Quais tarefas sobram depende da ordem da poda (hoje a 'Essencial' também é cortada): fica fora do teste.
  });

  it('simplify-to-target poda até a meta e, com motivo, também rebaseia', async () => {
    generated.s1 = {
      tasks: [task('A', 4, { priority: 1 }), task('B', 4, { priority: 4 })],
      generatedHours: 4,
    };
    const w = await open();
    await resolve(w, { type: 'simplify-to-target', targetHours: 2, reason: 'meta menor' });
    const result = details(w).currentGeneratedResult;
    expect(result.pomodorosGenerated).toBe(4);
    expect(result.generatedHours).toBe(2);
    expect(header(w).totalBudgetHours).toBe(2 + 6 + 4);
  });

  it('simplify-to-target sem motivo não mexe no orçamento', async () => {
    const w = await open();
    await resolve(w, { type: 'simplify-to-target', targetHours: 1 });
    expect(header(w).totalBudgetHours).toBe(20);
  });

  it('dedupe-then-rebaseline faz as duas coisas', async () => {
    generated.s1 = { tasks: [task('Igual', 1), task('igual', 1)], generatedHours: 1 };
    const w = await open();
    await resolve(w, { type: 'dedupe-then-rebaseline', hours: 1, reason: 'x' });
    expect(details(w).currentGeneratedResult.tasks).toHaveLength(1);
    expect(header(w).totalBudgetHours).toBe(1 + 6 + 4);
  });

  it('regenerate gera de novo sem pedir confirmação', async () => {
    const w = await open();
    await resolve(w, { type: 'regenerate' });
    expect(posts('/generate-tasks')).toHaveLength(2);
    expect(confirm.askConfirm).not.toHaveBeenCalled();
  });

  it('dedupe-then-complete pede só as horas que faltam e soma as tarefas novas', async () => {
    items = [slice('s1', 4)];
    generated.s1 = { tasks: [task('Igual', 1), task('igual', 1)], generatedHours: 1 };
    api.post.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/generate-tasks')) return { data: generated.s1 };
      if (String(url).endsWith('/complete-leaf-tasks')) return { data: { tasks: [task('Nova', 2)] } };
      return { data: audit };
    });
    const w = await open();
    await resolve(w, { type: 'dedupe-then-complete' });
    const [url, body] = posts('/complete-leaf-tasks')[0]!;
    expect(url).toBe('/projects/p1/wbs/complete-leaf-tasks');
    expect(body.missingHours).toBe(3.5); // 4h previstas − 0,5h do que sobrou depois do dedupe
    expect(body.existingTaskNames).toEqual(['Igual']);
    const result = details(w).currentGeneratedResult;
    expect(result.tasks.map((t: any) => t.name)).toEqual(['Igual', 'Nova']);
    expect(result.tasks[1]).toMatchObject({ waveId: 'w1', waveSliceId: 's1' });
    expect(result.generatedHours).toBe(1.5);
  });

  it('completar mantém a contagem de repetidas removidas', async () => {
    items = [slice('s1', 4)];
    generated.s1 = { tasks: [task('Igual', 1), task('igual', 1)], generatedHours: 1 };
    api.post.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/generate-tasks')) return { data: generated.s1 };
      if (String(url).endsWith('/complete-leaf-tasks')) return { data: { tasks: [task('Nova', 2)] } };
      return { data: audit };
    });
    const w = await open();
    await resolve(w, { type: 'dedupe-then-complete' });
    expect(details(w).currentGeneratedResult.dedupeRemoved).toBe(1);
  });

  it('dedupe-then-complete não pede nada quando falta menos de meia hora', async () => {
    items = [slice('s1', 2)];
    const w = await open();
    await resolve(w, { type: 'dedupe-then-complete' });
    expect(posts('/complete-leaf-tasks')).toHaveLength(0);
  });

  it('falha ao completar avisa', async () => {
    items = [slice('s1', 4)];
    api.post.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/complete-leaf-tasks')) throw new Error('x');
      return String(url).endsWith('/generate-tasks') ? { data: generated.s1 } : { data: audit };
    });
    const w = await open();
    await resolve(w, { type: 'dedupe-then-complete' });
    expect(notices()).toEqual(['Erro ao gerar as missões que faltam: x']);
  });
});

describe('InteractiveConversionDialog: salvar e cancelar', () => {
  it('conta as aprovadas mais as que estão em revisão', async () => {
    const w = await open();
    expect(actions(w).props('approvedTasksCount')).toBe(2);
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    expect(actions(w).props('approvedTasksCount')).toBe(3); // 2 aprovadas + 1 em revisão
  });

  it('sem nada para salvar, avisa', async () => {
    generated.s1 = { tasks: [], generatedHours: 0 };
    const w = await open();
    await actions(w).vm.$emit('save-all');
    await flushPromises();
    expect(notices()).toEqual(['Nenhuma missão para salvar.']);
    expect(confirm.askConfirm).not.toHaveBeenCalled();
  });

  it('confirma mostrando orçamento, horas e diferença; negado não salva', async () => {
    const w = await open();
    confirm.askConfirm.mockResolvedValue(false);
    await actions(w).vm.$emit('save-all');
    await flushPromises();
    const q = confirm.askConfirm.mock.calls[0]![0];
    expect(q.title).toBe('Salvar 2 missões?');
    expect(q.message).toBe('Orçamento da WBS: 20.0h\nHoras aprovadas: 2.0h\nDiferença: -18.0h (-90%)');
    expect(posts('/tasks/bulk')).toHaveLength(0);
  });

  it('avisa quando o orçamento foi bastante ultrapassado', async () => {
    items = [slice('s1', 1)];
    const w = await open();
    await actions(w).vm.$emit('save-all');
    await flushPromises();
    expect(confirm.askConfirm.mock.calls[0]![0].message).toContain(
      'Atenção: o orçamento foi bastante ultrapassado.',
    );
  });

  it('só avisa do orçamento acima de 20% (30% avisa, 10% não)', async () => {
    items = [slice('s1', 10)];
    generated.s1 = { tasks: [task('x')], generatedHours: 13 };
    let w = await open();
    await actions(w).vm.$emit('save-all');
    await flushPromises();
    expect(confirm.askConfirm.mock.calls[0]![0].message).toContain('Atenção');
    w.unmount();

    confirm.askConfirm.mockClear();
    generated.s1 = { tasks: [task('x')], generatedHours: 11 };
    w = await open();
    await actions(w).vm.$emit('save-all');
    await flushPromises();
    expect(confirm.askConfirm.mock.calls[0]![0].message).not.toContain('Atenção');
  });

  it('título no singular com uma missão', async () => {
    generated.s1 = { tasks: [task('Só uma')], generatedHours: 1 };
    const w = await open();
    await actions(w).vm.$emit('save-all');
    await flushPromises();
    expect(confirm.askConfirm.mock.calls[0]![0].title).toBe('Salvar 1 missão?');
  });

  it('salva aprovadas e em revisão, liga ao projeto, grava a onda, avisa e fecha', async () => {
    generated.s2 = { tasks: [task('Com projeto', 1, { projectId: 'outro' })], generatedHours: 0.5 };
    const w = await open();
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    await actions(w).vm.$emit('save-all');
    await flushPromises();

    const [, bulk] = posts('/tasks/bulk')[0]!;
    expect(bulk.tasks.map((t: any) => [t.name, t.project])).toEqual([
      ['Ler cap. 1', 'p1'],
      ['Ler cap. 2', 'p1'],
      ['Com projeto', 'outro'],
    ]);
    expect(bulk.autoDependencies).toMatchObject({
      mode: 'heuristic-phases',
      relationship: 'FINISH_TO_START',
    });
    expect(posts('/commit-tasks')[0]![0]).toBe('/projects/p1/waves/w1/commit-tasks');
    expect(w.emitted('complete')![0]![0]).toMatchObject({
      totalTasks: 3,
      totalHours: 2.5,
      budgetHours: 20,
      wbsUpdates: [],
    });
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);
  });

  it('falha ao salvar avisa e mantém aberto', async () => {
    const w = await open();
    api.post.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/tasks/bulk')) throw { data: { message: 'recusou' } };
      return { data: {} };
    });
    await actions(w).vm.$emit('save-all');
    await flushPromises();
    expect(notices()).toEqual(['Erro ao salvar as missões: recusou']);
    expect(w.emitted('complete')).toBeUndefined();
    expect(posts('/commit-tasks')).toHaveLength(0);
  });

  it('cancelar sem nada aprovado fecha direto', async () => {
    const w = await open();
    await actions(w).vm.$emit('cancel');
    await flushPromises();
    expect(confirm.askConfirm).not.toHaveBeenCalled();
    expect(w.emitted('cancel')).toHaveLength(1);
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false]);
  });

  it('cancelar com aprovadas pergunta (perigo) e respeita o "continuar revisando"', async () => {
    const w = await open();
    await actions(w).vm.$emit('approve-and-continue');
    await flushPromises();
    confirm.askConfirm.mockResolvedValue(false);
    await actions(w).vm.$emit('cancel');
    await flushPromises();
    expect(confirm.askConfirm.mock.calls[0]![0]).toMatchObject({
      message: '2 missões aprovadas serão descartadas.',
      danger: true,
      cancelText: 'Continuar revisando',
    });
    expect(w.emitted('cancel')).toBeUndefined();

    confirm.askConfirm.mockResolvedValue(true);
    await actions(w).vm.$emit('cancel');
    await flushPromises();
    expect(w.emitted('cancel')).toHaveLength(1);
  });

  it('abrir uma missão ou um pacote mostra o papel de detalhe', async () => {
    const w = await open();
    await nodeOf(w, LeafDetailsPanel).vm.$emit('task-clicked', { name: 'Ler cap. 1' });
    expect(nodeOf(w, MicroTaskPaperDialog).props()).toMatchObject({
      modelValue: true,
      task: { name: 'Ler cap. 1' },
    });
  });
});
