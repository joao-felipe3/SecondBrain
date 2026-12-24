import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitAll } from '~/composables/ui/useUndo';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import {
  LOOT_MIN_DIFFICULTY,
  deservesLoot,
  draftFromTask,
  lootEmblem,
  lootRarity,
  offerLootFor,
  parseTags,
  resetLootState,
  useLoot,
} from '~/composables/useLoot';
import { closedCycleOf, useCycles, type Cycle } from '~/composables/useCycles';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import LootOfferDialog from '~/features/loot/components/LootOfferDialog.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import ProjectCyclePanel from '~/features/projects/components/ProjectCyclePanel.vue';
import { useProjectStore } from '~/stores/project';
import LootBurst from '~/features/loot/components/LootBurst.vue';
import { resetLootDrops, useLootDrops } from '~/features/loot/composables/useLootDrops';

const DROP = {
  id: 'loot.drop:t1',
  rarity: 'raro' as const,
  kind: 'coins' as const,
  itemId: null,
  coins: 60,
  xp: 0,
  taskName: 'Escrever o capítulo',
  at: null,
};
import { usePlayerStore } from '~/stores/player';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const notice = vi.hoisted(() => ({ notify: vi.fn(), dismissNotice: vi.fn() }));
vi.mock('~/composables/ui/useNotice', () => notice);
const confirm = vi.hoisted(() => ({ askConfirm: vi.fn() }));
vi.mock('~/composables/ui/useConfirm', () => confirm);

const stubs = {
  'v-dialog': { template: '<div><slot /></div>', props: ['modelValue'] },
  ScrollPanel: {
    template: '<section><slot /><slot name="footer" /></section>',
    props: ['title', 'subtitle'],
  },
};

