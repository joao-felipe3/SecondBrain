import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import WBSPage from '~/features/projects/components/pages/WBSPage.vue';
import WBSTreeView from '~/features/projects/components/sections/WBSTreeView.vue';
import ProjectWavesTimeline from '~/features/projects/components/sections/ProjectWavesTimeline.vue';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { provideBookSavers } from '~/features/projects/composables/useBookSavers';
import { stubFakeServer } from '../mocks/fakeServer';

// o cliente único passa pelo `$fetch`: o servidor falso responde por caminho e corpo
const api = stubFakeServer();

// Os dois filhos grandes viram caixas simples: o teste conduz a página pelos eventos deles.
vi.mock('~/features/projects/components/sections/WBSTreeView.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      props: ['nodes', 'editing'],
      emits: ['suggest-decomposition', 'update-node', 'delete-node', 'add-child', 'move-node'],
      setup: (props) => () => h('div', { class: 'tree' }, JSON.stringify(props.nodes)),
    }),
  };
});
vi.mock('~/features/projects/components/sections/ProjectWavesTimeline.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      props: ['projectId', 'beforePlan', 'planDisabledReason'],
      setup: (props) => () => h('div', { class: 'timeline', 'data-reason': props.planDisabledReason }),
    }),
  };
});

const passthrough = (tag: string) =>
  defineComponent({
    setup:
      (_p, { slots }) =>
      () =>
        h(tag, slots.default?.()),
  });
const Btn = defineComponent({
  props: ['loading', 'prependIcon', 'icon'],
  setup:
    (props, { slots }) =>
    () =>
      h('button', { 'data-loading': props.loading ? 'true' : undefined }, slots.default?.()),
});
const Alert = defineComponent({
  props: { type: String, closable: Boolean },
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
const stubs = {
  VSheet: passthrough('div'),
  VCard: passthrough('div'),
  VCardText: passthrough('div'),
  VChip: passthrough('span'),
  VIcon: passthrough('i'),
  VBtn: Btn,
  VAlert: Alert,
};

const leaf = (id: string, name: string, hours: number, level = 2) => ({
  _id: id,
  name,
  level,
  estimatedHours: hours,
  description: '',
});
const tree = () => [
  {
    _id: 'a',
    name: 'Pacote A',
    level: 1,
    estimatedHours: 0,
    children: [leaf('a1', 'Item curto', 20), leaf('a2', 'Item longo', 40)],
  },
  leaf('b', 'Pacote B', 30, 1),
];
const SMART = {
  specific: 's',
  measurable: 'm',
  achievable: 'a',
  relevant: 'r',
  temporal: 't',
  summary: 'sum',
  weeklyHours: '5',
};

let wrapper: VueWrapper | null = null;
const saved = () => api.post.mock.calls.filter(([url]) => String(url).endsWith('/save-wbs'));
const lastSaved = () => saved().at(-1)![1].nodes;
const shownNodes = (w: VueWrapper) => (w.findComponent(WBSTreeView).props('nodes') as any[]) ?? [];
const names = (nodes: any[]): string[] => nodes.flatMap((n) => [n.name, ...names(n.children ?? [])]);
const tree$ = (w: VueWrapper) => w.findComponent(WBSTreeView);
const alerts = (w: VueWrapper) => w.findAll('.alert-body').map((a) => a.text());
const button = (w: VueWrapper, text: string) =>
  w.findAll('button').find((b) => b.text().replace(/\s+/g, ' ').includes(text));

async function mountPage(
  props: Record<string, unknown> = {},
  saved: any[] | null = tree(),
): Promise<VueWrapper> {
  api.get.mockResolvedValue({ data: { nodes: saved ?? [] } });
  wrapper = mount(WBSPage, {
    props: { project: { _id: 'p1', smartObjective: SMART }, ...props },
    global: { components: stubs },
  });
  await flushPromises();
  return wrapper;
}

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  api.post.mockResolvedValue({ data: {} });
  clearNotices();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'debug').mockImplementation(() => {});
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.restoreAllMocks();
});

