// Projetos no celular: um tomo por linha e um livro só, que lê e edita na mesma folha.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { answerConfirm, useConfirmState } from '~/composables/ui/useConfirm';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import PhoneLibrary from '~/features/projects/components/PhoneLibrary.vue';

const weekly = vi.hoisted(() => ({ summary: null as null | Record<string, unknown> }));
vi.mock('~/composables/useWeeklyReviewSummary', async () => {
  const { ref } = await import('vue');
  return {
    useWeeklyReviewSummary: () => {
      const summary = ref<unknown>(null);
      return { summary, reload: async () => void (summary.value = weekly.summary) };
    },
  };
});
vi.mock('vue-router', () => ({ useRouter: () => ({ beforeEach: () => () => undefined }) }));
const api = vi.hoisted(() => ({ update: vi.fn(), create: vi.fn() }));
vi.mock('~/composables/api', () => ({
  useApi: () => ({ get: async () => ({ data: [] }), remove: async () => ({}) }),
  useApiResource: () => api,
}));

const page = (name: string) => ({
  default: defineComponent({
    name,
    props: { editing: Boolean },
    emits: ['update-field'],
    setup: (props, { emit }) => {
      return () =>
        h('button', {
          class: ['stub-page', name, { editing: props.editing }],
          onClick: () => emit('update-field', 'name', 'Outro nome'),
        });
    },
  }),
});
vi.mock('~/features/projects/components/pages/GeneralInfoPage.vue', () => page('geral'));
vi.mock('~/features/projects/components/pages/SmartObjectivesPage.vue', () => page('smart'));
vi.mock('~/features/projects/components/pages/WBSPage.vue', () => page('eap'));
vi.mock('~/features/projects/components/pages/CriticalPathPage.vue', () => page('ritmo'));
vi.mock('~/features/projects/components/pages/RTMPage.vue', () => page('rtm'));
vi.mock('~/features/projects/components/pages/RiskPage.vue', () => page('riscos'));
vi.mock('~/features/projects/components/pages/WaveSchedulePage.vue', () => page('ondas'));
vi.mock('~/features/projects/components/pages/DependencyMapPage.vue', () => page('mapa'));
vi.mock('~/features/projects/components/pages/MaterialsPage.vue', () => page('fontes'));
vi.mock('~/features/projects/components/pages/ProjectChatPage.vue', () => page('conversa'));
vi.mock('~/features/projects/components/pages/YearlyGoalsPage.vue', () => page('metas'));
const { default: BookModal } = await import('~/features/projects/components/BookModal.vue');

let wrapper: VueWrapper | null = null;
const box = { template: '<div><slot /></div>' };

beforeEach(() => {
  resetPhoneLayout();
  api.update.mockReset().mockImplementation(async (_id: string, data: unknown) => ({ data }));
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Element.prototype.scrollTo = vi.fn() as never;
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  answerConfirm(false);
  vi.unstubAllGlobals();
});

