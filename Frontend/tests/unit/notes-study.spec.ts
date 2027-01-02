// Notas ligadas aos estudos e cartões que saem delas (Fase 18, itens 16 e 17).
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
import { openNote, resetNotes, useNotes } from '~/composables/useNotes';
import { resetStudyOutline, type StudyOutline } from '~/composables/useStudyOutline';
import { cardsFromText } from '~/composables/utils/noteCards';
import type { Note } from '~/composables/utils/notes';
import { searchEntities } from '~/composables/utils/search';
import AcademyCardOrigin from '~/features/academy/components/AcademyCardOrigin.vue';
import NotesPanel from '~/features/notes/components/NotesPanel.vue';

const note = (id: string, extra: Partial<Note> = {}): Note => ({
  id,
  title: '',
  body: 'Premissa: o ponto de partida',
  isPrivate: false,
  areaId: null,
  links: [],
  version: 1,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  deletedAt: null,
  ...extra,
});
const track = (id: string, title: string, extra: Partial<StudyOutline> = {}): StudyOutline => ({
  id,
  title,
  projectId: null,
  status: 'active',
  allowAi: true,
  useMyNotes: false,
  modules: [
    { id: `${id}-1`, title: 'Capítulo 1', status: 'pending' },
    { id: `${id}-2`, title: 'Capítulo 2', status: 'pending' },
  ],
  ...extra,
});

describe('o texto que vira cartão', () => {
  const pairs = (text: string) => cardsFromText(text).map(({ front, back }) => [front, back]);

  it('lê pergunta e resposta, e termo com definição, sem as marcas da nota', () => {
    expect(
      pairs(
        '# Lógica: parte 1\n- **Premissa**: o ponto de partida\nSilogismo – duas premissas e uma conclusão\nO que é falácia? Um erro com cara de argumento.',
      ),
    ).toEqual([
      ['Premissa', 'o ponto de partida'],
      ['Silogismo', 'duas premissas e uma conclusão'],
      ['O que é falácia?', 'Um erro com cara de argumento.'],
    ]);
  });

  it('a resposta pode vir nas linhas de baixo, até a linha em branco', () => {
    expect(pairs('Quais são as partes?\n- premissa: a base\n- conclusão\n\nOutra coisa')).toEqual([
      ['Quais são as partes?', 'premissa: a base\nconclusão'],
    ]);
  });

  it('sem nenhum par, sai um cartão com o trecho na resposta e a pergunta por escrever', () => {
    expect(pairs('Aula às 10:30 em https://exemplo.com')).toEqual([
      ['', 'Aula às 10:30 em https://exemplo.com'],
    ]);
    expect(pairs('palavra '.repeat(200))).toEqual([['', '']]);
  });
});

it('a busca acha a trilha e o capítulo certo, sem as arquivadas', () => {
  const tracks = [
    track('a', 'Lógica'),
    track('b', 'Rust'),
    track('c', 'Lógica antiga', { status: 'archived' }),
  ];
  const find = (query: string) =>
    searchEntities(query, [], [], 9, [], tracks).map(({ kind, id }) => `${kind}:${id}`);
  expect(find('logica')).toEqual(['track:a']);
  expect(find('capitulo 1')).toEqual(['module:a-1', 'module:b-1']);
  expect(find('capitulo 1 rust')).toEqual(['module:b-1']);
});