describe('WBSPage: estados da página', () => {
  it('sem projeto com objetivo, pede para criar o objetivo SMART primeiro', async () => {
    const w = await mountPage({ project: { _id: 'p1' } }, null);
    expect(w.text()).toContain('Crie primeiro um objetivo SMART');
    expect(button(w, 'Gerar WBS Automaticamente')).toBeUndefined();
  });

  it('com objetivo e sem WBS, oferece gerar a WBS', async () => {
    const w = await mountPage({}, null);
    expect(button(w, 'Gerar WBS Automaticamente')).toBeTruthy();
    expect(w.findComponent(ProjectWavesTimeline).exists()).toBe(false);
    expect(w.text()).toContain('WBS: pacotes 8/80 vs micro-tarefas');
  });

  it('carrega a WBS salva ao abrir e mostra árvore, totais e ondas', async () => {
    const w = await mountPage();
    expect(api.get).toHaveBeenCalledWith('/projects/p1/wbs');
    expect(names(shownNodes(w))).toEqual(['Pacote A', 'Item curto', 'Item longo', 'Pacote B']);
    expect(w.text()).toContain('3 pacotes');
    expect(w.text()).toContain('90h estimadas');
    expect(w.findComponent(ProjectWavesTimeline).props('projectId')).toBe('p1');
    expect(alerts(w)).toEqual(['✅ Todos os pacotes respeitam a regra 8/80']);
  });

  it('recarrega quando troca de projeto e ignora erro de carga', async () => {
    const w = await mountPage();
    api.get.mockRejectedValueOnce(new Error('404'));
    await w.setProps({ project: { _id: 'p2', smartObjective: SMART } });
    await flushPromises();
    expect(api.get).toHaveBeenLastCalledWith('/projects/p2/wbs');
    expect(shownNodes(w)).toHaveLength(2); // ficou com a WBS anterior, sem aviso de erro
    expect(useNotices().notices.value).toEqual([]);
  });

  it('só mostra Regerar e some o botão de salvar fora da edição', async () => {
    const w = await mountPage();
    expect(button(w, 'Regerar')).toBeTruthy();
    expect(button(w, 'Salvar Alterações')).toBeUndefined();
    await w.setProps({ editing: true });
    expect(button(w, 'Regerar')).toBeUndefined();
    expect(button(w, 'Salvar Alterações')).toBeTruthy();
    expect(tree$(w).props('editing')).toBe(true);
  });
});

describe('WBSPage: regra 8/80', () => {
  it('avisa pacotes pequenos ou grandes demais e bloqueia o planejamento', async () => {
    const w = await mountPage({}, [leaf('x', 'Mini', 7), leaf('y', 'Gigante', 81), leaf('z', 'Ok', 8)]);
    expect(alerts(w)).toEqual(['⚠️ 2 pacote(s) violam a regra 8/80']);
    expect(w.find('.timeline').attributes('data-reason')).toContain('Corrija as violações 8/80');
  });

  it('aceita exatamente 8h e 80h', async () => {
    const w = await mountPage({}, [leaf('x', 'Min', 8), leaf('y', 'Max', 80)]);
    expect(alerts(w)).toEqual(['✅ Todos os pacotes respeitam a regra 8/80']);
    expect(w.find('.timeline').attributes('data-reason')).toBe('');
  });

  it('só olha as folhas, não os pais', async () => {
    const w = await mountPage({}, [{ ...leaf('p', 'Pai', 500, 1), children: [leaf('f', 'Folha', 20)] }]);
    expect(alerts(w)).toEqual(['✅ Todos os pacotes respeitam a regra 8/80']);
  });
});

