import { describe, expect, it } from 'vitest';
import { SEARCH_LIMIT, normalizeText, searchEntities } from '~/composables/utils/search';
import type { TaskLike } from '~/models/Task';

const task = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  _id: id,
  name,
  ...extra,
});
const project = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  _id: id,
  name,
  ...extra,
});
const ids = (hits: { kind: string; id: string }[]) => hits.map((h) => `${h.kind}:${h.id}`);

describe('normalizeText', () => {
  it('tira acento, caixa e espaços sobrando', () => {
    expect(normalizeText('  Lição   de CHINÊS  ')).toBe('licao de chines');
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(42)).toBe('42');
  });
});

describe('searchEntities', () => {
  it('consulta vazia ou só espaços não devolve nada', () => {
    expect(searchEntities('', [task('1', 'a')], [])).toEqual([]);
    expect(searchEntities('   ', [task('1', 'a')], [])).toEqual([]);
  });

  it('acha ignorando acento e caixa, no nome e na descrição', () => {
    const tasks = [
      task('1', 'Lição de chinês'),
      task('2', 'Outra', { description: 'revisar CHINES' }),
      task('3', 'x'),
    ];
    expect(ids(searchEntities('chines', tasks, []))).toEqual(['task:1', 'task:2']);
    expect(ids(searchEntities('LICAO', tasks, []))).toEqual(['task:1']);
  });

  it('exige todas as palavras, em qualquer ordem, no nome ou na descrição', () => {
    const tasks = [
      task('1', 'Ler capítulo cinco'),
      task('2', 'Ler', { description: 'capítulo seis' }),
      task('3', 'Escrever capítulo'),
    ];
    expect(ids(searchEntities('ler capitulo', tasks, []))).toEqual(['task:1', 'task:2']);
    expect(ids(searchEntities('capitulo ler', tasks, []))).toEqual(['task:1', 'task:2']);
    expect(ids(searchEntities('ler zzz', tasks, []))).toEqual([]);
  });

  it('o nome vale mais que a descrição, e nome igual ou começando pela consulta vem na frente', () => {
    const tasks = [
      task('desc', 'Zebra', { description: 'estudar tomate' }),
      task('meio', 'Comprar tomate'),
      task('inicio', 'Tomate seco'),
      task('exato', 'Tomate'),
    ];
    expect(ids(searchEntities('tomate', tasks, []))).toEqual([
      'task:exato',
      'task:inicio',
      'task:meio',
      'task:desc',
    ]);
  });

  it('começo de palavra do nome pontua mais que o meio da palavra', () => {
    // o nome do meio da palavra é mais curto: só o bônus de "começo de palavra" põe o outro na frente
    const tasks = [task('a', 'Superestudo'), task('b', 'Aula de estudo')];
    expect(ids(searchEntities('estudo', tasks, []))).toEqual(['task:b', 'task:a']);
  });

  it('cada palavra que abre o nome soma pontos (consulta com várias palavras)', () => {
    const tasks = [task('c', 'Aula de estudo de chines'), task('a', 'Estudo de chines avancado')];
    expect(ids(searchEntities('estudo chines', tasks, []))).toEqual(['task:a', 'task:c']);
  });

  it('com a mesma pontuação, o nome mais curto vem antes', () => {
    const tasks = [task('longo', 'Casa de campo'), task('curto', 'Casa azul')];
    expect(ids(searchEntities('casa', tasks, []))).toEqual(['task:curto', 'task:longo']);
  });

  it('projetos entram na busca e, com o mesmo nome, vêm antes da tarefa', () => {
    const hits = searchEntities('chines', [task('t', 'Chinês')], [project('p', 'Chinês')]);
    expect(ids(hits)).toEqual(['project:p', 'task:t']);
    expect(hits[0]!.subtitle).toBe('Projeto');
  });

  it('a segunda linha da tarefa traz o projeto e o status', () => {
    const hits = searchEntities(
      'aula',
      [task('t', 'Aula 1', { project: 'p', status: 'doing' })],
      [project('p', 'Chinês')],
    );
    expect(hits[0]!.subtitle).toBe('Chinês · Em andamento');
    const noProject = searchEntities('aula', [task('t', 'Aula 1')], []);
    expect(noProject[0]!.subtitle).toBe('A fazer');
  });

  it('tarefa concluída vale menos que a aberta de mesmo nome', () => {
    const tasks = [task('feita', 'Estudar', { isConcluded: true }), task('aberta', 'Estudar')];
    const hits = searchEntities('estudar', tasks, []);
    expect(ids(hits)).toEqual(['task:aberta', 'task:feita']);
    expect(hits[1]!.subtitle).toBe('Concluída');
  });

  it('empate vai para o nome mais curto e depois para a ordem alfabética', () => {
    const tasks = [task('1', 'Beta casa'), task('2', 'Alfa casa'), task('3', 'Casa')];
    // "casa" é exato em "Casa"; nos outros dois empata e desempata pela ordem alfabética
    expect(ids(searchEntities('casa', tasks, []))).toEqual(['task:3', 'task:2', 'task:1']);
  });

  it('esconde o modelo de tarefa recorrente, mas mostra as ocorrências', () => {
    const tasks = [
      task('modelo', 'Meditar', { recurringRule: { frequency: 'daily' }, isRecurringInstance: false }),
      task('hoje', 'Meditar', {
        recurringRule: { frequency: 'daily' },
        isRecurringInstance: true,
        parentRecurringId: 'modelo',
      }),
    ];
    expect(ids(searchEntities('meditar', tasks, []))).toEqual(['task:hoje']);
  });

  it('ignora itens sem id e aceita `id` no lugar de `_id`', () => {
    const tasks = [{ name: 'Sem id' }, { id: 'x1', name: 'Com id' }];
    expect(ids(searchEntities('id', tasks, [{ name: 'Projeto sem id' }]))).toEqual(['task:x1']);
  });

  it('limita o número de resultados', () => {
    const tasks = Array.from({ length: 30 }, (_, i) => task(String(i), `Tarefa ${i}`));
    expect(searchEntities('tarefa', tasks, [])).toHaveLength(SEARCH_LIMIT);
    expect(searchEntities('tarefa', tasks, [], 3)).toHaveLength(3);
  });

  it('não mostra tarefa guardada ou arquivada, só a que já foi cumprida', () => {
    const tasks: TaskLike[] = [
      { _id: 'a', name: 'Mesa', shelf: 'parked' },
      { _id: 'b', name: 'Mesa', shelf: 'archived' },
      { _id: 'c', name: 'Mesa', shelf: 'archived', isConcluded: true },
      { _id: 'd', name: 'Mesa', shelf: 'paused' },
    ];
    expect(ids(searchEntities('mesa', tasks, [])).sort()).toEqual(['task:c', 'task:d']);
  });

  it('listas ausentes não quebram', () => {
    expect(searchEntities('a', undefined as any, undefined as any)).toEqual([]);
  });
});