beforeEach(() => {
  setActivePinia(createPinia());
  resetLootState();
  resetLootDrops();
  resetCharacterState();
  resetSettingsState();
  for (const fn of [http.get, http.post, http.patch, http.remove, notice.notify, confirm.askConfirm]) {
    fn.mockReset();
  }
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

const activeGame = () => {
  useCharacter().snapshot.value = { status: 'active', level: 1, xp: 0 } as any;
};

describe('loot: quando oferecer e o rascunho', () => {
  it('oferece só em tarefa difícil (3+) ou de marco', () => {
    expect(deservesLoot({ difficult: 3 })).toBe(true);
    expect(deservesLoot({ difficult: 2, milestoneId: 'm1' })).toBe(true);
    expect(deservesLoot({ difficult: 2 })).toBe(false);
    expect(deservesLoot(null)).toBe(false);
  });

  it('monta o rascunho com título, descrição, passos do checklist e projeto', () => {
    expect(
      draftFromTask({
        _id: 't1',
        name: 'Escrever o capítulo',
        description: 'Primeiro rascunho',
        checklist: [{ item: 'Esboço', completed: true }, { item: '  ' }, 'Revisar'],
        project: { _id: 'p1' },
      }),
    ).toEqual({
      title: 'Escrever o capítulo',
      note: 'Primeiro rascunho',
      steps: ['Esboço', 'Revisar'],
      tags: [],
      sourceTaskId: 't1',
      sourceTaskName: 'Escrever o capítulo',
      projectId: 'p1',
    });
    expect(draftFromTask({ id: 't2', name: 'X', project: 'p9' })).toMatchObject({
      sourceTaskId: 't2',
      projectId: 'p9',
      steps: [],
      note: '',
    });
  });

  it('lê as etiquetas separadas por vírgula, sem # e sem repetir', () => {
    expect(parseTags(' Chinês, #revisão; chinês ,, ')).toEqual(['chinês', 'revisão']);
    expect(parseTags(Array.from({ length: 12 }, (_, i) => `t${i}`).join(','))).toHaveLength(8);
  });

  it('só abre a oferta com o jogo ativo', () => {
    offerLootFor({ _id: 't', name: 'Difícil', difficult: 4 });
    expect(useLoot().offer.value).toBeNull();
    activeGame();
    offerLootFor({ _id: 't', name: 'Fácil', difficult: 1 });
    expect(useLoot().offer.value).toBeNull();
    offerLootFor({ _id: 't', name: 'Difícil', difficult: 4 });
    expect(useLoot().offer.value?.title).toBe('Difícil');
  });

  it('o store das tarefas oferece o loot ao concluir uma tarefa difícil', async () => {
    activeGame();
    // o refresh atrasado do jogador reativaria o Pinia deste teste no meio de outro
    vi.spyOn(usePlayerStore(), 'refreshSoon').mockImplementation(() => undefined as any);
    const store = useTaskStore();
    store.tasks = [{ _id: 't1', name: 'Difícil', status: 'doing' }] as any;
    const useApiModule = await import('~/composables/api/useApi');
    vi.spyOn(useApiModule, 'useApi').mockReturnValue({
      patch: vi.fn().mockResolvedValue({
        data: { _id: 't1', name: 'Difícil', difficult: 4, status: 'done', isConcluded: true },
        error: null,
      }),
    } as any);
    await store.concludeTask('t1');
    await commitAll();
    expect(useLoot().offer.value?.title).toBe('Difícil');
  });
});

describe('useLoot: guardar, listar e apagar', () => {
  it('guarda e avisa se virou modelo (ou por que não)', async () => {
    http.post.mockResolvedValueOnce({ _id: 'l1', title: 'Pacote', templateId: 'tpl' });
    const draft = { ...draftFromTask({ _id: 't', name: 'Pacote' }), tags: ['a'] };
    expect(await useLoot().saveLoot(draft, 'u')).toMatchObject({ _id: 'l1' });
    expect(http.post).toHaveBeenCalledWith('/loot/u', {
      title: 'Pacote',
      note: '',
      steps: [],
      tags: ['a'],
      sourceTaskId: 't',
      sourceTaskName: 'Pacote',
    });
    expect(notice.notify.mock.calls[0]![0]).toContain('Também virou modelo de tarefa');

    http.post.mockResolvedValueOnce({
      _id: 'l2',
      title: 'P2',
      templateId: null,
      templateError: 'Já existe',
    });
    await useLoot().saveLoot(draft, 'u');
    expect(notice.notify.mock.calls[1]![0]).toContain('Não deu para criar o modelo: Já existe');
  });

  it('busca com texto e etiqueta na URL', async () => {
    http.get.mockResolvedValue([]);
    await useLoot().fetchLoot({ q: ' tons ', tag: 'chinês' }, 'u');
    expect(http.get).toHaveBeenCalledWith('/loot/u?q=tons&tag=chin%C3%AAs');
    await useLoot().fetchLoot({}, 'u');
    expect(http.get).toHaveBeenLastCalledWith('/loot/u');
  });
});

describe('LootOfferDialog', () => {
  it('vem preenchido, guarda com passos e etiquetas, comemora e fecha', async () => {
    vi.useFakeTimers();
    activeGame();
    offerLootFor({
      _id: 't1',
      name: 'Escrever o capítulo',
      difficult: 4,
      checklist: [{ item: 'Esboço' }, { item: 'Revisar' }],
    });
    http.post.mockResolvedValue({ _id: 'l1', title: 'Escrever o capítulo', templateId: 'tpl' });
    useLootDrops().pendingDrop.value = DROP;
    const w = mount(LootOfferDialog, { global: { stubs } });
    const vm = w.vm as any;
    expect(vm.draft.title).toBe('Escrever o capítulo');
    expect(vm.canSaveModel).toBe(true);
    vm.revealed = true;
    expect(vm.stepsText).toBe('Esboço\nRevisar');
    vm.tagsText = 'escrita, #livro';
    vm.stepsText = 'Esboço\n\nRevisar\nPublicar';

    const saving = vm.save();
    await vi.advanceTimersByTimeAsync(10);
    expect(http.post.mock.calls[0]![1]).toMatchObject({
      steps: ['Esboço', 'Revisar', 'Publicar'],
      tags: ['escrita', 'livro'],
    });
    expect(w.findComponent(LootBurst).exists()).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    await saving;
    expect(useLoot().offer.value).toBeNull();
    expect(useLootDrops().pendingDrop.value).toBeNull();
  });

  it('"Agora não" fecha sem guardar; sem título não guarda', async () => {
    activeGame();
    offerLootFor({ _id: 't1', name: 'X', difficult: 5 });
    useLootDrops().pendingDrop.value = { ...DROP, taskName: 'X' };
    const w = mount(LootOfferDialog, { global: { stubs } });
    const vm = w.vm as any;
    vm.draft.title = '  ';
    expect(vm.canSave).toBe(false);
    await vm.save();
    expect(http.post).not.toHaveBeenCalled();
    vm.close();
    expect(useLoot().offer.value).toBeNull();
    expect(useLootDrops().pendingDrop.value).toBeNull();
  });

  it('mostra o prêmio sorteado e só oferece o modelo da mesma missão', async () => {
    offerLootFor({ _id: 't9', name: 'Outra missão', difficult: 4 });
    useLootDrops().pendingDrop.value = DROP;
    const w = mount(LootOfferDialog, { global: { stubs } });
    expect(w.text()).toContain('+60 moedas');
    expect(w.text()).toContain('Raro');
    expect((w.vm as any).canSaveModel).toBe(false);
    expect(w.find('.lo-link').exists()).toBe(false);
  });
});

describe('LootLibrary: coleção de butins', () => {
  it('abre na coleção e lista os butins ganhos, com o melhor e os itens que faltam', async () => {
    http.get.mockResolvedValue([
      {
        id: 'loot.drop:b',
        rarity: 'epico',
        kind: 'coins',
        itemId: null,
        coins: 120,
        xp: 0,
        taskName: 'Missão B',
        at: '2026-12-06T12:00:00.000Z',
      },
      {
        id: 'loot.drop:a',
        rarity: 'incomum',
        kind: 'xp',
        itemId: null,
        coins: 0,
        xp: 20,
        taskName: 'Missão A',
        at: null,
      },
    ]);
    const w = mount(LootLibrary, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    expect(w.find('.ll-tab.is-active').text()).toBe('Butins');
    expect(w.findAll('.lc-drop')).toHaveLength(2);
    expect(w.text()).toContain('+120 moedas');
    expect(w.text()).toContain('+20 XP');
    expect(w.text()).toContain('melhor: Épico');
    expect(w.findAll('.lc-item').length).toBeGreaterThan(0);
  });

  it('sem butim, diz como ganhar o primeiro', async () => {
    http.get.mockResolvedValue([]);
    const w = mount(LootLibrary, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    expect(w.text()).toContain('Nenhum butim ainda');
  });

  it('com o butim desligado, diz onde ligar e continua mostrando o que já foi ganho', async () => {
    useSettings().settings.value = { lootDropsEnabled: false } as any;
    http.get.mockResolvedValue([DROP]);
    const w = mount(LootLibrary, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    expect(w.text()).toContain('O butim está desligado');
    expect(w.text()).not.toContain('Nenhum butim ainda');
    expect(w.findAll('.lc-drop')).toHaveLength(1);
  });
});

describe('LootLibrary', () => {
  const loot = (over: Record<string, unknown> = {}) => ({
    _id: 'l1',
    title: 'Tons',
    note: 'Com áudio',
    steps: ['Ouvir', 'Repetir'],
    tags: ['chinês'],
    sourceTaskId: 't',
    sourceTaskName: 'Estudar tons',
    projectId: 'p1',
    templateId: null,
    ...over,
  });

  it('lista, filtra por etiqueta e usa o loot numa tarefa nova', async () => {
    http.get.mockImplementation(async (url: string) =>
      url.endsWith('/tags') ? [{ tag: 'chinês', count: 1 }] : [loot()],
    );
    const w = mount(LootLibrary, { props: { modelValue: true }, global: { stubs } });
    await w.findAll('.ll-tab')[1]!.trigger('click');
    await flushPromises();
    expect(w.findAll('.ll-item')).toHaveLength(1);
    expect(w.text()).toContain('De: Estudar tons');

    await w.find('.ll-tag').trigger('click');
    await flushPromises();
    expect(http.get).toHaveBeenCalledWith(expect.stringContaining('tag=chin%C3%AAs'));

    const store = useTaskStore();
    const create = vi.spyOn(store, 'createTask').mockResolvedValue({ _id: 'new' } as any);
    await w.find('.ll-btn--main').trigger('click');
    await flushPromises();
    expect(create).toHaveBeenCalledWith({
      name: 'Tons',
      description: 'Com áudio',
      checklist: [
        { item: 'Ouvir', completed: false, order: 0 },
        { item: 'Repetir', completed: false, order: 1 },
      ],
      project: 'p1',
    });
    expect(notice.notify).toHaveBeenCalledWith('Tarefa criada a partir do loot: Tons', 'success');
  });

  it('só apaga depois de confirmar', async () => {
    http.get.mockImplementation(async (url: string) => (url.endsWith('/tags') ? [] : [loot()]));
    http.remove.mockResolvedValue({ deleted: true });
    const w = mount(LootLibrary, { props: { modelValue: true }, global: { stubs } });
    await w.findAll('.ll-tab')[1]!.trigger('click');
    await flushPromises();
    confirm.askConfirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await w.find('.ll-btn--danger').trigger('click');
    await flushPromises();
    expect(http.remove).not.toHaveBeenCalled();
    await w.find('.ll-btn--danger').trigger('click');
    await flushPromises();
    expect(http.remove).toHaveBeenCalledWith('/loot/default-user/l1');
    expect(w.findAll('.ll-item')).toHaveLength(0);
  });

  it('explica o baú vazio e como ganhar loot', async () => {
    http.get.mockResolvedValue([]);
    const w = mount(LootLibrary, { props: { modelValue: true }, global: { stubs } });
    await w.findAll('.ll-tab')[1]!.trigger('click');
    await flushPromises();
    expect(w.text()).toContain('O baú está vazio');
    expect(w.text()).toContain(`dificuldade ${LOOT_MIN_DIFFICULTY} ou mais`);
    expect(w.text()).not.toContain('marco');
  });

  it('cada loot vira um item com raridade e emblema; os passos longos se recolhem', async () => {
    const steps = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    http.get.mockImplementation(async (url: string) =>
      url.endsWith('/tags')
        ? []
        : [loot({ steps, note: 'Uma nota comprida o bastante para contar dobrado.' })],
    );
    const w = mount(LootLibrary, { props: { modelValue: true }, global: { stubs } });
    await w.findAll('.ll-tab')[1]!.trigger('click');
    await flushPromises();
    const item = w.find('.ll-item');
    expect(item.classes()).toContain('is-lendario');
    expect(item.text()).toContain('Lendário');
    expect(item.findAll('.ll-steps li')).toHaveLength(4);
    await item.find('.ll-more').trigger('click');
    expect(w.findAll('.ll-steps li')).toHaveLength(8);
    expect(w.text()).toContain('1 tesouro');
    expect(w.text()).toContain('8 passos guardados');
  });

  it('raridade pelo tanto de conhecimento guardado', () => {
    const r = (steps: number, note = '', tags: string[] = []) =>
      lootRarity({ steps: Array.from({ length: steps }, () => 'x'), note, tags }).key;
    expect(r(0)).toBe('comum');
    expect(r(1, 'curta')).toBe('incomum');
    expect(r(4)).toBe('raro');
    expect(r(4, 'uma nota com mais de quarenta letras, longa.')).toBe('epico');
    expect(r(7, 'curta', ['a', 'b', 'c'])).toBe('lendario');
    expect(lootEmblem({ steps: ['a', 'b', 'c'], note: '' })).toBe('scroll');
    expect(lootEmblem({ steps: [], note: 'n'.repeat(60) })).toBe('tome');
    expect(lootEmblem({ steps: [], note: '' })).toBe('gem');
  });
});

describe('ciclos', () => {
  const cycle = (over: Partial<Cycle> = {}): Cycle => ({
    _id: 'c1',
    projectId: 'p1',
    number: 1,
    status: 'closed',
    keepProgress: true,
    closedAt: '2026-12-09T15:00:00.000Z',
    reopenedAt: null,
    legacy: {
      projectName: 'Chinês',
      tasksTotal: 3,
      tasksDone: 2,
      tasksOpen: 1,
      doneSample: ['Tons'],
      focusMinutes: 50,
      focusSessions: 2,
      wavesTouched: 1,
      xpEarned: 80,
      summary: ['2 de 3 tarefas concluídas.'],
      decisions: '',
      causes: 'Pouco tempo',
      learnings: '',
    },
    ...over,
  });

  it('closedCycleOf acha o ciclo ainda encerrado', () => {
    expect(closedCycleOf([cycle({ status: 'reopened' }), cycle({ _id: 'c2' })])?._id).toBe('c2');
    expect(closedCycleOf([cycle({ status: 'reopened' })])).toBeNull();
  });

  it('o painel oferece encerrar e manda o formulário; o projeto arquivado chega à lista e à tela (P-05)', async () => {
    http.get.mockResolvedValue([]);
    http.post.mockResolvedValue(cycle());
    const loadProjects = vi.spyOn(useProjectStore(), 'loadProjects').mockResolvedValue();
    const w = mount(ProjectCyclePanel, { props: { projectId: 'p1' } });
    await flushPromises();
    expect(http.get).toHaveBeenCalledWith('/cycles/default-user?projectId=p1');
    await w.find('.cycle-link').trigger('click');
    const vm = w.vm as any;
    vm.form.causes = 'Pouco tempo';
    vm.form.keepProgress = false;
    await w.find('form').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/cycles/default-user/projects/p1/close', {
      decisions: '',
      causes: 'Pouco tempo',
      learnings: '',
      keepProgress: false,
    });
    expect(w.text()).toContain('Ciclo 1 encerrado');
    expect(w.text()).toContain('O projeto está arquivado.');
    expect(w.text()).toContain('Causas: Pouco tempo');
    expect(loadProjects).toHaveBeenCalledWith(true);
    expect(w.emitted('changed')).toHaveLength(1);
  });

  it('o painel mostra o ciclo encerrado e reabre', async () => {
    http.get.mockResolvedValue([cycle()]);
    http.post.mockResolvedValue(cycle({ status: 'reopened' }));
    const loadProjects = vi.spyOn(useProjectStore(), 'loadProjects').mockResolvedValue();
    const w = mount(ProjectCyclePanel, { props: { projectId: 'p1' } });
    await flushPromises();
    expect(w.text()).toContain('Ciclo 1 encerrado');
    const reopen = w.findAll('.cycle-link').find((b) => b.text() === 'Reabrir')!;
    await reopen.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/cycles/default-user/c1/reopen');
    expect(w.text()).toContain('Encerrar o ciclo deste projeto');
    expect(loadProjects).toHaveBeenCalledWith(true);
    expect(w.emitted('changed')).toHaveLength(1);
  });

  it('some com o jogo desligado e avisa quando o servidor recusa', async () => {
    useCharacter().snapshot.value = { status: 'disabled' } as any;
    http.get.mockResolvedValue([]);
    const w = mount(ProjectCyclePanel, { props: { projectId: 'p1' } });
    await flushPromises();
    expect(w.find('.cycle-panel').exists()).toBe(false);

    http.post.mockRejectedValue({ data: { message: 'O ciclo deste projeto já está encerrado.' } });
    expect(await useCycles().closeCycle('p1', {}, 'u')).toBeNull();
    expect(notice.notify).toHaveBeenCalledWith('O ciclo deste projeto já está encerrado.', 'error');
  });
});