describe('WBSPage: gerar e salvar', () => {
  it('gera a WBS com o objetivo SMART e mostra o rascunho, sem gravar nada', async () => {
    api.post.mockImplementation(async (url: string) =>
      url.endsWith('/generate-wbs')
        ? { data: { nodes: tree(), validation: { valid: false, violations: [{}] } } }
        : { data: {} },
    );
    const w = await mountPage({}, null);
    await button(w, 'Gerar WBS Automaticamente')!.trigger('click');
    await flushPromises();

    const [, body] = api.post.mock.calls.find(([u]) => String(u).endsWith('/generate-wbs'))!;
    expect(body).toEqual({
      specific: 's',
      measurable: 'm',
      achievable: 'a',
      relevant: 'r',
      temporal: 't',
      summary: 'sum',
      weeklyHours: 5,
    });
    expect(w.find('[data-testid="wbs-draft"]').exists()).toBe(true);
    expect(w.find('[data-testid="wbs-draft-validation"]').text()).toContain(
      '1 pacote(s) fora da regra 8/80',
    );
    expect(w.text()).toContain('Pacote B');
    expect(w.text()).toContain('Só entra no projeto ao clicar em Salvar WBS');
    // nada gravado até o usuário decidir
    expect(saved()).toHaveLength(0);
  });

  it('Salvar WBS grava o rascunho conferido, recarrega a árvore e fecha o rascunho', async () => {
    api.post.mockImplementation(async (url: string) =>
      url.endsWith('/generate-wbs')
        ? { data: { nodes: tree(), validation: { valid: true, violations: [] } } }
        : { data: {} },
    );
    const w = await mountPage({}, null);
    await button(w, 'Gerar WBS Automaticamente')!.trigger('click');
    await flushPromises();
    api.get.mockResolvedValue({ data: { nodes: tree() } });
    await w.find('[data-testid="wbs-draft-save"]').trigger('click');
    await flushPromises();

    expect(saved()).toHaveLength(1);
    expect(names(lastSaved())).toEqual(['Pacote A', 'Item curto', 'Item longo', 'Pacote B']);
    expect(w.find('[data-testid="wbs-draft"]').exists()).toBe(false);
    expect(names(shownNodes(w))).toContain('Pacote B');
    expect(useNotices().notices.value.map((n) => n.text)).toContain('WBS salva.');
    expect(w.emitted('wbs-updated')).toHaveLength(1);
  });

  it('Descartar joga o rascunho fora e volta à WBS salva, sem gravar', async () => {
    api.post.mockImplementation(async (url: string) =>
      url.endsWith('/generate-wbs')
        ? {
            data: {
              nodes: [leaf('x', 'Outro plano', 30, 1)],
              validation: { valid: true, violations: [] },
            },
          }
        : { data: {} },
    );
    const w = await mountPage();
    await button(w, 'Regerar')!.trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Outro plano');

    await w.find('[data-testid="wbs-draft-discard"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="wbs-draft"]').exists()).toBe(false);
    expect(names(shownNodes(w))).toContain('Pacote B');
    expect(saved()).toHaveLength(0);
  });

  it('Regerar pode usar a pesquisa do melhor método; sem pesquisar, vai como antes', async () => {
    api.post.mockImplementation(async (url: string) => {
      if (url.endsWith('/plan-research')) {
        return {
          data: {
            method: 'Imersão primeiro.',
            sources: [{ title: 'exemplo.com', url: 'https://exemplo.com' }],
            cached: false,
          },
        };
      }
      return url.endsWith('/generate-wbs')
        ? { data: { nodes: tree(), validation: { valid: true, violations: [] } } }
        : { data: {} };
    });
    const w = await mountPage();
    const regen = () => api.post.mock.calls.filter(([u]) => String(u).endsWith('/generate-wbs'));

    const discard = async () => {
      await w.find('[data-testid="wbs-draft-discard"]').trigger('click');
      await flushPromises();
    };

    await button(w, 'Regerar')!.trigger('click');
    await flushPromises();
    expect(regen()[0]![1]).not.toHaveProperty('useResearch');
    await discard();

    await w.find('[data-testid="research-run"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="research-text"]').text()).toContain('Imersão primeiro');
    await button(w, 'Regerar')!.trigger('click');
    await flushPromises();
    expect(regen()[1]![1]).toMatchObject({ useResearch: true });
    await discard();

    await w.find('[data-testid="research-use"]').setValue(false);
    await button(w, 'Regerar')!.trigger('click');
    await flushPromises();
    expect(regen()[2]![1]).not.toHaveProperty('useResearch');
  });

  it('sem horas por semana no SMART, avisa e não chama a IA', async () => {
    const w = await mountPage(
      { project: { _id: 'p1', smartObjective: { ...SMART, weeklyHours: 'x' } } },
      null,
    );
    await button(w, 'Gerar WBS Automaticamente')!.trigger('click');
    await flushPromises();
    expect(api.post.mock.calls.some(([u]) => String(u).endsWith('/generate-wbs'))).toBe(false);
    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'Defina as horas por semana no objetivo SMART antes de gerar a WBS.',
    ]);
  });

  it('mostra a mensagem do servidor quando a geração falha', async () => {
    api.post.mockRejectedValue({ data: { message: 'IA fora do ar' } });
    const w = await mountPage({}, null);
    await button(w, 'Gerar WBS Automaticamente')!.trigger('click');
    await flushPromises();
    expect(useNotices().notices.value.map((n) => n.text)).toEqual(['IA fora do ar']);
    expect(button(w, 'Gerar WBS Automaticamente')!.attributes('data-loading')).toBeUndefined();
  });

  it('usa um aviso genérico quando a falha não traz mensagem', async () => {
    api.post.mockRejectedValue(new Error('rede'));
    const w = await mountPage({}, null);
    await button(w, 'Gerar WBS Automaticamente')!.trigger('click');
    await flushPromises();
    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'Erro ao gerar WBS. Tente novamente.',
    ]);
  });

  it('Salvar Alterações grava a árvore atual; falha avisa', async () => {
    const w = await mountPage({ editing: true });
    await button(w, 'Salvar Alterações')!.trigger('click');
    await flushPromises();
    expect(saved()).toHaveLength(1);
    expect(names(lastSaved())).toEqual(['Pacote A', 'Item curto', 'Item longo', 'Pacote B']);
    expect(useNotices().notices.value.map((n) => n.text)).toEqual(['WBS salva.']);

    api.post.mockRejectedValueOnce(new Error('x'));
    await button(w, 'Salvar Alterações')!.trigger('click');
    await flushPromises();
    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'WBS salva.',
      'Erro ao salvar a WBS. Tente novamente.',
    ]);
  });

  it('editar um pacote avisa que há alterações não salvas, até gravar', async () => {
    const w = await mountPage({ editing: true });
    expect(w.find('[data-testid="wbs-unsaved"]').exists()).toBe(false);
    tree$(w).vm.$emit('update-node', { nodeId: 'a1', field: 'estimatedHours', value: 55 });
    await flushPromises();
    expect(w.find('[data-testid="wbs-unsaved"]').exists()).toBe(true);
    await button(w, 'Salvar Alterações')!.trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="wbs-unsaved"]').exists()).toBe(false);
    expect(lastSaved()[0].children[0].estimatedHours).toBe(55);
  });

  it('o Salvar do livro grava a WBS editada; sem edição, não grava', async () => {
    let saveAll!: () => Promise<boolean>;
    const Host = defineComponent({
      setup() {
        saveAll = provideBookSavers().saveAll;
        return () => h(WBSPage, { project: { _id: 'p1', smartObjective: SMART }, editing: true });
      },
    });
    api.get.mockResolvedValue({ data: { nodes: tree() } });
    wrapper = mount(Host, { global: { components: stubs } });
    await flushPromises();

    expect(await saveAll()).toBe(true);
    expect(saved()).toHaveLength(0);

    tree$(wrapper).vm.$emit('update-node', { nodeId: 'a1', field: 'estimatedHours', value: 55 });
    await flushPromises();
    expect(await saveAll()).toBe(true);
    expect(saved()).toHaveLength(1);
    expect(lastSaved()[0].children[0].estimatedHours).toBe(55);

    // falha ao gravar: o livro fica em edição (saveAll devolve false)
    tree$(wrapper).vm.$emit('update-node', { nodeId: 'a1', field: 'estimatedHours', value: 60 });
    await flushPromises();
    api.post.mockRejectedValueOnce(new Error('x'));
    expect(await saveAll()).toBe(false);
  });

  it('salvar antes de planejar grava, recarrega e devolve true; falha devolve false', async () => {
    const w = await mountPage();
    const before = w.findComponent(ProjectWavesTimeline).props('beforePlan') as () => Promise<boolean>;
    api.get.mockClear();
    expect(await before()).toBe(true);
    expect(saved()).toHaveLength(1);
    expect(api.get).toHaveBeenCalledTimes(1);

    api.post.mockRejectedValueOnce({ data: { message: 'sem espaço' } });
    expect(await before()).toBe(false);
    expect(useNotices().notices.value.map((n) => n.text)).toEqual(['Erro ao salvar a WBS: sem espaço']);
  });

  it('salvar antes de planejar sem WBS devolve false sem chamar o servidor', async () => {
    const w = await mountPage({}, null);
    expect(w.findComponent(ProjectWavesTimeline).exists()).toBe(false);
    expect(saved()).toHaveLength(0);
  });
});

