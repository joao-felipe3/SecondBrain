// As notas (Fase 17B, itens 6, 15, 17 e 19): o texto, guardar sozinha, sem internet e em dois aparelhos.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: request,
}));

import { toApiError } from '~/composables/api/http';
import { checkConnection, serverAnswered, watchConnection } from '~/composables/offline/connection';
import { openOutbox, outboxItems, sendOutbox } from '~/composables/offline/outbox';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { resetLifeAreas } from '~/composables/useLifeAreas';
import {
  handleNoteShortcut,
  newNote,
  openNote,
  openNotes,
  refreshNotes,
  resetNotes,
  useNotes,
} from '~/composables/useNotes';
import {
  addCheck,
  addTag,
  allTags,
  boldText,
  continueList,
  markLines,
  noteDay,
  noteSummary,
  pinnedFirst,
  readNote,
  searchNotes,
  toggleCheck,
  trashText,
  type Note,
  type NoteEdit,
} from '~/composables/utils/notes';
import NotesPanel from '~/features/notes/components/NotesPanel.vue';
import NoteText from '~/features/notes/components/NoteText.vue';

const note = (id: string, extra: Partial<Note> = {}): Note => ({
  id,
  title: '',
  body: `Texto ${id}`,
  isPrivate: false,
  areaId: null,
  version: 1,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  deletedAt: null,
  ...extra,
});

/** Servidor de mentira: aceita tudo, soma a versão e guarda. */
const server = { up: true, notes: new Map<string, Note>(), puts: [] as any[] };
let reply: ((id: string, body: any) => unknown) | null = null;
const { notices } = useNotices();

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  openOutbox();
  resetNotes();
  resetLifeAreas();
  clearNotices();
  server.up = true;
  server.notes.clear();
  server.puts = [];
  reply = null;
  request.mockReset();
  request.mockImplementation(async (path: string, options: any = {}) => {
    if (!server.up) throw toApiError(new Error('fetch failed'));
    if (path === '/life-areas') return [{ id: 'a1', name: 'Casa' }];
    if (!path.startsWith('/notes')) return [];
    const all = [...server.notes.values()];
    if (path === '/notes') return all.filter((n) => !n.deletedAt);
    if (path === '/notes/trash') return all.filter((n) => n.deletedAt);
    const id = path.slice('/notes/'.length);
    server.puts.push({ id, ...options.body });
    if (reply) return reply(id, options.body);
    const { title, body, isPrivate, areaId, tags, pinned, at, deleted } = options.body;
    const version = (server.notes.get(id)?.version ?? 0) + 1;
    const saved = note(id, {
      title,
      body,
      isPrivate,
      areaId,
      tags,
      pinned,
      version,
      updatedAt: at,
    });
    if (deleted) saved.deletedAt = at;
    server.notes.set(id, saved);
    return { note: saved, other: null };
  });
});

