import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useNotices } from '~/composables/ui/useNotice';
import { commitAll } from '~/composables/ui/useUndo';
import { useBrainDump } from '~/composables/useBrainDump';
import { addDays, dayToDeadline, todayKey } from '~/composables/utils/dayKeys';
import { useProjectStore } from '~/stores/project';
import BrainDumpDrawer from '~/features/cognitive/components/BrainDumpDrawer.vue';
import WoopCard from '~/features/cognitive/components/WoopCard.vue';
import FreshStartModal from '~/features/cognitive/components/FreshStartModal.vue';

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  remove: vi.fn(),
  fetch: vi.fn(),
  loadTasks: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    get: apiMocks.get,
    post: apiMocks.post,
    remove: apiMocks.remove,
    fetch: apiMocks.fetch,
  }),
}));

vi.mock('~/composables/useMonitoring', () => ({
  useMonitoring: () => ({
    isEnabled: ref(true),
  }),
}));

vi.mock('~/stores/task', () => ({
  useTaskStore: () => ({
    loadTasks: apiMocks.loadTasks,
  }),
}));

vi.mock('~/composables/useSettings', async () => {
  const actual = await vi.importActual<typeof import('~/composables/useSettings')>(
    '~/composables/useSettings',
  );
  return {
    ...actual,
    useSettings: () => ({
      effective: ref({
        ...actual.DEFAULT_SETTINGS,
        enabledModules: {
          woop: true,
          brainDump: true,
          deepWorkScore: true,
          variableRewards: true,
          freshStart: true,
        },
      }),
    }),
  };
});

const oneInbox = { inbox: 1, parkingLot: 0, converted: 0 };
const thought = (_id: string) => ({
  _id,
  text: 'Ligar para o banco',
  source: 'manual',
  status: 'inbox',
});
async function openDrawer() {
  useBrainDump().toggleOpen(false);
  const w = mount(BrainDumpDrawer);
  await w.find('.bd-pill').trigger('click');
  await flushPromises();
  return w;
}