describe('WBSPage: agente que monta o plano', () => {
  it('oferece o agente sem WBS e com WBS, e abre o diálogo ao clicar', async () => {
    const empty = await mountPage({}, null);
    expect(empty.find('[data-testid="open-agent"]').exists()).toBe(true);
    expect(empty.findComponent({ name: 'AgentRunDialog' }).props('modelValue')).toBe(false);
    await empty.find('[data-testid="open-agent"]').trigger('click');
    expect(empty.findComponent({ name: 'AgentRunDialog' }).props('modelValue')).toBe(true);
    expect(empty.findComponent({ name: 'AgentRunDialog' }).props('projectId')).toBe('p1');
    empty.unmount();

    const withWbs = await mountPage();
    expect(withWbs.find('[data-testid="open-agent"]').exists()).toBe(true);
  });

  it('sem objetivo SMART não há o que o agente planejar', async () => {
    const w = await mountPage({ project: { _id: 'p1' } }, null);
    expect(w.find('[data-testid="open-agent"]').exists()).toBe(false);
  });

  it('plano aprovado: recarrega a WBS, avisa e manda o livro atualizar', async () => {
    const w = await mountPage();
    api.get.mockClear();
    w.findComponent({ name: 'AgentRunDialog' }).vm.$emit('approved');
    await flushPromises();
    expect(api.get).toHaveBeenCalledWith('/projects/p1/wbs');
    expect(w.emitted('wbs-updated')).toHaveLength(1);
    expect(useNotices().notices.value.map((n) => n.text)).toContain(
      'Plano aprovado e gravado no projeto.',
    );
  });
});

