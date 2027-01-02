// Notas ligadas a projeto, tarefa e outra nota, e o trecho que vira tarefa (Fase 17B, itens 16 e 18).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: request,
}));
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRouter: () => ({ push }),
}));

import { openOutbox } from '~/composables/offline/outbox';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { resetLifeAreas } from '~/composables/useLifeAreas';
import { newLinkedNote, openNote, resetNotes, useNotes } from '~/composables/useNotes';
import { notesLinkedTo, pickedText, taskFromText, type Note } from '~/composables/utils/notes';
import LinkedNotes from '~/features/notes/components/LinkedNotes.vue';
import NotesPanel from '~/features/notes/components/NotesPanel.vue';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';
import type { Project } from '~/models/Project';
import type { Task } from '~/models/Task';

const note = (id: string, extra: Partial<Note> = {}): Note => ({
  id,
  title: '',
  body: `Texto ${id}`,
  isPrivate: false,
  areaId: null,
  links: [],
  version: 1,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  deletedAt: null,
  ...extra,
});

let stored: Note[] = [];
let puts: any[] = [];
const { notices } = useNotices();
const createTask = vi.fn();

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  openOutbox();
  resetNotes();
  resetLifeAreas();
  clearNotices();
  push.mockReset();
  stored = [];
  puts = [];
  request.mockReset();
  request.mockImplementation(async (path: string, options: any = {}) => {
    if (path === '/notes') return stored;
    if (!path.startsWith('/notes/')) return [];
    const id = path.slice('/notes/'.length);
    puts.push({ id, ...options.body });
    const { base, editor: _editor, at, deleted: _deleted, ...content } = options.body;
    return { note: note(id, { ...content, version: base + 1, updatedAt: at }), other: null };
  });
  const tasks = useTaskStore();
  tasks.tasks = [
    { _id: 't1', name: 'Comprar passagem' },
    { _id: 'h1', name: 'Comprar fruta', microTaskType: 'habit' },
  ] as Task[];
  tasks.lastLoadedAt = Date.now();
  createTask.mockReset();
  createTask.mockResolvedValue({ _id: 'nova' });
  tasks.createTask = createTask;
  const projects = useProjectStore();
  projects.projects = [
    { _id: 'p1', name: 'Viagem' },
    { _id: 'p0', name: 'Cotidiano', kind: 'routine' },
  ] as Project[];
  projects.lastLoadedAt = Date.now();
});

describe('as regras', () => {
  it('acha as notas que apontam para algo, mesmo com notas de um app antigo na lista', () => {
    const old = note('velha');
    delete old.links;
    const linked = note('n1', { links: [{ kind: 'task', id: 'x' }] });
    expect(notesLinkedTo([old, linked], { kind: 'task', id: 'x' })).toEqual([linked]);
    // o mesmo id em outro tipo não conta
    expect(notesLinkedTo([old, linked], { kind: 'project', id: 'x' })).toEqual([]);
  });

  it('o trecho vira nome, sem as marcas, e o texto inteiro vai para a descrição', () => {
    expect(taskFromText('- [ ] **Ligar** para o banco')).toEqual({ name: 'Ligar para o banco' });
    expect(taskFromText('\n# Mala\n- [x] roupa\n- [ ] remédio')).toEqual({
      name: 'Mala',
      description: 'Mala\n☑ roupa\n☐ remédio',
    });
    const long = 'palavra '.repeat(30).trim();
    const task = taskFromText(long)!;
    expect(task.name.length).toBeLessThanOrEqual(140);
    expect(task.description).toBe(long);
    expect(taskFromText(' \n---\n')).toBeNull();
  });

  it('sem seleção, vale a linha do cursor', () => {
    expect(pickedText('um\ndois\ntrês', 4, 4)).toBe('dois');
    expect(pickedText('um\ndois\ntrês', 0, 7)).toBe('um\ndois');
  });
});