describe('PhoneLibrary', () => {
  beforeEach(() => {
    weekly.summary = null;
  });

  const projects = [
    { _id: 'a', name: 'Antigo', status: 'completed', deadline: '2026-01-10' },
    { _id: 'b', name: 'TCC', status: 'in-progress', deadline: '2999-06-01', progressPercentage: 24 },
  ];

  it('mostra os abertos primeiro, com prazo e andamento, e abre o que foi tocado', async () => {
    wrapper = mount(PhoneLibrary, { props: { projects } });
    const rows = wrapper.findAll('.library-row');
    expect(rows.map((r) => r.find('.ph-card-title').text())).toEqual(['TCC', 'Antigo']);
    expect(wrapper.find('.library-shelf .heading').text()).toBe('Tomos abertos · 1');
    expect(wrapper.find('.library-closed .heading').text()).toBe('Encerrados · 1');
    expect((wrapper.find('.library-closed').element as HTMLDetailsElement).open).toBe(false);
    expect(rows[0]!.text()).toContain('01/06/2999');
    expect(rows[0]!.text()).toContain('24%');
    await rows[0]!.trigger('click');
    expect(wrapper.emitted('select-project')).toEqual([[projects[1]]]);
  });

  it('diz quanto falta ou há quanto venceu, e as horas feitas', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00'));
    try {
      wrapper = mount(PhoneLibrary, {
        props: {
          projects: [
            { _id: 'v', name: 'Vencido', status: 'pending', deadline: '2026-12-23' },
            { _id: 'h', name: 'Hoje', deadline: '2026-12-27' },
            {
              _id: 'm',
              name: 'Longe',
              deadline: '2027-04-02',
              plannedHours: 640,
              totalHoursWorked: 218,
            },
          ],
        },
      });
      const text = wrapper.findAll('.library-row').map((row) => row.text());
      expect(text[0]).toContain('venceu há 4 dias');
      expect(text[0]).toContain('Pendente');
      expect(text[1]).toContain('vence hoje');
      expect(text[2]).toContain('faltam 3 meses');
      expect(text[2]).toContain('218 de 640 h');
      expect(wrapper.find('.library-row').classes()).toContain('is-overdue');
    } finally {
      vi.useRealTimers();
    }
  });

  it('resume a estante, põe o selo do prazo e diz o ritmo que o servidor calculou', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00'));
    try {
      const rhythm = (projectId: string, remainingHours: number, requiredWeekly: number | null) => ({
        projectId,
        remainingHours,
        requiredWeekly,
      });
      weekly.summary = { retrospective: {}, projects: [rhythm('v', 13, null), rhythm('m', 400, 28.4)] };
      wrapper = mount(PhoneLibrary, {
        props: {
          projects: [
            { _id: 'v', name: 'Vencido', deadline: '2026-12-24', totalHoursWorked: 27 },
            { _id: 'm', name: 'Longe', deadline: '2027-04-02', totalHoursWorked: 96.5 },
            { _id: 's', name: 'Sem plano', deadline: '2027-01-10' },
          ],
        },
      });
      await flushPromises();
      expect(wrapper.findAll('.library-totals dd').map((d) => d.text())).toEqual([
        '3',
        '124 h',
        '10/01',
      ]);
      const rows = wrapper.findAll('.library-row');
      expect(rows.map((row) => row.find('.library-seal').text())).toEqual([
        '3atraso',
        '14dias',
        '96dias',
      ]);
      expect(rows[0]!.find('.library-pace').text()).toBe('faltam 13 h e o prazo passou');
      expect(rows[1]!.find('.library-pace').exists()).toBe(false);
      expect(rows[2]!.find('.library-pace').text()).toBe('ritmo: 28,4 h por semana');
      await wrapper.find('.library-new').trigger('click');
      expect(wrapper.emitted('create-project')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('só mostra a busca quando há muitos', async () => {
    wrapper = mount(PhoneLibrary, { props: { projects } });
    expect(wrapper.find('input').exists()).toBe(false);
    const many = Array.from({ length: 6 }, (_, i) => ({ _id: String(i), name: `Projeto ${i}` }));
    await wrapper.setProps({ projects: many });
    await wrapper.find('input').setValue('projeto 3');
    expect(wrapper.findAll('.library-row')).toHaveLength(1);
  });
});

describe('livro do projeto no celular', () => {
  async function openBook(project: Record<string, unknown>, startInEdit = false, chapter = 'geral') {
    wrapper = mount(BookModal, {
      props: { isOpen: false, project: project as never, startInEdit },
      global: {
        stubs: {
          VRow: box,
          VCol: box,
          VContainer: box,
          VSheet: box,
          DeleteProjectDialog: true,
        },
      },
    });
    await wrapper.setProps({ isOpen: true });
    await flushPromises();
    // um projeto que já existe abre no índice: entra na etapa pedida
    if (project._id && chapter) {
      await wrapper.find(`[data-chapter="${chapter}"]`).trigger('click');
      await flushPromises();
    }
    return wrapper;
  }
  const foot = (w: VueWrapper, label: string) =>
    w.findAll('.book-foot button').find((b) => b.text() === label)!;
  const saved = { _id: 'p1', name: 'TCC' };

  it('abre no índice, sem montar folha nenhuma, e vai e volta das etapas', async () => {
    const w = await openBook(saved, false, '');
    expect(w.find('.book-index').exists()).toBe(true);
    expect(w.find('.book-step').text()).toBe('Índice do tomo');
    expect(w.findAll('.index-tile')).toHaveLength(10);
    expect(w.findAll('.book-chip')).toHaveLength(0);
    expect(w.findAll('.stub-page')).toHaveLength(0);

    await w.find('[data-chapter="riscos"]').trigger('click');
    await flushPromises();
    expect(w.find('.book-name').text()).toBe('Riscos');
    expect(w.find('.book-step').text()).toBe('TCC');
    expect(w.find('.riscos').exists()).toBe(true);
    expect(w.find('.eap').exists()).toBe(false);

    await w.find('.book-back').trigger('click');
    await flushPromises();
    expect(w.find('.book-index').exists()).toBe(true);
    expect(w.emitted('close')).toBeUndefined();
    await w.find('.book-back').trigger('click');
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('numa etapa aberta, o topo mostra a posição e o tomo com os dias que faltam', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-27T10:00:00'));
    try {
      const w = await openBook({ ...saved, deadline: '2026-12-30' }, false, '');
      // o índice fica como estava
      expect(w.classes()).not.toContain('is-page-view');
      expect(w.find('.book-tome').exists()).toBe(false);

      await w.find('[data-chapter="riscos"]').trigger('click');
      await flushPromises();
      expect(w.classes()).toContain('is-page-view');
      expect(w.findAll('.book-dots i')).toHaveLength(11);
      expect(w.findAll('.book-dots i').findIndex((dot) => dot.classes('on'))).toBe(7);
      expect(w.find('.book-tome b').text()).toBe('T');
      expect(w.find('.book-tome i').text()).toBe('3');
      expect(w.find('.book-tome i').classes()).toContain('is-soon');

      await foot(w, 'Editar').trigger('click');
      expect(w.find('.book-tome').exists()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('nas etapas de duas folhas, a chave escolhe qual aparece', async () => {
    const w = await openBook(saved, false, 'caminho-critico');
    const halves = () => w.findAll('.book-half');
    expect(halves().map((b) => b.text())).toEqual(['Próximos passos', 'Prazo']);
    expect(w.classes()).toContain('is-half-1');
    await halves()[0]!.trigger('click');
    expect(w.classes()).toContain('is-half-0');
    // editando, as duas vêm juntas
    await foot(w, 'Editar').trigger('click');
    expect(halves()).toHaveLength(0);
    expect(w.classes().join(' ')).not.toContain('is-half');
  });

  it('edita e salva na mesma folha', async () => {
    const w = await openBook(saved);
    await foot(w, 'Editar').trigger('click');
    expect(w.find('.geral').classes()).toContain('editing');
    await w.find('.geral').trigger('click');
    await foot(w, 'Salvar').trigger('click');
    await flushPromises();
    expect(api.update).toHaveBeenCalledWith('p1', expect.objectContaining({ name: 'Outro nome' }));
    expect(w.emitted('updated')).toHaveLength(1);
  });

  it('se o servidor recusa, o livro segue em edição com o que foi escrito', async () => {
    api.update.mockResolvedValue({ data: null, error: new Error('recusado') });
    const w = await openBook(saved);
    await foot(w, 'Editar').trigger('click');
    await w.find('.geral').trigger('click');
    await foot(w, 'Salvar').trigger('click');
    await flushPromises();
    expect(w.emitted('updated')).toBeUndefined();
    expect(w.find('.geral').classes()).toContain('editing');
  });

  it('voltar com mudança pergunta antes de perder; sem mudança fecha direto', async () => {
    const { question } = useConfirmState();
    const w = await openBook(saved);
    await foot(w, 'Editar').trigger('click');
    await w.find('.geral').trigger('click');
    await w.find('.book-back').trigger('click');
    expect(question.value?.title).toBe('Sair sem salvar?');
    answerConfirm(false);
    await flushPromises();
    expect(w.emitted('close')).toBeUndefined();
    await foot(w, 'Cancelar').trigger('click');
    answerConfirm(true);
    await flushPromises();
    expect(foot(w, 'Editar')).toBeTruthy();
    // sem mudança, volta ao índice e depois fecha, sem perguntar
    await foot(w, '‹ Índice').trigger('click');
    await flushPromises();
    await w.find('.book-back').trigger('click');
    await flushPromises();
    expect(question.value).toBeNull();
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('ao criar, as etapas esperam o nome e cancelar fecha o livro', async () => {
    const w = await openBook({ name: '' }, true);
    expect(w.find('.book-name').text()).toBe('Novo projeto');
    expect(w.findAll('.book-chip')[1]!.attributes('disabled')).toBeDefined();
    expect(foot(w, 'Próxima ›').attributes('disabled')).toBeDefined();
    await w.find('.geral').trigger('click');
    expect(w.findAll('.book-chip')[1]!.attributes('disabled')).toBeUndefined();
    expect(w.findAll('.book-chip')[2]!.attributes('disabled')).toBeDefined();
    await foot(w, 'Cancelar').trigger('click');
    answerConfirm(true);
    await flushPromises();
    expect(w.emitted('close')).toHaveLength(1);
  });
});