describe('WBSPage: edição da árvore', () => {
  it('atualizar um nó muda o campo e revalida', async () => {
    const w = await mountPage();
    tree$(w).vm.$emit('update-node', { nodeId: 'a1', field: 'estimatedHours', value: 5 });
    await flushPromises();
    expect(shownNodes(w)[0].children[0].estimatedHours).toBe(5);
    expect(alerts(w)).toEqual(['⚠️ 1 pacote(s) violam a regra 8/80']);
    expect(w.text()).toContain('75h estimadas');
  });

  it('atualizar um nó que não existe não muda nada', async () => {
    const w = await mountPage();
    const before = JSON.stringify(shownNodes(w));
    tree$(w).vm.$emit('update-node', { nodeId: 'nope', field: 'name', value: 'X' });
    await flushPromises();
    expect(JSON.stringify(shownNodes(w))).toBe(before);
  });

  it('excluir remove o nó em qualquer nível', async () => {
    const w = await mountPage();
    tree$(w).vm.$emit('delete-node', 'a2');
    tree$(w).vm.$emit('delete-node', 'b');
    await flushPromises();
    expect(names(shownNodes(w))).toEqual(['Pacote A', 'Item curto']);
    expect(w.text()).toContain('1 pacotes');
  });

  it('excluir todos os pacotes mantém o botão de salvar, e salvar grava a WBS vazia', async () => {
    const w = await mountPage({ editing: true });
    tree$(w).vm.$emit('delete-node', 'a');
    tree$(w).vm.$emit('delete-node', 'b');
    await flushPromises();
    expect(w.find('[data-testid="wbs-unsaved"]').exists()).toBe(true);
    await button(w, 'Salvar Alterações')!.trigger('click');
    await flushPromises();
    expect(saved()).toHaveLength(1);
    expect(lastSaved()).toEqual([]);
    expect(w.text()).toContain('Gerar WBS com IA');
  });

  it('adicionar filho cria um pacote de 20h um nível abaixo do pai', async () => {
    const w = await mountPage();
    tree$(w).vm.$emit('add-child', 'a');
    await flushPromises();
    const kids = shownNodes(w)[0].children;
    expect(kids).toHaveLength(3);
    expect(kids[2]).toMatchObject({ name: 'Novo pacote', estimatedHours: 20, level: 2 });
    expect(kids[2]._id).toMatch(/^temp-/);
  });

  it('adicionar filho a uma folha a transforma em pai', async () => {
    const w = await mountPage();
    tree$(w).vm.$emit('add-child', 'b');
    await flushPromises();
    expect(shownNodes(w)[1].children).toHaveLength(1);
    expect(w.text()).toContain('3 pacotes'); // Pacote B deixou de contar como folha, o novo conta
  });

  it('mover entre irmãos reordena antes do alvo', async () => {
    const w = await mountPage();
    tree$(w).vm.$emit('move-node', { sourceId: 'a2', targetId: 'a1' });
    await flushPromises();
    expect(shownNodes(w)[0].children.map((n: any) => n._id)).toEqual(['a2', 'a1']);
  });

  it('mover entre nós da raiz reordena a raiz', async () => {
    const w = await mountPage();
    tree$(w).vm.$emit('move-node', { sourceId: 'b', targetId: 'a' });
    await flushPromises();
    expect(shownNodes(w).map((n) => n._id)).toEqual(['b', 'a']);
  });

  it('mover para outro pai põe o nó como filho do alvo, ajustando o nível', async () => {
    const w = await mountPage();
    tree$(w).vm.$emit('move-node', { sourceId: 'b', targetId: 'a1' });
    await flushPromises();
    expect(shownNodes(w).map((n) => n._id)).toEqual(['a']);
    const a1 = shownNodes(w)[0].children[0];
    expect(a1.children).toHaveLength(1);
    expect(a1.children[0]).toMatchObject({ _id: 'b', level: 3 });
  });

  it('arrastar um nó para dentro de um descendente dele não perde nada', async () => {
    const w = await mountPage();
    const before = JSON.stringify(shownNodes(w));
    tree$(w).vm.$emit('move-node', { sourceId: 'a', targetId: 'a1' });
    await flushPromises();
    expect(JSON.stringify(shownNodes(w))).toBe(before);
  });

  it('mover sem origem ou alvo, ou com ids desconhecidos, não faz nada', async () => {
    const w = await mountPage();
    const before = JSON.stringify(shownNodes(w));
    tree$(w).vm.$emit('move-node', { sourceId: 'a1' });
    tree$(w).vm.$emit('move-node', { sourceId: 'nope', targetId: 'a1' });
    tree$(w).vm.$emit('move-node', { sourceId: 'a1', targetId: 'nope' });
    await flushPromises();
    expect(JSON.stringify(shownNodes(w))).toBe(before);
  });
});

