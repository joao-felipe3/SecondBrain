import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule, getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DomainEventsModule } from '../../src/shared/events/domain-events.module';
import { CacheModule } from '../../src/shared/cache/cache.module';
// sem esModuleInterop no tsconfig: o import padrão do supertest vira undefined
// eslint-disable-next-line @typescript-eslint/no-require-imports -- ver o comentário acima (sem esModuleInterop)
import request = require('supertest');
import { App } from 'supertest/types';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { TasksModule } from '../../src/tasks/tasks.module';
import { ProjectsModule } from '../../src/projects/projects.module';
import { AIModule } from '../../src/ai/ai.module';
import { PomodoroModule } from '../../src/pomodoro/pomodoro.module';
import { PlayerModule } from '../../src/player/player.module';
import { DEFAULT_GAME_USER_ID as DEFAULT_PLAYER_ID } from '../../src/gamification/services/character.service';

interface PlayerBody {
  level: number;
  xp: number;
  totalXp: number;
  mood: string;
  moodAt: string | null;
  equipped: Record<string, string>;
  recent: { source: string; sourceId: string; amount: number; label: string }[];
}

/** Os ouvintes de evento rodam em segundo plano: espera o XP aparecer. */
async function waitFor<T>(read: () => Promise<T>, ok: (v: T) => boolean, ms = 4000): Promise<T> {
  const end = Date.now() + ms;
  let v = await read();
  while (!ok(v) && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 50));
    v = await read();
  }
  return v;
}

/**
 * Fase 6: o herói ganha XP com o trabalho real, uma vez por origem, e o check-in muda o humor. Desde 05/12/2026 o XP
 * é da gamificação (fonte única); o herói só a lê e guarda o equipamento.
 */
describe('Player: XP loop (E2E)', () => {
  let app: INestApplication;
  let mongoServer: MongoMemoryServer;
  const http = () => request(app.getHttpServer() as App);
  const player = async (userId: string) =>
    (await http().get(`/player/${userId}`).expect(200)).body as PlayerBody;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        EventEmitterModule.forRoot(),
        MongooseModule.forRoot(mongoServer.getUri()),
        // global no AppModule desde a Fase 7 (onda A): os módulos publicam eventos por ele
        DomainEventsModule,
        CacheModule,
        TasksModule,
        ProjectsModule,
        AIModule,
        PomodoroModule,
        PlayerModule,
      ],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    // os índices únicos precisam existir antes do teste de duplicata
    const conn = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(conn.models).map((m) => m.init()));
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await mongoServer?.stop();
  });

  it('should start a new hero at level 1, neutral, with nothing equipped', async () => {
    expect(await player('novo')).toMatchObject({
      level: 1,
      xp: 0,
      totalXp: 0,
      mood: 'neutro',
      moodAt: null,
      equipped: {},
    });
  });

  it('should give XP to the default player when a task is concluded', async () => {
    const created = await http()
      .post('/tasks')
      .send({ name: 'Escrever relatório', priority: 3, difficult: 2, pomodorosPlanned: 2 })
      .expect(201);
    const id = String(created.body._id);

    await http().patch(`/tasks/${id}/conclude`).expect(200);
    const after = await waitFor(
      () => player(DEFAULT_PLAYER_ID),
      (p) => p.totalXp > 0,
    );
    const expected = after.totalXp;
    expect(expected).toBeGreaterThan(0);
    const gain = after.recent.find((g) => g.sourceId === id)!;
    expect(gain).toMatchObject({
      source: 'task-completed',
      amount: expect.any(Number),
      label: 'Tarefa concluída',
    });

    // concluir de novo não paga de novo
    await http().patch(`/tasks/${id}/conclude`).expect(200);
    await new Promise((r) => setTimeout(r, 200));
    expect((await player(DEFAULT_PLAYER_ID)).totalXp).toBe(expected);
  });

  it('should count the same pomodoro session once even if it is posted twice', async () => {
    const session = {
      kind: 'focus',
      taskId: 'tarefa-1',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      startedAt: '2026-12-04T09:00:00.000Z',
      endedAt: '2026-12-04T09:25:00.000Z',
    };
    await http().post('/pomodoro/sessions/foco').send(session).expect(201);
    await waitFor(
      () => player('foco'),
      (p) => p.totalXp > 0,
    );
    await http().post('/pomodoro/sessions/foco').send(session).expect(201);
    // um intervalo concluído não vale XP
    await http()
      .post('/pomodoro/sessions/foco')
      .send({
        ...session,
        kind: 'short-break',
        plannedSeconds: 300,
        actualSeconds: 300,
        startedAt: '2026-12-04T09:25:00.000Z',
        endedAt: '2026-12-04T09:30:00.000Z',
      })
      .expect(201);
    await new Promise((r) => setTimeout(r, 300));

    const p = await player('foco');
    const focusGains = p.recent.filter((g) => g.source === 'focus-session');
    expect(focusGains).toHaveLength(1);
    expect(p.totalXp).toBeGreaterThanOrEqual(focusGains[0].amount);
  });

  it('should set the mood with a check-in and reject unknown moods', async () => {
    const res = await http().post('/player/humor/checkin').send({ mood: 'distracao' }).expect(201);
    expect(res.body).toMatchObject({ mood: 'distracao' });
    expect(res.body.moodAt).toEqual(expect.any(String));
    await http().post('/player/humor/checkin').send({ mood: 'feliz' }).expect(400);
    expect((await player('humor')).mood).toBe('distracao');
  });

  it('should keep equipment across reads, and take it off with null', async () => {
    await http()
      .patch('/player/equip/equipped')
      .send({ arma: 'espada-curta', capa: 'capa-viajante' })
      .expect(200);
    expect((await player('equip')).equipped).toEqual({ arma: 'espada-curta', capa: 'capa-viajante' });
    await http().patch('/player/equip/equipped').send({ capa: null }).expect(200);
    expect((await player('equip')).equipped).toEqual({ arma: 'espada-curta' });
    await http().patch('/player/equip/equipped').send({ arma: 'Espada Grande!' }).expect(400);
  });
});