describe('Fase 12 Fatia 4: BrainDumpDrawer, WoopCard e FreshStartModal', () => {
  beforeEach(() => {
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
    apiMocks.remove.mockReset();
    apiMocks.fetch.mockReset();
    apiMocks.loadTasks.mockReset();
  });

  it('BrainDumpDrawer captura pensamento e vira tarefa, com amanhã e Cotidiano já escolhidos', async () => {
    setActivePinia(createPinia());
    apiMocks.get.mockResolvedValue({
      items: [],
      counts: { inbox: 0, parkingLot: 0, converted: 0 },
    });
    apiMocks.post.mockImplementation((path: string) => {
      if (path.endsWith('/brain-dump')) {
        return Promise.resolve({
          _id: 'bd1',
          text: 'Revisar roteiro',
          source: 'manual',
          status: 'inbox',
          convertedToType: null,
          convertedToId: null,
        });
      }
      return Promise.resolve({ target: 'task', createdId: 't1' });
    });

    const w = mount(BrainDumpDrawer);
    expect(apiMocks.get).not.toHaveBeenCalled();

    await w.find('.bd-pill').trigger('click');
    await flushPromises();

    await w.find('.bd-input').setValue('Revisar roteiro');
    await w.find('.bd-form').trigger('submit');
    await flushPromises();

    expect(w.text()).toContain('Revisar roteiro');

    const toTaskBtn = w.findAll('.bd-btn').find((b) => b.text().includes('Virar Tarefa'))!;
    await toTaskBtn.trigger('click');
    await flushPromises();
    const tomorrow = addDays(todayKey(), 1);
    expect((w.find('.bd-task input').element as HTMLInputElement).value).toBe(tomorrow);
    await w.find('.bd-task').trigger('submit');
    await flushPromises();

    expect(apiMocks.post).toHaveBeenCalledWith(expect.stringContaining('/brain-dump/bd1/convert'), {
      target: 'task',
      deadline: dayToDeadline(tomorrow),
    });
    expect(apiMocks.loadTasks).toHaveBeenCalledWith(true);
    expect(w.find('.bd-task').exists()).toBe(false);
  });

  it('o ditado do app entra no campo, junto do que já estava escrito, sem capturar sozinho', async () => {
    setActivePinia(createPinia());
    apiMocks.get.mockResolvedValue({ items: [], counts: { inbox: 0, parkingLot: 0, converted: 0 } });
    const without = await openDrawer();
    expect(without.find('.bd-mic').exists()).toBe(false);
    without.unmount();

    const listen = vi.fn().mockResolvedValue({ text: 'comprar pilhas' });
    vi.stubGlobal('Capacitor', { Plugins: { Voice: { listen } } });
    try {
      const w = await openDrawer();
      await w.find('.bd-input').setValue('Mercado:');
      await w.find('.bd-mic').trigger('click');
      await flushPromises();
      expect((w.find('.bd-input').element as HTMLInputElement).value).toBe('Mercado: comprar pilhas');
      // desistir do ditado não muda nada
      listen.mockResolvedValue({ text: '' });
      await w.find('.bd-mic').trigger('click');
      await flushPromises();
      expect((w.find('.bd-input').element as HTMLInputElement).value).toBe('Mercado: comprar pilhas');
      expect(apiMocks.post).not.toHaveBeenCalled();
      w.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('o link compartilhado abre com um toque, e o trecho longo começa recolhido', async () => {
    setActivePinia(createPinia());
    const link = { ...thought('bd8'), text: 'Um artigo\nhttps://exemplo.com/a?b=1.' };
    const long = { ...thought('bd9'), text: 'palavra '.repeat(60) };
    apiMocks.get.mockResolvedValue({ items: [link, long], counts: { ...oneInbox, inbox: 2 } });
    const w = await openDrawer();
    const [first, second] = w.findAll('.bd-item');
    expect(first!.find('a').attributes()).toMatchObject({
      href: 'https://exemplo.com/a?b=1',
      rel: 'noopener noreferrer',
    });
    expect(first!.find('.thought-more').exists()).toBe(false);
    expect(second!.find('.is-folded').exists()).toBe(true);
    await second!.find('.thought-more').trigger('click');
    expect(second!.find('.is-folded').exists()).toBe(false);
    w.unmount();
  });

  it('Virar Tarefa manda o prazo e o projeto escolhidos, e só oferece projetos abertos', async () => {
    setActivePinia(createPinia());
    useProjectStore().projects = [
      { _id: 'p1', name: 'Tese' },
      { _id: 'p2', name: 'Antigo', status: 'archived' },
      { _id: 'p3', name: 'Cotidiano', kind: 'routine' },
    ] as any;
    useProjectStore().lastLoadedAt = Date.now();
    apiMocks.get.mockResolvedValue({ items: [thought('bd2')], counts: oneInbox });
    apiMocks.post.mockResolvedValue({});
    const w = await openDrawer();

    await w.findAll('.bd-btn')[0]!.trigger('click');
    await flushPromises();
    expect(w.findAll('option').map((o) => o.text())).toEqual(['Cotidiano', 'Tese']);
    await w.find('.bd-task input').setValue('2099-05-10');
    await w.find('.bd-task select').setValue('p1');
    await w.find('.bd-task').trigger('submit');
    await flushPromises();

    expect(apiMocks.post).toHaveBeenCalledWith(expect.stringContaining('/bd2/convert'), {
      target: 'task',
      deadline: dayToDeadline('2099-05-10'),
      projectId: 'p1',
    });
  });

  it('apagar um pensamento dá para desfazer; sem desfazer, o servidor apaga depois', async () => {
    setActivePinia(createPinia());
    apiMocks.get.mockResolvedValue({ items: [thought('bd3')], counts: oneInbox });
    const w = await openDrawer();

    await w.find('.bd-btn--del').trigger('click');
    expect(w.find('.bd-item').exists()).toBe(false);
    expect(w.text()).toContain('Entrada (0)');
    useNotices().notices.value.at(-1)!.action!.run();
    await flushPromises();
    expect(w.find('.bd-item').exists()).toBe(true);
    expect(w.text()).toContain('Entrada (1)');
    await commitAll();
    expect(apiMocks.remove).not.toHaveBeenCalled();

    await w.find('.bd-btn--del').trigger('click');
    await commitAll();
    expect(apiMocks.remove).toHaveBeenCalledWith(expect.stringContaining('/brain-dump/bd3'));
  });

  it('WoopCard começa fechado quando collapsible, gera plano com IA e salva como Regra Se-Então', async () => {
    const w = mount(WoopCard, {
      props: { projectId: 'p1', targetName: 'Aprender Chinês', collapsible: true },
    });
    expect(apiMocks.get).not.toHaveBeenCalled();
    expect(w.find('.woop-body').exists()).toBe(false);

    apiMocks.get.mockResolvedValue(null);
    await w.find('.woop-toggle').trigger('click');
    await flushPromises();
    expect(w.find('.woop-body').exists()).toBe(true);

    apiMocks.post.mockImplementation((path: string) => {
      if (path.endsWith('/woop/generate')) {
        return Promise.resolve({
          _id: 'w1',
          wish: 'Praticar tons todos os dias',
          outcome: 'Falar com clareza',
          obstacle: 'Cansaço à noite',
          planIf: 'eu adiar após o jantar',
          planThen: 'fazer 5 min de áudio',
          linkedRuleId: null,
        });
      }
      return Promise.resolve({
        plan: {
          _id: 'w1',
          wish: 'Praticar tons todos os dias',
          outcome: 'Falar com clareza',
          obstacle: 'Cansaço à noite',
          planIf: 'eu adiar após o jantar',
          planThen: 'fazer 5 min de áudio',
          linkedRuleId: 'rule-1',
        },
        rule: { _id: 'rule-1' },
      });
    });

    await w.find('.woop-btn--ai').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Plano preenchido.');

    await w.find('.woop-btn--rule').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Regra Se-Então ativa');
  });

  it('FreshStartModal carrega status, limita focos a 3 e aplica recomeço gentil', async () => {
    apiMocks.get.mockResolvedValue({
      dayKey: '2026-12-21',
      detected: true,
      milestoneType: 'monday',
      milestoneLabel: 'Marco de Segunda-Feira',
      staleTasks: [{ id: 's1', name: 'Tarefa atrasada', status: 'todo', late: true, postponeCount: 2 }],
      focusCandidates: [
        { id: 'f1', name: 'Foco A', status: 'doing', priority: 4 },
        { id: 'f2', name: 'Foco B', status: 'todo', priority: 3 },
        { id: 'f3', name: 'Foco C', status: 'todo', priority: 2 },
        { id: 'f4', name: 'Foco D', status: 'todo', priority: 1 },
      ],
    });
    apiMocks.post.mockResolvedValue({ archivedCount: 1, focusCount: 2, gentleResetApplied: true });

    const w = mount(FreshStartModal, { props: { open: false } });
    await w.setProps({ open: true });
    await flushPromises();

    expect(w.text()).toContain('Marco de Segunda-Feira');
    expect(w.text()).toContain('Tarefa atrasada');

    await w.find('.fs-btn--primary').trigger('click');
    await flushPromises();

    expect(apiMocks.post).toHaveBeenCalledWith(
      expect.stringContaining('/fresh-start/apply'),
      expect.objectContaining({
        archiveTaskIds: ['s1'],
        focusTaskIds: ['f1', 'f2'],
        enableGentleLoop: true,
      }),
    );
    expect(w.emitted('applied')).toBeTruthy();
  });
});