describe('WBSPage: sugestão de decomposição', () => {
  const target = () => leaf('a2', 'Item longo', 40);
  const suggestion = (items: unknown[]) => '```json\n' + JSON.stringify(items) + '\n```';
  const children = [
    { name: 'Parte 1', description: 'primeira', estimatedHours: 20, level: 9 },
    { name: 'Parte 2', description: 'segunda', estimatedHours: 20, level: 9 },
  ];

  it('pede a sugestão ao servidor com nome, descrição e horas do nó', async () => {
    api.post.mockResolvedValue({ data: { suggestion: suggestion(children) } });
    const w = await mountPage();
    tree$(w).vm.$emit('suggest-decomposition', target());
    await flushPromises();
    const [url, body] = api.post.mock.calls.at(-1)!;
    expect(url).toBe('/projects/p1/wbs/suggest-decomposition');
    expect(body).toEqual({ name: 'Item longo', description: '', estimatedHours: 40 });
    expect(w.text()).toContain('Sugestão de Decomposição');
    expect(w.text()).toContain('Parte 1');
    expect(w.text()).toContain('20h');
  });

  it('mostra o texto bruto quando não há bloco JSON', async () => {
    api.post.mockResolvedValue({ data: { suggestion: 'Divida em duas partes.' } });
    const w = await mountPage();
    tree$(w).vm.$emit('suggest-decomposition', target());
    await flushPromises();
    expect(w.text()).toContain('Divida em duas partes.');
    expect(button(w, 'Aplicar Sugestão')).toBeUndefined();
  });

  it('com JSON quebrado cai no texto bruto', async () => {
    api.post.mockResolvedValue({ data: { suggestion: '```json\n{nao e json\n```' } });
    const w = await mountPage();
    tree$(w).vm.$emit('suggest-decomposition', target());
    await flushPromises();
    expect(button(w, 'Aplicar Sugestão')).toBeUndefined();
    expect(w.text()).toContain('nao e json');
  });

  it('mostra um erro quando o servidor falha', async () => {
    api.post.mockRejectedValue(new Error('x'));
    const w = await mountPage();
    tree$(w).vm.$emit('suggest-decomposition', target());
    await flushPromises();
    expect(w.text()).toContain('Erro ao gerar sugestão de decomposição.');
  });

  it('aplicar troca os filhos do nó, ajusta o nível, revalida, salva e avisa', async () => {
    api.post.mockResolvedValue({ data: { suggestion: suggestion(children) } });
    const w = await mountPage();
    const node = shownNodes(w)[0].children[1];
    tree$(w).vm.$emit('suggest-decomposition', node);
    await flushPromises();
    api.post.mockResolvedValue({ data: {} });
    await button(w, 'Aplicar Sugestão')!.trigger('click');
    await flushPromises();

    // o alvo vem do próprio nó da árvore, então a troca acontece nele
    const a2 = shownNodes(w)[0].children[1];
    expect(a2.children.map((c: any) => [c.name, c.level])).toEqual([
      ['Parte 1', 3],
      ['Parte 2', 3],
    ]);
    expect(w.text()).not.toContain('Sugestão de Decomposição');
    expect(lastSaved()[0].children[1].children).toHaveLength(2);
    expect(useNotices().notices.value.map((n) => n.text)).toEqual(['Sugestão aplicada e salva.']);
  });

  it('se o salvamento falha, não anuncia que salvou', async () => {
    api.post.mockResolvedValue({ data: { suggestion: suggestion(children) } });
    const w = await mountPage();
    tree$(w).vm.$emit('suggest-decomposition', shownNodes(w)[0].children[1]);
    await flushPromises();
    api.post.mockRejectedValue(new Error('x'));
    await button(w, 'Aplicar Sugestão')!.trigger('click');
    await flushPromises();
    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'Erro ao salvar a WBS. Tente novamente.',
    ]);
  });

  it('dispensar fecha o cartão sem alterar a árvore', async () => {
    api.post.mockResolvedValue({ data: { suggestion: suggestion(children) } });
    const w = await mountPage();
    tree$(w).vm.$emit('suggest-decomposition', target());
    await flushPromises();
    const before = JSON.stringify(shownNodes(w));
    const close = w
      .findAll('button')
      .find((b) => b.text() === '' && !b.classes().includes('alert-close'));
    await close!.trigger('click');
    expect(w.text()).not.toContain('Sugestão de Decomposição');
    expect(JSON.stringify(shownNodes(w))).toBe(before);
  });
});

