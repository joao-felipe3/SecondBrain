/** Fase 17B, Fatia 8: as chaves de fora, a captura e o MCP do Claude (ADR-040), com o app em modo local. */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import type { OutsideKeyView } from '@src/shared/auth/outside-keys.service';
import { AuthService } from '@src/shared/auth/auth.service';

jest.setTimeout(120_000);

type Created = OutsideKeyView & { token: string };
/** A resposta vem como um evento só. */
const read = (text: string) => JSON.parse(text.slice(text.indexOf('data: ') + 6)) as Rpc;
interface Rpc {
  result?: {
    tools?: { name: string }[];
    content?: { text: string }[];
    isError?: boolean;
  };
}

const READING = ['ler_nota', 'procurar_notas'];
const ALWAYS = [
  'adicionar_modulos',
  'apagar_tarefa',
  'criar_flashcards',
  'criar_nota',
  'criar_projeto',
  'criar_tarefa',
  'criar_trilha',
  'editar_flashcard',
  'editar_modulo',
  'editar_projeto',
  'editar_tarefa',
  'guardar_na_descarga',
  'guardar_resumo',
  'ligar_estudo',
  'listar_projetos',
  'listar_trilhas',
  'procurar_tarefas',
  'ver_descarga',
  'ver_dia',
  'ver_tarefa',
  'ver_trilha',
];
const CLEANED = [
  'outside_keys',
  'notes',
  'brain_dump_items',
  'tasks',
  'projects',
  'study_tracks',
  'study_flashcards',
];