describe('na nota', () => {
  let w: VueWrapper;
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => {
    w?.unmount();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const show = async (id: string) => {
    await openNote(id);
    w = mount(NotesPanel, { attachTo: document.body });
    await flushPromises();
  };
  const button = (text: string) => w.findAll('button').find((b) => b.text().includes(text))!;
  const settle = async () => {
    vi.advanceTimersByTime(800);
    await flushPromises();
  };

  it('procura, liga, abre e tira a ligação', async () => {
    stored = [note('n1'), note('n2', { body: 'Comprar mala' })];
    await show('n1');
    await button('+ Ligar').trigger('click');
    const field = w.find('.search input');
    await field.setValue('comprar');
    // o hábito fica de fora
    expect(w.findAll('.search li .name').map((n) => n.text())).toEqual([
      'Comprar passagem',
      'Comprar mala',
    ]);
    await field.trigger('keydown', { key: 'Enter' });
    await settle();
    expect(puts.at(-1)).toMatchObject({ id: 'n1', links: [{ kind: 'task', id: 't1' }] });

    await button('+ Ligar').trigger('click');
    await w.find('.search input').setValue('cotidiano');
    expect(w.find('.search').text()).toContain('Nada encontrado');
    await w.find('.search input').setValue('viagem');
    await w.find('.search li button').trigger('click');

    await w.find('.chip .go').trigger('click');
    expect(push).toHaveBeenCalledWith({ path: '/tasks', query: { taskId: 't1' } });
    expect(useNotes().isOpen.value).toBe(false);

    await w.find('[aria-label="Tirar a ligação com “Comprar passagem”"]').trigger('click');
    await settle();
    expect(puts.at(-1).links).toEqual([{ kind: 'project', id: 'p1' }]);
  });

  it('a nota citada mostra quem a cita, e o que foi apagado pode ser tirado', async () => {
    stored = [
      note('n1', { links: [{ kind: 'task', id: 'sumiu' }] }),
      note('n2', { body: 'Roteiro', links: [{ kind: 'note', id: 'n1' }] }),
    ];
    await show('n1');
    expect(w.find('.incoming').text()).toContain('Roteiro');
    expect(w.find('.chip .go').text()).toContain('Tarefa apagada');
    expect(w.find('.chip .go').attributes('disabled')).toBeDefined();
    await w.find('.incoming .go').trigger('click');
    await flushPromises();
    expect(useNotes().opened.value?.id).toBe('n2');
  });

  it('o trecho selecionado vira tarefa com um toque, no projeto da nota, e fica ligado', async () => {
    stored = [note('n1', { body: 'Ideias\nComprar mapa', links: [{ kind: 'project', id: 'p1' }] })];
    await show('n1');
    vi.spyOn(window, 'getSelection').mockReturnValue({
      anchorNode: w.find('.note-text').element,
      toString: () => 'Comprar mapa',
    } as unknown as Selection);
    document.dispatchEvent(new Event('selectionchange'));
    await flushPromises();
    await button('Trecho vira tarefa').trigger('click');
    await flushPromises();
    expect(createTask).toHaveBeenCalledWith({ name: 'Comprar mapa', deadline: null, project: 'p1' });
    expect(puts.at(-1).links).toEqual([
      { kind: 'project', id: 'p1' },
      { kind: 'task', id: 'nova' },
    ]);
    notices.value.at(-1)!.action!.run();
    expect(push).toHaveBeenCalledWith({ path: '/tasks', query: { taskId: 'nova' } });
  });

  it('escrevendo, vale a linha do cursor; e a ligação não se perde se a nota foi fechada antes', async () => {
    stored = [note('n1', { body: 'um\ndois', isPrivate: true })];
    let finish!: (task: unknown) => void;
    createTask.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await show('n1');
    await button('Editar o texto').trigger('click');
    await flushPromises();
    await button('Virar tarefa').trigger('click');
    expect(createTask).toHaveBeenCalledWith({ name: 'dois', deadline: null });
    w.unmount();
    finish({ _id: 'nova' });
    await flushPromises();
    expect(puts.at(-1)).toMatchObject({ id: 'n1', links: [{ kind: 'task', id: 'nova' }] });
    expect(notices.value.at(-1)!.text).toContain('não é particular');
  });

  it('se a tarefa não pôde ser criada, avisa e a nota fica como estava', async () => {
    stored = [note('n1')];
    createTask.mockResolvedValue(null);
    await show('n1');
    await button('Virar tarefa').trigger('click');
    await flushPromises();
    expect(notices.value.at(-1)).toMatchObject({ type: 'error' });
    expect(puts).toHaveLength(0);
  });

  it('a nota pedida de uma tarefa nasce ligada, e vazia não é guardada', async () => {
    newLinkedNote({ kind: 'task', id: 't1' });
    w = mount(NotesPanel, { attachTo: document.body });
    await flushPromises();
    await settle();
    expect(w.find('.chip .go').text()).toContain('Comprar passagem');
    expect(puts).toHaveLength(0);
    await w.find('textarea').setValue('Ver preço na terça');
    await settle();
    expect(puts.at(-1)).toMatchObject({ base: 0, links: [{ kind: 'task', id: 't1' }] });
  });
});

describe('na tarefa e no projeto', () => {
  it('lista as notas que apontam para ele e abre a escolhida', async () => {
    const links = [{ kind: 'project' as const, id: 'p1' }];
    stored = [
      ...Array.from({ length: 5 }, (_, i) => note(`n${i}`, { links })),
      note('fora', { links: [{ kind: 'task', id: 'p1' }] }),
    ];
    const w = mount(LinkedNotes, { props: { kind: 'project', id: 'p1' } });
    await flushPromises();
    expect(w.findAll('.note')).toHaveLength(4);
    await w.findAll('.new')[1]!.trigger('click');
    expect(w.findAll('.note')).toHaveLength(5);
    await w.find('.note').trigger('click');
    await flushPromises();
    expect(useNotes().opened.value?.links).toEqual(links);
    w.unmount();
  });

  it('sem notas, só oferece escrever uma', async () => {
    const w = mount(LinkedNotes, { props: { kind: 'task', id: 't1' } });
    await flushPromises();
    expect(w.text()).toBe('📝 Escrever uma nota sobre esta tarefa');
    await w.find('button').trigger('click');
    expect(useNotes().opened.value?.links).toEqual([{ kind: 'task', id: 't1' }]);
    w.unmount();
  });
});