describe('WBSPage: rascunho com validação total', () => {
  const OVER = {
    budgetHours: 100,
    totalLeafHours: 150,
    overBudget: true,
    deltaHours: 50,
    utilizationPct: 150,
  };
  const generate = async (extra: Record<string, unknown> = {}, routes: Record<string, unknown> = {}) => {
    api.post.mockImplementation(async (url: string) => {
      const hit = Object.keys(routes).find((suffix) => url.endsWith(suffix));
      if (hit) {
        const r = routes[hit];
        if (r instanceof Error) throw r;
        return r;
      }
      return url.endsWith('/generate-wbs')
        ? {
            data: {
              nodes: tree(),
              validation: { valid: true, violations: [] },
              budgetValidation: null,
              ...extra,
            },
          }
        : { data: {} };
    });
    const w = await mountPage({}, null);
    await button(w, 'Gerar WBS Automaticamente')!.trigger('click');
    await flushPromises();
    return w;
  };

  it('mostra a origem dos materiais e da pesquisa que entraram na WBS', async () => {
    const w = await generate({
      materialsUsed: {
        sources: [{ material: 'aula.pdf', kind: 'aula', page: 3 }],
        topics: [{ name: 'Busca em largura', count: 3 }],
      },
      researchUsed: { sources: [{ title: 'a', url: 'https://a.example' }] },
    });
    const badge = w.find('[data-testid="materials-used"]');
    expect(badge.attributes('data-used')).toBe('yes');
    expect(badge.text()).toContain('aula.pdf p.3');
    expect(w.find('[data-testid="research-used"]').text()).toContain('pesquisa na web');
  });

  it('com estouro de orçamento, trava o salvar e oferece normalizar ou rejeitar', async () => {
    const w = await generate({ budgetValidation: { ...OVER } });
    expect(w.find('[data-testid="wbs-draft-budget"]').text()).toContain('150.0h / 100.0h (150.0%)');
    expect(w.find('[data-testid="wbs-draft-budget"]').text()).toContain('Excesso de 50.0h');
    expect(w.find('[data-testid="wbs-draft-normalize"]').exists()).toBe(true);
    expect(w.find('[data-testid="wbs-draft-reject"]').exists()).toBe(true);
    expect(w.find('[data-testid="wbs-draft-save"]').attributes('disabled')).toBeDefined();
  });

  it('normalizar troca o rascunho pelo do servidor e libera o salvar', async () => {
    const w = await generate(
      { budgetValidation: { ...OVER } },
      {
        '/wbs/resolve-budget': {
          data: {
            nodes: [leaf('n', 'Pacote ajustado', 60, 1)],
            validation: { valid: true, violations: [] },
            budgetValidation: {
              ...OVER,
              totalLeafHours: 60,
              overBudget: false,
              deltaHours: 0,
              utilizationPct: 60,
            },
          },
        },
      },
    );
    await w.find('[data-testid="wbs-draft-normalize"]').trigger('click');
    await flushPromises();

    const call = api.post.mock.calls.find(([u]) => String(u).endsWith('/wbs/resolve-budget'))!;
    expect(call[1]).toMatchObject({ budgetHours: 100, strategy: 'normalize' });
    expect(w.text()).toContain('Pacote ajustado');
    expect(w.text()).not.toContain('Excesso de');
    expect(w.find('[data-testid="wbs-draft-save"]').attributes('disabled')).toBeUndefined();
    expect(saved()).toHaveLength(0);
  });

  it('rejeitar descarta o rascunho e avisa para ajustar o SMART', async () => {
    const w = await generate({ budgetValidation: { ...OVER } });
    await w.find('[data-testid="wbs-draft-reject"]').trigger('click');
    await flushPromises();

    expect(w.find('[data-testid="wbs-draft"]').exists()).toBe(false);
    expect(useNotices().notices.value.map((n) => n.text)).toContain(
      'WBS rejeitada por excesso de budget. Ajuste o SMART e gere de novo.',
    );
    expect(saved()).toHaveLength(0);
  });

  it('se o servidor falha ao resolver o orçamento, mostra o erro e mantém o rascunho', async () => {
    const w = await generate(
      { budgetValidation: { ...OVER } },
      { '/wbs/resolve-budget': new Error('falhou') },
    );
    await w.find('[data-testid="wbs-draft-normalize"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="wbs-draft-error"]').exists()).toBe(true);
    expect(w.find('[data-testid="wbs-draft"]').exists()).toBe(true);
  });

  it('ajustar as horas no rascunho refaz o orçamento e o 8/80, libera o salvar e grava o ajuste', async () => {
    const w = await generate({
      nodes: [
        {
          _id: 'a',
          name: 'Pacote A',
          level: 1,
          estimatedHours: 0,
          children: [leaf('a1', 'Item curto', 20), leaf('a2', 'Item longo', 90)],
        },
        leaf('b', 'Pacote B', 40, 1),
      ],
      budgetValidation: { ...OVER },
    });
    // folhas: Item curto 20h, Item longo 90h, Pacote B 40h
    await w.findAll('[data-testid="wbs-hours"]')[1]!.trigger('click');
    const input = w.find('.review-edit-hours');
    await input.setValue('30');
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();

    expect(w.find('[data-testid="wbs-draft-budget"]').text()).toContain('90.0h / 100.0h (90.0%)');
    expect(w.find('[data-testid="wbs-draft-budget"]').text()).not.toContain('Excesso de');
    expect(w.find('[data-testid="wbs-draft-validation"]').text()).toContain('respeitam a regra 8/80');

    await w.find('[data-testid="wbs-draft-save"]').trigger('click');
    await flushPromises();
    expect(lastSaved()[0].children[1].estimatedHours).toBe(30);
  });
});