describe('searchEntities e as notas', () => {
  const note = {
    id: 'n1',
    title: 'Portão da casa',
    body: 'Chamar o serralheiro',
    tags: ['Reforma'],
    isPrivate: false,
    areaId: null,
    version: 1,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    deletedAt: null,
  };

  it('acha pelo título, pelo texto e pela etiqueta', () => {
    for (const query of ['portao', 'serralheiro', 'reforma']) {
      expect(searchEntities(query, [], [], SEARCH_LIMIT, [note])).toEqual([
        expect.objectContaining({
          kind: 'note',
          id: 'n1',
          title: 'Portão da casa',
          subtitle: 'Nota · #Reforma',
        }),
      ]);
    }
    expect(searchEntities('mercado', [], [], SEARCH_LIMIT, [note])).toEqual([]);
  });
});

describe('searchEntities: compromissos e vencimentos', () => {
  const commitment = (id: string, name: string, on: string, place: string | null = null) => ({
    id,
    name,
    place,
    note: null,
    startMinute: 14 * 60 + 5,
    repeats: false,
    on,
  });
  const due = (id: string, name: string, closed = false) => ({
    id,
    name,
    kind: 'document' as const,
    dueOn: '2027-03-10',
    everyMonths: null,
    noticeDays: 30,
    note: null,
    doneOn: closed ? '2026-12-01' : null,
    closed,
  });
  const find = (query: string) =>
    searchEntities(query, [], [], SEARCH_LIMIT, [], [], {
      commitments: [
        commitment('passou', 'Dentista antigo', '2026-01-05'),
        commitment('vem', 'Dentista novo', '2027-02-01', 'Centro'),
      ],
      dueItems: [due('feito', 'Passaporte velho', true), due('aberto', 'Passaporte')],
      today: '2027-01-02',
    });

  it('acha o compromisso pelo nome e pelo local, com o que vem antes do que passou', () => {
    expect(ids(find('dentista'))).toEqual(['commitment:vem', 'commitment:passou']);
    const [hit] = find('centro');
    expect(hit).toMatchObject({ id: 'vem', day: '2027-02-01' });
    expect(hit!.subtitle).toMatch(/^Compromisso · .+ às 14:05 · Centro$/);
  });

  it('acha o vencimento pelo nome e pelo tipo, e o resolvido fica por último', () => {
    expect(ids(find('passaporte'))).toEqual(['due:aberto', 'due:feito']);
    expect(find('documento')).toHaveLength(2);
    expect(find('passaporte')[1]!.subtitle).toBe('Documento · resolvido');
  });
});