describe('o texto', () => {
  it('separa título, lista de marcar, lista, negrito e link', () => {
    const lines = readNote(
      '# Viagem\n- [ ] mala\n[x] **passaporte**\n- chinelo\n\nver https://a.com/x.',
    );
    expect(lines.map(({ kind, done }) => [kind, done])).toEqual([
      ['heading', false],
      ['check', false],
      ['check', true],
      ['item', false],
      ['blank', false],
      ['text', false],
    ]);
    expect(lines[2]!.spans).toEqual([{ text: 'passaporte', bold: true }]);
    expect(lines[5]!.spans).toEqual([
      { text: 'ver ' },
      { text: 'https://a.com/x', href: 'https://a.com/x' },
      { text: '.' },
    ]);
  });

  it('código malicioso aparece como texto, e só http vira link', () => {
    const body = '<img src=x onerror=alert(1)>\n<script>alert(1)</script>\njavascript:alert(1)';
    const w = mount(NoteText, { props: { body } });
    expect(w.findAll('img, script, a')).toHaveLength(0);
    expect(w.text()).toContain('<img src=x onerror=alert(1)>');
  });

  it('sem título, o nome é a primeira linha', () => {
    const body = 'Compras\n- [x] leite\n- [ ] pão';
    expect(noteSummary({ title: ' ', body })).toEqual({
      name: 'Compras',
      preview: '☑ leite\n☐ pão',
      checks: '1 de 2',
    });
    expect(noteSummary({ title: 'Casa', body }).preview).toBe('Compras\n☑ leite\n☐ pão');
  });

  it('procura por todas as palavras, sem ligar para acento', () => {
    const notes = [note('1', { title: 'Óleo do carro' }), note('2', { body: 'oleo de cozinha' })];
    expect(searchNotes(notes, 'oleo').map(({ id }) => id)).toEqual(['1', '2']);
    expect(searchNotes(notes, 'CARRO óleo').map(({ id }) => id)).toEqual(['1']);
    expect(searchNotes(notes, ' ')).toHaveLength(2);
  });

  it('etiquetas sem repetir, a busca as acha e as fixadas vêm primeiro', () => {
    expect(addTag(['Casa'], '  casa ')).toEqual(['Casa']);
    expect(addTag(['Casa'], ' ideias  soltas ')).toEqual(['Casa', 'ideias soltas']);
    const list = [note('1', { tags: ['Saúde'] }), note('2', { tags: ['saude', 'Casa'], pinned: true })];
    expect(allTags(list)).toEqual(['Casa', 'saude']);
    expect(searchNotes(list, 'casa').map(({ id }) => id)).toEqual(['2']);
    expect(pinnedFirst(list).map(({ id }) => id)).toEqual(['2', '1']);
  });

  it('marca um item sem mexer no resto e acrescenta no fim da lista', () => {
    const body = 'Compras\n- [ ] leite\n[X] pão\nfim';
    expect(toggleCheck(body, 1)).toBe('Compras\n- [x] leite\n[X] pão\nfim');
    expect(toggleCheck(body, 2)).toBe('Compras\n- [ ] leite\n[ ] pão\nfim');
    expect(toggleCheck(body, 0)).toBe(body);
    expect(addCheck(body, ' café ')).toBe('Compras\n- [ ] leite\n[X] pão\n- [ ] café\nfim');
    expect(addCheck('', 'café')).toBe('- [ ] café');
  });

  const applied = (body: string, edit: NoteEdit | null) =>
    edit && [body.slice(0, edit.start) + edit.text + body.slice(edit.end), edit.caret];

  it('Enter continua a lista, e num item vazio acaba com ela', () => {
    const at = (body: string, caret = body.length) => applied(body, continueList(body, caret));
    expect(at('- [x] leite')).toEqual(['- [x] leite\n- [ ] ', 18]);
    expect(at('a\n- um')).toEqual(['a\n- um\n- ', 9]);
    expect(at('- [ ] um\n- [ ] ')).toEqual(['- [ ] um\n', 9]);
    expect(at('- [ ] leite', 9)).toEqual(['- [ ] lei\n- [ ] te', 16]);
    expect(at('- [ ] leite', 2)).toBeNull();
    expect(at('texto')).toBeNull();
    expect(at('')).toBeNull();
  });

  it('transforma as linhas escolhidas em lista de marcar, e de volta', () => {
    const body = 'Enviar PDF\nArrumar a mala\n\nTirar o lixo';
    const [listed] = applied(body, markLines(body, 0, body.length, 'check'))!;
    expect(listed).toBe('- [ ] Enviar PDF\n- [ ] Arrumar a mala\n\n- [ ] Tirar o lixo');
    const text = listed as string;
    expect(applied(text, markLines(text, 0, text.length, 'check'))![0]).toBe(body);
    expect(applied('- leite', markLines('- leite', 3, 3, 'check'))).toEqual(['- [ ] leite', 11]);
    expect(applied('', markLines('', 0, 0, 'check'))).toEqual(['- [ ] ', 6]);
    expect(applied('um dois', boldText('um dois', 3, 7))).toEqual(['um **dois**', 11]);
    expect(applied('um ', boldText('um ', 3, 3))).toEqual(['um ****', 5]);
  });

  it('datas curtas e o prazo da lixeira', () => {
    const now = new Date(2026, 11, 25, 18);
    expect(noteDay(new Date(2026, 11, 25, 9, 5).toISOString(), now)).toBe('hoje, 09:05');
    expect(noteDay(new Date(2026, 11, 24).toISOString(), now)).toBe('24 de dez.');
    expect(noteDay(new Date(2025, 4, 3).toISOString(), now)).toContain('2025');
    const days = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
    expect(trashText(days(0), now)).toBe('some em 30 dias');
    expect(trashText(days(29.5), now)).toBe('some em 1 dia');
  });
});

