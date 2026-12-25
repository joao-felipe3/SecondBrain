/** Integração da linha do tempo do Salão de Crônicas (ADR-038): páginas em dias inteiros, sem repetir tarefa. */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
import * as request from 'supertest';
import { TimelineService } from '@src/chronicles/timeline.service';
import type { TimelineItem } from '@src/chronicles/timeline.util';
import { SettingsService } from '@src/settings/settings.service';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Linha do tempo do Salão de Crônicas', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let timeline: TimelineService;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('timeline');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    timeline = app.get(TimelineService);
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of ['tasks', 'projects', 'chronicle_entries', 'character_state']) {
      await conn.collection(name).deleteMany({});
    }
    await app.get(SettingsService).updateSettings(USER, { gamificationEnabled: true });
  });

  const done = async (name: string, at: string, extra: object = {}) => {
    const { insertedId } = await conn.collection('tasks').insertOne({
      name,
      isConcluded: true,
      status: 'done',
      statusUpdatedAt: new Date(at),
      createdAt: new Date(at),
      ...extra,
    });
    return String(insertedId);
  };
  const entry = (kind: string, title: string, at: string, extra: object = {}) =>
    conn.collection('chronicle_entries').insertOne({
      userId: USER,
      kind,
      title,
      body: 'corpo',
      generationSource: 'local',
      projectId: null,
      metadata: {},
      createdAt: new Date(at),
      ...extra,
    });
  const titles = (items: TimelineItem[]) => items.map((item) => item.title);

  it('a tarefa concluída aparece uma vez só; a vitória fica quando a tarefa foi apagada', async () => {
    const project = new Types.ObjectId();
    await conn.collection('projects').insertOne({ _id: project, name: 'TCC' });
    const taskId = await done('Capítulo 2', '2026-12-20T15:00:00Z', { project });
    await done('Pulada', '2026-12-20T16:00:00Z', { recurringState: 'skipped' });
    await entry('victory', 'Vitória: O Eco', '2026-12-20T15:00:01Z', {
      metadata: { taskId, taskName: 'Capítulo 2' },
    });
    await entry('victory', 'Vitória: O Vulto', '2026-12-19T15:00:00Z', {
      projectId: String(project),
      metadata: { taskId: String(new Types.ObjectId()), taskName: 'Apagada' },
    });

    const page = await timeline.page(USER);
    expect(page.timeline).toEqual([
      expect.objectContaining({ kind: 'task', title: 'Capítulo 2', project: 'TCC', body: null }),
      expect.objectContaining({ kind: 'task', title: 'Apagada', project: 'TCC', body: null }),
    ]);
    expect(page.nextBefore).toBeNull();
  });

  it('cada página fecha um dia inteiro, e a seguinte continua sem pular nem repetir', async () => {
    // 10 dias, 3 tarefas por dia na mesma hora; o corte de 4 cai no meio do segundo dia
    const all: string[] = [];
    for (let day = 20; day > 10; day -= 1) {
      for (const n of [1, 2, 3]) {
        await done(`T${day}.${n}`, `2026-12-${day}T12:00:00Z`);
        all.push(`T${day}.${n}`);
      }
    }
    await entry('mentor-note', 'Nota: antiga', '2026-12-12T09:00:00Z', {
      body: 'Nota antiga',
      metadata: { brainDumpId: 'x' },
    });

    const first = await timeline.page(USER, null, null, 4);
    expect(first.timeline).toHaveLength(6);
    expect(first.nextBefore).toBe('2026-12-19T00:00:00.000Z');

    const seen = titles(first.timeline);
    let before = first.nextBefore;
    while (before) {
      const next = await timeline.page(USER, null, new Date(before), 4);
      seen.push(...titles(next.timeline));
      before = next.nextBefore;
    }
    expect([...seen].sort()).toEqual([...all, 'Nota antiga'].sort());
  });

  it('o dia é o da pessoa, e uma página só de vitórias repetidas segue para trás', async () => {
    await conn.collection('character_state').insertOne({ userId: USER, tzOffsetMinutes: 180 });
    // 1h UTC do dia 20 ainda é a noite do dia 19 no Brasil
    const late = await done('Noite', '2026-12-20T01:00:00Z');
    const page = await timeline.page(USER, null, null, 1);
    expect(titles(page.timeline)).toEqual(['Noite']);
    expect(page.nextBefore).toBe('2026-12-19T03:00:00.000Z');

    // a tarefa foi mexida depois: as vitórias dela ficaram num dia em que nada mais aparece
    await entry('victory', 'Vitória', '2026-12-15T15:00:00Z', { metadata: { taskId: late } });
    await done('Antiga', '2026-12-10T15:00:00Z');
    const back = await timeline.page(USER, null, new Date('2026-12-16T03:00:00Z'), 1);
    expect(titles(back.timeline)).toEqual(['Antiga']);
  });

  it('os filtros trazem o que está longe, e a rota recusa uma data inválida', async () => {
    await done('Tarefa', '2026-12-20T15:00:00Z');
    await entry('milestone', 'Memória do nível 5', '2026-01-05T15:00:00Z');
    await entry('mentor-note', 'Conversa', '2026-02-05T15:00:00Z');
    const http = request(app.getHttpServer());
    const get = async (query: string) => {
      const { body } = await http.get(`/chronicles/${USER}/timeline${query}`).expect(200);
      return titles((body as { timeline: TimelineItem[] }).timeline);
    };
    expect(await get('?kind=memory')).toEqual(['Memória do nível 5']);
    expect(await get('?kind=note')).toEqual(['Conversa']);
    expect(await get('?kind=task')).toEqual(['Tarefa']);
    expect(await get('?before=2026-02-01T00:00:00.000Z')).toEqual(['Memória do nível 5']);
    await http.get(`/chronicles/${USER}/timeline?before=ontem`).expect(400);
  });

  it('com o jogo desligado fica o trabalho, sem palavra do jogo', async () => {
    await done('Tarefa', '2026-12-20T15:00:00Z');
    await entry('bard-weekly', 'O canto', '2026-12-19T15:00:00Z', { generationSource: 'ai' });
    await entry('relic', 'Relíquia: Estandarte', '2026-12-18T15:00:00Z');
    await entry('mentor-note', 'Conversa com o Mestre', '2026-12-17T15:00:00Z');
    await entry('epilogue', 'Pântano: fim', '2026-12-16T15:00:00Z', { metadata: { region: 'swamp' } });
    await entry('mentor-note', 'Nota: x', '2026-12-15T15:00:00Z', {
      body: 'Ligar para o contador',
      metadata: { brainDumpId: 'x' },
    });
    await entry('epilogue', 'Epílogo de Triunfo: Casa nova', '2026-12-14T15:00:00Z', {
      body: 'O projeto "Casa nova" foi concluído com honra na guilda.',
    });
    await entry('milestone', 'Memória do nível 10', '2026-12-13T15:00:00Z', {
      metadata: {
        level: 10,
        previousLevel: 5,
        days: 40,
        missions: 23,
        focusMinutes: 2460,
        projects: [{ name: 'TCC', count: 9 }],
        highlights: [],
      },
    });

    const full = await timeline.page(USER);
    expect(full.timeline).toHaveLength(8);
    expect(full.timeline[1]).toMatchObject({ kind: 'bard', ai: true });
    expect(full.timeline[3]).toMatchObject({ kind: 'mentor' });

    await app.get(SettingsService).updateSettings(USER, { gamificationEnabled: false });
    const { timeline: work } = await timeline.page(USER);
    expect(work.map(({ kind, title, body }) => [kind, title, body])).toEqual([
      ['task', 'Tarefa', null],
      ['note', 'Ligar para o contador', null],
      ['memory', 'Projeto concluído: Casa nova', null],
      [
        'memory',
        'O que você fez em 40 dias',
        '23 tarefas concluídas e 41 h de foco.\nOnde mais avançou: TCC (9).',
      ],
    ]);
  });
});