describe('Acesso de fora', () => {
  const before = process.env.AUTH_REQUIRED;
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('outside');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    process.env.AUTH_REQUIRED = 'false';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    if (before === undefined) delete process.env.AUTH_REQUIRED;
    else process.env.AUTH_REQUIRED = before;
  });
  beforeEach(async () => {
    process.env.AUTH_REQUIRED = 'false';
    for (const name of CLEANED) {
      await conn.collection(name).deleteMany({});
    }
  });

  const newKey = async (kind: string) =>
    (await http.post('/auth/keys').send({ kind, name: ' Meu PC ' }).expect(201)).body as Created;
  const keys = async () => (await http.get('/auth/keys').expect(200)).body as OutsideKeyView[];
  const rpc = (token: string, method: string, params: object = {}) =>
    http
      .post('/mcp')
      .set('Authorization', `Bearer ${token}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method, params });
  const tools = async (token: string) => {
    const { text } = await rpc(token, 'tools/list').expect(200);
    return read(text)
      .result!.tools!.map(({ name }) => name)
      .sort();
  };
  const call = async (token: string, name: string, args: object = {}) => {
    const answer = await rpc(token, 'tools/call', { name, arguments: args }).expect(200);
    const { result } = read(answer.text);
    return { failed: !result || Boolean(result.isError), text: result?.content?.[0].text ?? '' };
  };
  const data = async <T>(token: string, name: string, args: object = {}) => {
    const { failed, text } = await call(token, name, args);
    expect({ failed, text }).toMatchObject({ failed: false });
    return JSON.parse(text) as T;
  };
  const note = (id: string, body: string, isPrivate = false) =>
    http
      .put(`/notes/${id}`)
      .send({ title: '', body, isPrivate, base: 0, editor: 'pc', at: '2026-12-20T12:00:00.000Z' })
      .expect(200);

  it('o segredo só aparece ao criar, e no banco fica o hash', async () => {
    const { token, ...view } = await newKey('capture');
    expect(token).toMatch(/^sbc_[\w-]{43}$/);
    expect(view).toMatchObject({ kind: 'capture', name: 'Meu PC', readNotes: false, expired: false });
    expect(await keys()).toEqual([view]);
    expect(JSON.stringify(await conn.collection('outside_keys').find().toArray())).not.toContain(token);
    await http.post('/auth/keys').send({ kind: 'tudo', name: 'x' }).expect(400);
  });

  it('a de captura põe na Descarga, sem repetir ao reenviar, mesmo sem a API pedir senha', async () => {
    const { token, id } = await newKey('capture');
    const send = (key: string) =>
      http
        .post('/outside/brain-dump')
        .set('Authorization', `Bearer ${key}`)
        .send({ text: 'Comprar pilhas', clientId: 'captura-1', source: 'focus-intrusion' });
    await http.post('/outside/brain-dump').send({ text: 'sem chave' }).expect(401);
    await send(token).expect(204, {});
    await send(token).expect(204);
    const saved = await conn.collection('brain_dump_items').find().toArray();
    expect(saved).toEqual([expect.objectContaining({ text: 'Comprar pilhas', source: 'manual' })]);

    await rpc(token, 'tools/list').expect(401);
    const other = await newKey('capture');
    await http.delete(`/auth/keys/${id}`).expect(204);
    await send(token).expect(401);
    await send(other.token).expect(204);
  });

  it('a do Claude começa sem ler notas, e desligar vale no pedido seguinte', async () => {
    const { token, id } = await newKey('claude');
    await note('nota-comum', 'Medidas da janela');
    expect(await tools(token)).toEqual(ALWAYS);
    expect((await call(token, 'procurar_notas')).failed).toBe(true);
    expect((await call(token, 'ler_nota', { id: 'nota-comum' })).failed).toBe(true);

    await http.patch(`/auth/keys/${id}`).send({ readNotes: true }).expect(200);
    expect(await tools(token)).toEqual([...ALWAYS, ...READING].sort());
    expect((await data<{ texto: string }>(token, 'ler_nota', { id: 'nota-comum' })).texto).toBe(
      'Medidas da janela',
    );
    await http.patch(`/auth/keys/${id}`).send({ readNotes: false }).expect(200);
    expect((await call(token, 'ler_nota', { id: 'nota-comum' })).failed).toBe(true);
  });

  it('a nota particular e a da lixeira não aparecem de jeito nenhum', async () => {
    const { token, id } = await newKey('claude');
    await http.patch(`/auth/keys/${id}`).send({ readNotes: true }).expect(200);
    await note('nota-comum', 'Médico às 10h');
    await note('nota-secreta', 'Médico segredo', true);
    await note('nota-apagada', 'Médico velho');
    await conn
      .collection('notes')
      .updateOne({ body: 'Médico velho' }, { $set: { deletedAt: new Date() } });
    const found = await data<{ total: number }>(token, 'procurar_notas', { texto: 'medico' });
    expect(found).toMatchObject({ total: 1, notas: [{ id: 'nota-comum' }] });
    const missing = await call(token, 'ler_nota', { id: 'nao-existe' });
    expect(missing.failed).toBe(true);
    expect(await call(token, 'ler_nota', { id: 'nota-secreta' })).toEqual(missing);
    expect(await call(token, 'ler_nota', { id: 'nota-apagada' })).toEqual(missing);
  });

  it('a chave de captura não ganha leitura de notas', async () => {
    const { id } = await newKey('capture');
    await http.patch(`/auth/keys/${id}`).send({ readNotes: true }).expect(404);
  });

  it('cria tarefa, pensamento e nota, e o dia mostra o que vence', async () => {
    const { token } = await newKey('claude');
    const { dia } = await data<{ dia: string }>(token, 'ver_dia');
    await data(token, 'criar_tarefa', { nome: 'Pagar a luz', prazo: dia });
    expect(await data(token, 'criar_tarefa', { nome: 'Ler o manual' })).toEqual({
      criada: 'Ler o manual',
      projeto: 'Cotidiano',
      prazo: null,
    });
    expect(await data(token, 'ver_dia')).toMatchObject({
      vencemNoDia: [{ nome: 'Pagar a luz', projeto: 'Cotidiano', prazo: dia }],
      totalDeAtrasadas: 0,
    });
    // a sem prazo vem depois
    expect(await data(token, 'procurar_tarefas', {})).toMatchObject({
      total: 2,
      tarefas: [{ nome: 'Pagar a luz' }, { nome: 'Ler o manual', prazo: null }],
    });
    expect(await data(token, 'listar_projetos')).toEqual([
      expect.objectContaining({ nome: 'Cotidiano', tarefasAbertas: 2 }),
    ]);

    await data(token, 'guardar_na_descarga', { texto: 'Ideia solta' });
    expect(await data(token, 'ver_descarga')).toMatchObject({
      total: 1,
      pensamentos: [{ texto: 'Ideia solta' }],
    });
    await data(token, 'criar_nota', { titulo: 'Receita', texto: '- ovos', area: 'casa' });
    expect((await http.get('/notes').expect(200)).body).toEqual([
      expect.objectContaining({ title: 'Receita', body: '- ovos', isPrivate: false }),
    ]);
  });

  it('nome que não existe ou serve para dois volta com os que existem, sem criar nada', async () => {
    const { token } = await newKey('claude');
    await data(token, 'criar_tarefa', { nome: 'Primeira' });
    const wrong = await call(token, 'criar_tarefa', { nome: 'Outra', projeto: 'Viagem' });
    expect(wrong.failed).toBe(true);
    expect(wrong.text).toContain('Cotidiano');
    expect((await call(token, 'criar_tarefa', { nome: 'x', prazo: '2026-02-31' })).text).toContain(
      'não existe',
    );
    expect(await conn.collection('tasks').countDocuments()).toBe(1);
  });

  it('edita a tarefa com checklist e manda para a lixeira', async () => {
    const { token } = await newKey('claude');
    await data(token, 'criar_tarefa', { nome: 'Ler', prazo: '2027-01-05', checklist: ['Capítulo 1'] });
    const {
      tarefas: [{ id }],
    } = await data<{ tarefas: { id: string }[] }>(token, 'procurar_tarefas', {});

    await data(token, 'editar_tarefa', { id, checklist: [{ item: 'Capítulo 1', done: true }] });
    await data(token, 'editar_tarefa', { id, checklist: ['Capítulo 1', 'Anotar'], prazo: null });
    expect(await data(token, 'ver_tarefa', { id })).toMatchObject({
      nome: 'Ler',
      prazo: null,
      checklist: [
        { item: 'Capítulo 1', done: true },
        { item: 'Anotar', done: false },
      ],
    });
    expect((await call(token, 'editar_tarefa', { id })).failed).toBe(true);

    await data(token, 'apagar_tarefa', { id });
    expect(await conn.collection('tasks').countDocuments()).toBe(0);
    expect(JSON.stringify((await http.get('/task-archive').expect(200)).body)).toContain(id);
    expect((await call(token, 'ver_tarefa', { id })).failed).toBe(true);
  });

  it('cria um projeto e leva para ele uma tarefa que já existe', async () => {
    const { token } = await newKey('claude');
    await data(token, 'criar_tarefa', { nome: 'Capítulo 1', prazo: '2027-01-05', checklist: ['Ler'] });
    const {
      tarefas: [{ id }],
    } = await data<{ tarefas: { id: string }[] }>(token, 'procurar_tarefas', {});

    const book = { nome: 'Livro do mês', inicio: '2027-01-01', prazo: '2027-01-31' };
    expect(await data(token, 'criar_projeto', { ...book, area: 'casa' })).toMatchObject({
      criado: 'Livro do mês',
      inicio: '2027-01-01',
      prazo: '2027-01-31',
    });
    const saved = await conn.collection('projects').findOne({ name: 'Livro do mês' });
    expect(saved).toMatchObject({
      kind: 'goal',
      status: 'pending',
      startDate: new Date('2027-01-01'),
      deadline: new Date('2027-01-31'),
      areaId: expect.any(String) as string,
    });

    await data(token, 'editar_tarefa', { id, projeto: 'livro do mes' });
    expect(await data(token, 'ver_tarefa', { id })).toMatchObject({
      projeto: 'Livro do mês',
      prazo: '2027-01-05',
      checklist: [{ item: 'Ler', done: false }],
    });

    const repeated = await call(token, 'criar_projeto', { ...book, nome: 'LIVRO DO MES' });
    expect(repeated).toMatchObject({
      failed: true,
      text: expect.stringContaining('Já existe') as string,
    });
    for (const wrong of [
      { nome: 'Sem prazo' },
      { nome: 'Ao contrário', inicio: '2027-02-01', prazo: '2027-01-01' },
      { nome: 'Dia errado', prazo: '2027-02-31' },
      { nome: 'Área errada', prazo: '2099-01-01', area: 'não existe' },
    ]) {
      expect((await call(token, 'criar_projeto', wrong)).failed).toBe(true);
    }
    // o Cotidiano e o livro
    expect(await conn.collection('projects').countDocuments()).toBe(2);
  });

  it('edita o projeto sem mexer no que não foi pedido, e não conclui nem muda o Cotidiano', async () => {
    const { token } = await newKey('claude');
    await data(token, 'criar_tarefa', { nome: 'Avulsa' });
    const dates = { inicio: '2027-01-01', prazo: '2027-01-31' };
    await data(token, 'criar_projeto', { nome: 'Livro do mês', descricao: 'Reler', ...dates });
    await data(token, 'criar_projeto', { nome: 'Viagem', ...dates });
    const edit = (args: object) => call(token, 'editar_projeto', { projeto: 'livro do mes', ...args });
    const edited = async (args: object) =>
      (await data<{ mudado: object }>(token, 'editar_projeto', { projeto: 'livro do mes', ...args }))
        .mudado;

    const same = { nome: 'Livro do mês', descricao: 'Reler', ...dates };
    expect(await edited({ situacao: 'em andamento' })).toEqual({
      ...same,
      situacao: 'em andamento',
      area: null,
    });
    expect(await conn.collection('projects').findOne({ name: 'Livro do mês' })).toMatchObject({
      status: 'in-progress',
      startDate: new Date('2027-01-01'),
      deadline: new Date('2027-01-31'),
    });
    const changed = { ...same, prazo: '2027-02-10', situacao: 'em andamento' };
    const withArea = await edited({ prazo: '2027-02-10', area: 'casa' });
    expect(withArea).toMatchObject(changed);
    expect(withArea).not.toMatchObject({ area: null });
    expect(await edited({ area: null })).toEqual({ ...changed, area: null });
    expect(await data(token, 'listar_projetos')).toContainEqual(
      expect.objectContaining({ nome: 'Livro do mês', situacao: 'em andamento' }),
    );

    for (const wrong of [
      {},
      { nome: 'VIAGEM' },
      { prazo: '2026-12-01' },
      { inicio: '2027-03-01' },
      { prazo: '2027-02-31' },
      { situacao: 'concluído' },
      { area: 'não existe' },
      { projeto: 'Não existe', nome: 'x' },
      { projeto: 'Cotidiano', nome: 'Outro' },
    ]) {
      expect({ wrong, ...(await edit(wrong)) }).toMatchObject({ failed: true });
    }
    expect(await edited({ nome: 'Livro de janeiro' })).toEqual({
      ...changed,
      nome: 'Livro de janeiro',
      area: null,
    });
    expect(await conn.collection('projects').countDocuments()).toBe(3);
  });

  interface Track {
    id: string;
    modulos: { id: string; titulo: string; flashcards: number }[];
  }
  const newTrack = async (token: string) =>
    (
      await data<{ criada: Track }>(token, 'criar_trilha', {
        nome: 'Livro do mês',
        tema: 'Filosofia',
        horasPorSemana: 7,
        modulos: [
          { titulo: 'Capítulo 1', minutos: 120, objetivos: ['Entender'] },
          { titulo: 'Capítulo 2' },
        ],
      })
    ).criada;

  it('cria a trilha de um livro, com resumo e flashcards que entram na revisão da Academia', async () => {
    const { token } = await newKey('claude');
    await data(token, 'criar_projeto', { nome: 'Livro do mês', prazo: '2099-01-31' });
    const { id: trilha, modulos } = await newTrack(token);
    expect(modulos.map(({ titulo }) => titulo)).toEqual(['Capítulo 1', 'Capítulo 2']);
    const modulo = modulos[0].id;
    expect((await call(token, 'criar_trilha', { nome: 'LIVRO DO MES', tema: 'x' })).failed).toBe(true);

    const cartoes = [
      { frente: 'O que é a premissa?', verso: 'O ponto de partida.' },
      { frente: 'o que é a premissa', verso: 'Repetida.' },
    ];
    const made = await data<{ criados: { id: string }[]; repetidos: number }>(
      token,
      'criar_flashcards',
      {
        trilha,
        modulo,
        cartoes,
      },
    );
    expect(made).toMatchObject({ criados: [{ frente: 'O que é a premissa?' }], repetidos: 1 });
    expect(await data(token, 'criar_flashcards', { trilha, cartoes })).toMatchObject({
      criados: [],
      repetidos: 2,
    });
    const { id } = made.criados[0];
    await data(token, 'editar_flashcard', { trilha, id, verso: 'De onde o argumento parte.' });
    await data(token, 'guardar_resumo', { trilha, modulo, texto: 'Primeiro', pontos: ['Um'] });
    await data(token, 'guardar_resumo', { trilha, modulo, texto: 'Segundo' });
    await data(token, 'editar_modulo', { trilha, modulo, minutos: 90 });
    await data(token, 'adicionar_modulos', { trilha, modulos: [{ titulo: 'Capítulo 3' }] });

    expect(await data(token, 'ver_trilha', { trilha, modulo })).toMatchObject({
      titulo: 'Capítulo 1',
      minutos: 90,
      objetivos: ['Entender'],
      resumos: [{ nivel: 'pratico', texto: 'Segundo' }],
      flashcards: [{ id, frente: 'O que é a premissa?', verso: 'De onde o argumento parte.' }],
    });
    const seen = await data<Track>(token, 'ver_trilha', { trilha });
    expect(seen.modulos.map(({ flashcards }) => flashcards)).toEqual([1, 0, 0]);
    const queue = (await http.get(`/academy/tracks/${trilha}/review/queue`).expect(200)).body as {
      cards: { id: string }[];
    };
    expect(queue.cards.map((card) => card.id)).toEqual([id]);

    const many = Array.from({ length: 48 }, (_, n) => ({ titulo: `Extra ${n}` }));
    expect((await call(token, 'adicionar_modulos', { trilha, modulos: many })).text).toContain('47');
    for (const [name, args] of [
      ['criar_flashcards', { trilha, modulo: 'mod-nenhum', cartoes }],
      ['guardar_resumo', { trilha, modulo: 'mod-nenhum', texto: 'x' }],
      ['editar_modulo', { trilha, modulo }],
      ['editar_flashcard', { trilha, id }],
      ['criar_trilha', { nome: 'Outra', tema: 'x', projeto: 'Não existe' }],
    ] as const) {
      expect({ name, ...(await call(token, name, args)) }).toMatchObject({ failed: true });
    }
    expect(await conn.collection('study_tracks').countDocuments()).toBe(1);
  });

  it('o estudo respeita a trilha sem IA, e as anotações só saem com a leitura de notas ligada', async () => {
    const { token, id: key } = await newKey('claude');
    const { id: trilha, modulos } = await newTrack(token);
    const modulo = modulos[0].id;
    await http
      .patch(`/academy/tracks/${trilha}/modules/${modulo}/notes`)
      .send({ notes: 'Minha anotação' })
      .expect(200);
    const see = async () => (await call(token, 'ver_trilha', { trilha, modulo })).text;
    expect(await see()).not.toContain('anotação');
    // o histórico de estudo começa sem sair
    expect(await see()).not.toContain('situacao');
    await http.patch(`/auth/keys/${key}`).send({ readNotes: true }).expect(200);
    expect(await see()).toContain('Minha anotação');

    await http
      .patch(`/academy/tracks/${trilha}`)
      .send({ privacy: { allowAi: false } })
      .expect(200);
    expect(await data(token, 'listar_trilhas')).toEqual([]);
    for (const [name, args] of [
      ['ver_trilha', { trilha }],
      ['criar_flashcards', { trilha, cartoes: [{ frente: 'a', verso: 'b' }] }],
      ['guardar_resumo', { trilha, modulo, texto: 'x' }],
    ] as const) {
      expect({ name, ...(await call(token, name, args)) }).toMatchObject({ failed: true });
    }
  });

  it('o cartão feito de uma nota só sai com a leitura de notas ligada, e o da particular nunca', async () => {
    const { token, id: key } = await newKey('claude');
    const { id: trilha, modulos } = await newTrack(token);
    const modulo = modulos[0].id;
    const note = { title: '', editor: 'aba', base: 0, at: new Date().toISOString() };
    for (const [id, isPrivate] of [
      ['nota-aberta', false],
      ['nota-particular', true],
    ] as const) {
      await http
        .put(`/notes/${id}`)
        .send({ ...note, body: id, isPrivate })
        .expect(200);
      await http
        .post(`/academy/tracks/${trilha}/note-cards`)
        .send({ noteId: id, moduleId: modulo, cards: [{ front: id, back: 'x', source: 'manual' }] })
        .expect(201);
    }
    const see = () =>
      data<{ flashcards: { frente: string }[]; flashcardsDeNotasNaoMostrados?: number }>(
        token,
        'ver_trilha',
        { trilha, modulo },
      );
    expect(await see()).toMatchObject({ flashcards: [], flashcardsDeNotasNaoMostrados: 2 });
    await http.patch(`/auth/keys/${key}`).send({ readNotes: true }).expect(200);
    expect(await see()).toMatchObject({
      flashcards: [{ frente: 'nota-aberta' }],
      flashcardsDeNotasNaoMostrados: 1,
    });
  });

  it('cria o projeto de estudo com uma tarefa por capítulo e a trilha ligada, e um mostra o outro', async () => {
    const { token } = await newKey('claude');
    const capitulos = [
      { nome: 'Capítulo 1', minutos: 120, prazo: '2099-01-10', checklist: ['Ler', 'Resumir'] },
      { nome: 'Capítulo 2', minutos: 50 },
    ];
    const project = { nome: 'Livro do mês', prazo: '2099-01-31' };
    const estudo = { horasPorSemana: 7, base: 'Já li a metade', capitulos };

    // um dia que não existe é recusado antes de criar qualquer coisa
    const wrong = { ...estudo, capitulos: [capitulos[1], { nome: 'x', prazo: '2099-02-31' }] };
    expect((await call(token, 'criar_projeto', { ...project, estudo: wrong })).failed).toBe(true);
    expect(await conn.collection('projects').countDocuments()).toBe(0);

    type Linked = { id: string; projeto: string; modulos: { titulo: string; tarefa: string }[] };
    const made = await data<{ tarefas: number; trilha: Linked; privacidade: object }>(
      token,
      'criar_projeto',
      { ...project, estudo },
    );
    expect(made).toMatchObject({
      criado: 'Livro do mês',
      tarefas: 2,
      trilha: {
        nome: 'Livro do mês',
        projeto: 'Livro do mês',
        horasPorSemana: 7,
        modulos: [
          { titulo: 'Capítulo 1', minutos: 120 },
          { titulo: 'Capítulo 2', minutos: 50 },
        ],
        doProjeto: { prazo: '2099-01-31', modulosAcompanhamTarefas: true, mudancasForaDaTrilha: 0 },
      },
      privacidade: { usarIA: true, mostrarHistorico: false, pesquisarNaWeb: false },
    });
    const { id: trilha, modulos } = made.trilha;
    expect(await data(token, 'ver_tarefa', { id: modulos[0].tarefa })).toMatchObject({
      nome: 'Capítulo 1',
      projeto: 'Livro do mês',
      prazo: '2099-01-10',
      checklist: [
        { item: 'Ler', done: false },
        { item: 'Resumir', done: false },
      ],
    });
    expect(await data(token, 'listar_projetos')).toContainEqual(
      expect.objectContaining({
        nome: 'Livro do mês',
        tarefasAbertas: 2,
        trilha: { id: trilha, nome: 'Livro do mês', modulos: 2 },
      }),
    );

    // a tarefa nova aparece como mudança, e entra na trilha pelo app
    await data(token, 'criar_tarefa', { nome: 'Capítulo 3', projeto: 'Livro do mês' });
    expect(await data(token, 'ver_trilha', { trilha })).toMatchObject({
      doProjeto: { mudancasForaDaTrilha: 1 },
    });
    expect((await call(token, 'criar_projeto', { ...project, estudo })).failed).toBe(true);

    await http
      .patch(`/academy/tracks/${trilha}`)
      .send({ privacy: { allowAi: false } })
      .expect(200);
    expect((await call(token, 'listar_projetos')).text).not.toContain('trilha');
  });

  it('liga o estudo a um projeto que já existe: aproveita as tarefas dos capítulos e deixa o resto fora', async () => {
    const { token } = await newKey('claude');
    const projeto = 'Livro do mês';
    await data(token, 'criar_projeto', { nome: projeto, prazo: '2099-01-31' });
    await data(token, 'criar_tarefa', { nome: 'Capítulo 1', projeto, prazo: '2099-01-02' });
    await data(token, 'criar_tarefa', { nome: 'Montar o kit', projeto, prazo: '2099-01-05' });
    // uma etapa antiga do plano não vira módulo
    const project = await conn.collection('projects').findOne({ name: projeto });
    await http
      .post(`/projects/${String(project?._id)}/save-wbs`)
      .send({ nodes: [{ name: 'Etapa antiga', level: 1, estimatedHours: 20 }] })
      .expect(201);

    const capitulos = [
      { nome: 'capitulo 1' },
      { nome: 'Capítulo 2', minutos: 120, prazo: '2099-01-10', checklist: ['Ler'] },
      { nome: 'Capítulo 3', minutos: 90, prazo: '2099-01-12' },
    ];
    const tasks = () => conn.collection('tasks').countDocuments();
    const before = await tasks();
    const wrong = [
      { projeto, capitulos: [capitulos[1], { nome: 'x', prazo: '2099-02-31' }] },
      { projeto, capitulos: [capitulos[1], { nome: 'CAPITULO 2' }] },
      { projeto, capitulos: [] },
      { projeto: 'Não existe', capitulos },
      { projeto: 'Cotidiano', capitulos },
    ];
    for (const args of wrong) expect((await call(token, 'ligar_estudo', args)).failed).toBe(true);
    expect(await tasks()).toBe(before);

    const made = await data<{ trilha: { id: string; modulos: { titulo: string }[] } }>(
      token,
      'ligar_estudo',
      { projeto, horasPorSemana: 7, capitulos },
    );
    expect(made).toMatchObject({
      tarefasCriadas: 2,
      tarefasAproveitadas: 1,
      tarefasForaDaTrilha: ['Montar o kit'],
      trilha: {
        projeto,
        horasPorSemana: 7,
        doProjeto: { modulosAcompanhamTarefas: true, mudancasForaDaTrilha: 0 },
      },
      privacidade: { usarIA: true },
    });
    expect(made.trilha.modulos).toMatchObject([
      { titulo: 'Capítulo 1' },
      { titulo: 'Capítulo 2', minutos: 120 },
      { titulo: 'Capítulo 3', minutos: 90 },
    ]);

    // com a trilha pronta, ligar de novo é recusado sem criar nada
    const after = await tasks();
    expect((await call(token, 'ligar_estudo', { projeto, capitulos })).failed).toBe(true);
    expect(await tasks()).toBe(after);
  });

  it('o que não é pedido do protocolo é recusado, e não há canal de avisos', async () => {
    const { token } = await newKey('claude');
    const auth: [string, string] = ['Authorization', `Bearer ${token}`];
    await http
      .get('/mcp')
      .set(...auth)
      .expect(405);
    await http
      .post('/mcp')
      .set(...auth)
      .send({})
      .expect(400);
    await http.post('/mcp').send({}).expect(401);
  });

  it('chave criada com o app aberto deixa de valer quando ele pede senha, e trocar a senha cancela todas', async () => {
    const { token } = await newKey('claude');
    process.env.AUTH_REQUIRED = 'true';
    await rpc(token, 'tools/list').expect(401);
    process.env.AUTH_REQUIRED = 'false';
    await rpc(token, 'tools/list').expect(200);
    const { revokedKeys } = await app.get(AuthService).setPassword('uma senha bem comprida');
    expect(revokedKeys).toBe(1);
    await rpc(token, 'tools/list').expect(401);
  });
});