describe('na nota', () => {
  let w: VueWrapper;
  let stored: Note[];
  let tracks: StudyOutline[];
  let puts: any[];
  let posts: { path: string; body: any }[];
  let draft: unknown;
  let saved: (body: any) => unknown;
  const { notices } = useNotices();

  beforeEach(() => {
    setActivePinia(createPinia());
    window.localStorage.clear();
    openOutbox();
    resetNotes();
    resetLifeAreas();
    resetStudyOutline();
    clearNotices();
    push.mockReset();
    stored = [note('n1')];
    tracks = [track('a', 'Lógica'), track('b', 'Rust')];
    puts = [];
    posts = [];
    draft = { cards: [{ front: 'Da IA?', back: 'Sim.' }] };
    saved = ({ cards }) => ({ cards, skipped: 0 });
    request.mockReset();
    request.mockImplementation(async (path: string, options: any = {}) => {
      if (path === '/notes') return stored;
      if (path === '/academy/outline') return tracks;
      if (path.startsWith('/academy/')) {
        posts.push({ path, body: options.body });
        if (path.endsWith('/draft')) return draft;
        if (path.endsWith('/note-cards')) return saved(options.body);
        tracks = tracks.map((one) =>
          path.endsWith(one.id) ? { ...one, ...options.body.privacy } : one,
        );
        return {};
      }
      if (!path.startsWith('/notes/')) return [];
      const id = path.slice('/notes/'.length);
      puts.push({ id, ...options.body });
      const { base, editor: _editor, at, deleted: _deleted, ...content } = options.body;
      return { note: note(id, { ...content, version: base + 1, updatedAt: at }), other: null };
    });
  });
  afterEach(() => {
    w?.unmount();
    vi.restoreAllMocks();
  });

  const show = async (id = 'n1') => {
    await openNote(id);
    w = mount(NotesPanel, { attachTo: document.body });
    await flushPromises();
  };
  const button = (text: string) => w.findAll('button').find((b) => b.text().includes(text))!;
  const press = async (text: string) => {
    await button(text).trigger('click');
    await flushPromises();
  };
  const fronts = () =>
    w.findAll('ol li').map((li) => (li.find('textarea').element as HTMLTextAreaElement).value);

  it('mostra o módulo ligado com a trilha dele, e tocar nele abre a Academia ali', async () => {
    stored = [
      note('n1', {
        links: [
          { kind: 'module', id: 'b-2' },
          { kind: 'track', id: 'sumiu' },
        ],
      }),
    ];
    await show();
    expect(w.findAll('.chip .go').map((chip) => chip.text())).toEqual([
      '📖Capítulo 2 · Rust',
      '🎓Trilha apagada',
    ]);
    await w.find('.chip .go').trigger('click');
    expect(push).toHaveBeenCalledWith({
      path: '/academy',
      query: { trilha: 'b', roteiro: 'b-2' },
      force: true,
    });
  });

  it('a prévia começa no módulo da nota; o que foi aceito é guardado, e o descartado não', async () => {
    stored = [
      note('n1', {
        body: 'Premissa: a base\nConclusão: o fim\nRuído: nada',
        links: [{ kind: 'module', id: 'a-2' }],
      }),
    ];
    await show();
    await press('Virar cartões');
    const selects = w.findAll('select').map((s) => (s.element as HTMLSelectElement).value);
    expect(selects).toEqual(['a', 'a-2']);
    await w.find('[aria-label="Descartar o cartão 3"]').trigger('click');
    await w.find('ol li textarea').setValue('O que é premissa?');
    await press('Guardar 2 cartões');
    expect(posts).toEqual([
      {
        path: '/academy/tracks/a/note-cards',
        body: {
          noteId: 'n1',
          moduleId: 'a-2',
          cards: [
            { front: 'O que é premissa?', back: 'a base', source: 'manual' },
            { front: 'Conclusão', back: 'o fim', source: 'manual' },
          ],
        },
      },
    ]);
    expect(notices.value.at(-1)!.text).toContain('2 cartões na revisão de “Lógica”');
    // de volta à nota, que já apontava para o módulo
    expect(w.find('.note-cards').exists()).toBe(false);
    expect(puts).toHaveLength(0);
  });

  it('sem ligação a pessoa escolhe a trilha, e a nota passa a apontar para ela', async () => {
    await show();
    await press('Virar cartões');
    expect(button('Guardar').attributes('disabled')).toBeDefined();
    await w.find('select').setValue('b');
    await press('Guardar 1 cartão');
    expect(posts[0]!.body.moduleId).toBeNull();
    expect(puts.at(-1).links).toEqual([{ kind: 'track', id: 'b' }]);
  });

  it('a IA só é oferecida com a chave da trilha, e o que a pessoa mexeu fica', async () => {
    stored = [note('n1', { links: [{ kind: 'track', id: 'a' }] })];
    await show();
    await press('Virar cartões');
    expect(button('Sugerir com a IA')).toBeUndefined();
    await press('Usar as minhas notas nesta trilha');
    expect(posts.at(-1)).toEqual({
      path: '/academy/tracks/a',
      body: { privacy: { useMyNotes: true } },
    });
    await press('Sugerir com a IA');
    expect(posts.at(-1)!.body).toMatchObject({ noteId: 'n1', moduleId: null });
    expect(fronts()).toEqual(['Da IA?']);

    await w.find('ol li textarea').setValue('Minha?');
    await press('Sugerir com a IA');
    expect(fronts()).toEqual(['Minha?', 'Da IA?']);
    await press('Guardar 2 cartões');
    expect(posts.at(-1)!.body.cards.map(({ source }: any) => source)).toEqual(['ai', 'ai']);
  });

  it('da nota particular os cartões saem à mão, sem oferta de IA', async () => {
    tracks = [track('a', 'Lógica', { useMyNotes: true })];
    stored = [note('n1', { isPrivate: true })];
    await show();
    await press('Virar cartões');
    expect(w.text()).toContain('A nota é particular');
    expect(button('Sugerir com a IA')).toBeUndefined();
    expect(button('Usar as minhas notas')).toBeUndefined();
    await press('Guardar 1 cartão');
    expect(posts).toHaveLength(1);
  });

  it('com erro ao guardar, tudo continua na prévia; sair não perde o que foi escrito', async () => {
    tracks = [track('a', 'Lógica')];
    saved = () => {
      throw new Error('fora do ar');
    };
    await show();
    await press('Virar cartões');
    await w.find('ol li textarea').setValue('Escrevi isto?');
    await press('Guardar 1 cartão');
    expect(notices.value.at(-1)).toMatchObject({ type: 'error' });
    expect(fronts()).toEqual(['Escrevi isto?']);

    // sair não perde o que foi escrito, nem fechando a janela
    await press('Voltar à nota');
    w.unmount();
    await show();
    await press('Virar cartões');
    expect(fronts()).toEqual(['Escrevi isto?']);
    await w.find('[aria-label="Descartar o cartão 1"]').trigger('click');
    await press('Voltar à nota');
    await press('Virar cartões');
    expect(fronts()).toEqual(['Premissa']);
  });

  it('sem trilha nenhuma, diz onde criar a primeira', async () => {
    tracks = [];
    await show();
    await press('Virar cartões');
    expect(w.find('.note-cards').text()).toContain('Crie a primeira na Academia');
  });

  it('o cartão mostra a nota de onde veio e a abre; apagada a nota, some', async () => {
    w = mount(AcademyCardOrigin, { props: { noteId: 'n1' } });
    await flushPromises();
    expect(w.text()).toContain('Premissa: o ponto de partida');
    await w.find('button').trigger('click');
    await flushPromises();
    expect(useNotes().opened.value?.id).toBe('n1');
    await w.setProps({ noteId: 'sumiu' });
    expect(w.find('button').exists()).toBe(false);
  });
});