describe('a janela', () => {
  let w: VueWrapper;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => {
    w?.unmount();
    vi.useRealTimers();
    watchConnection(null);
  });
  const show = async () => {
    w = mount(NotesPanel, { attachTo: document.body });
    await flushPromises();
    return w;
  };
  const button = (text: string) => w.findAll('button').find((b) => b.text().includes(text))!;
  const settle = async () => {
    vi.advanceTimersByTime(800);
    await flushPromises();
  };

  it('a nota nova abre pronta para escrever e se guarda sozinha', async () => {
    newNote();
    await show();
    const field = w.find('textarea');
    expect(document.activeElement).toBe(field.element);
    await settle();
    // vazia, não vira nota
    expect(server.puts).toHaveLength(0);

    await field.setValue('Ligar para o banco');
    expect(w.find('.status').text()).toBe('Guardando…');
    await settle();
    expect(server.puts).toEqual([
      expect.objectContaining({ body: 'Ligar para o banco', base: 0, isPrivate: false, deleted: false }),
    ]);
    expect(w.find('.status').text()).toBe('Guardada');

    await field.setValue('Ligar para o banco hoje');
    await button('Todas as notas').trigger('click');
    await flushPromises();
    // sair não espera o tempo de guardar, e a segunda vez já conhece a versão 1
    expect(server.puts[1]).toMatchObject({ body: 'Ligar para o banco hoje', base: 1 });
    expect(w.findAll('.note .name').map((n) => n.text())).toEqual(['Ligar para o banco hoje']);
  });

  it('sem internet fica no aparelho, sobrevive a fechar o app e vai uma vez só', async () => {
    watchConnection(async () => server.up);
    server.up = false;
    await checkConnection();
    newNote();
    await show();
    await w.find('textarea').setValue('um');
    await settle();
    await w.find('textarea').setValue('um dois');
    await settle();
    expect(w.find('.status').text()).toBe('Só neste aparelho, sem conexão');
    w.unmount();

    resetNotes();
    openOutbox();
    expect(useNotes().notes.value.map(({ body }) => body)).toEqual(['um dois']);

    server.up = true;
    serverAnswered();
    await sendOutbox();
    expect(server.puts.map(({ body }) => body)).toEqual(['um dois']);
    expect(outboxItems.value).toEqual([]);
    expect(useNotes().notes.value).toHaveLength(1);
  });

  it('quando outro aparelho também mudou, as duas aparecem e o aviso conta', async () => {
    server.notes.set('n1', note('n1', { body: 'leite' }));
    await openNote('n1');
    await show();
    reply = (id, { body, at }) => ({
      note: note(id, { body, version: 3, updatedAt: at }),
      other: note('n1-b', { title: '(outra versão)', body: 'leite e pão' }),
    });
    await button('Editar o texto').trigger('click');
    await w.find('textarea').setValue('leite e café');
    await settle();
    expect(useNotes().notes.value.map(({ body }) => body)).toEqual(['leite e café', 'leite e pão']);
    expect(notices.value.at(-1)?.text).toContain('As duas versões ficaram guardadas');
  });

  it('a mudança que chega de fora entra na tela, mas não por cima do que está sendo escrito', async () => {
    server.notes.set('n1', note('n1', { body: 'antes' }));
    await openNote('n1');
    await show();
    const fromOutside = async (body: string, version: number) => {
      server.notes.set('n1', note('n1', { body, version }));
      await openNote('outra que não existe');
      await openNote('n1');
      await flushPromises();
    };
    await fromOutside('do celular', 2);
    expect(w.find('.reading').text()).toBe('do celular');

    await button('Editar o texto').trigger('click');
    await w.find('textarea').setValue('escrevendo');
    server.notes.set('n1', note('n1', { body: 'do celular de novo', version: 3 }));
    refreshNotes();
    await flushPromises();
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('escrevendo');
    await settle();
    // vai com a versão que conhecia: o servidor é quem percebe e guarda as duas
    expect(server.puts.at(-1)).toMatchObject({ body: 'escrevendo', base: 2 });
  });

  it('marca itens e acrescenta outro sem entrar no texto', async () => {
    server.notes.set('n1', note('n1', { body: '- [ ] mala\n- [ ] lixo' }));
    await openNote('n1');
    await show();
    await w.findAll('.reading input')[1]!.trigger('change');
    await w.find('input[aria-label="Mais um item"]').setValue('PDF');
    await w.find('.add').trigger('submit');
    await settle();
    expect(server.puts.at(-1).body).toBe('- [ ] mala\n- [x] lixo\n- [ ] PDF');
    expect(w.find('textarea').exists()).toBe(false);
  });

  it('apagar vai para a lixeira, com desfazer; e a lixeira devolve', async () => {
    server.notes.set('n1', note('n1', { title: 'Mala' }));
    await openNote('n1');
    await show();
    await button('Apagar').trigger('click');
    await flushPromises();
    expect(useNotes().notes.value).toEqual([]);
    expect(server.puts.at(-1)).toMatchObject({ title: 'Mala', deleted: true });

    notices.value.at(-1)!.action!.run();
    await flushPromises();
    expect(useNotes().notes.value.map(({ title }) => title)).toEqual(['Mala']);

    useNotes().remove(useNotes().notes.value[0]!);
    await flushPromises();
    const trash = w.find('details');
    (trash.element as HTMLDetailsElement).open = true;
    await trash.trigger('toggle');
    await flushPromises();
    expect(trash.text()).toContain('some em 30 dias');
    await w.find('button[aria-label="Restaurar “Mala”"]').trigger('click');
    await flushPromises();
    expect(w.findAll('.note')).toHaveLength(1);
    expect(trash.text()).toContain('A lixeira está vazia');
  });

  it('esvaziar uma nota apaga, e a lixeira guarda como estava', async () => {
    server.notes.set('n1', note('n1', { body: 'texto importante' }));
    await openNote('n1');
    await show();
    await button('Editar o texto').trigger('click');
    await w.find('textarea').setValue('');
    await settle();
    expect(server.puts).toHaveLength(0);
    await button('Todas as notas').trigger('click');
    await flushPromises();
    expect(server.puts).toEqual([expect.objectContaining({ body: 'texto importante', deleted: true })]);
  });

  it('a lista procura e filtra por área, e mostra a particular', async () => {
    server.notes.set('n1', note('n1', { body: 'Trocar o óleo', areaId: 'a1' }));
    server.notes.set('n2', note('n2', { body: 'Senha do portão', isPrivate: true }));
    openNotes();
    await show();
    expect(w.findAll('.note')).toHaveLength(2);
    expect(w.find('.list').text()).toContain('🔒 particular');
    await w.find('select').setValue('a1');
    expect(w.findAll('.note .name').map((n) => n.text())).toEqual(['Trocar o óleo']);
    await w.find('select').setValue('');
    await w.find('input[type="search"]').setValue('portao');
    expect(w.findAll('.note .name').map((n) => n.text())).toEqual(['Senha do portão']);
  });

  it('fixa, põe e tira etiqueta, e a lista filtra por ela', async () => {
    server.notes.set('n1', note('n1', { body: 'Trocar o óleo', tags: ['Carro'] }));
    server.notes.set('n2', note('n2', { body: 'Pão e leite' }));
    openNotes();
    await show();
    await w.find('.chip').trigger('click');
    expect(w.findAll('.note .name').map((n) => n.text())).toEqual(['Trocar o óleo']);
    await w.find('.chip').trigger('click');

    await w.findAll('.note')[1]!.trigger('click');
    await button('Fixar').trigger('click');
    const field = w.find('input[aria-label="Nova etiqueta"]');
    await field.setValue('Mercado');
    await field.trigger('blur');
    await settle();
    expect(server.puts.at(-1)).toMatchObject({ id: 'n2', tags: ['Mercado'], pinned: true });

    await button('Todas as notas').trigger('click');
    await flushPromises();
    expect(w.findAll('.note .name').map((n) => n.text())).toEqual(['Pão e leite', 'Trocar o óleo']);
    expect(w.findAll('.chip').map((chip) => chip.text())).toEqual(['Carro', 'Mercado']);

    await w.findAll('.note')[0]!.trigger('click');
    await w.find('[aria-label="Tirar a etiqueta “Mercado”"]').trigger('click');
    await settle();
    expect(server.puts.at(-1)).toMatchObject({ id: 'n2', tags: [], pinned: true });
  });

  it('a tecla N abre uma nota nova, menos em campo de texto', () => {
    const press = (target: EventTarget, init = {}) => {
      const event = new KeyboardEvent('keydown', { key: 'n', cancelable: true, ...init });
      Object.defineProperty(event, 'target', { value: target });
      return handleNoteShortcut(event);
    };
    expect(press(document.createElement('input'))).toBe(false);
    expect(press(document.body, { ctrlKey: true })).toBe(false);
    expect(press(document.body)).toBe(true);
    expect(useNotes().opened.value).toMatchObject({ version: 0, body: '' });
    expect(press(document.body)).toBe(false);
  });
});
