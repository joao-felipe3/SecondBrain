/**
 * Testes de regressão ponta a ponta para os bugs da Parte 2.1 de FASE-10-PENDENCIAS.md:
 * 1. Vitória gravada no Diário (Chronicles) ao concluir missão.
 * 2. Inimigo derrotado ao concluir tarefa mesmo fora do foco ativo.
 * 3. Retentativas na RpgQueueService + fallback procedural após 3 falhas + maxOutputTokens = 1024.
 * 4. Recuperação de Sanidade ao concluir foco e missão.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection, Model } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { CombatService } from '@src/combat/services/combat.service';
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { CharacterService } from '@src/gamification/services/character.service';
import { computeNarrativeLandmarks } from '@src/projects/services/planning/narrative-progress.util';
import { RpgEntity } from '@src/rpg/schemas/rpg-entity.schema';
import { RpgQueueService } from '@src/rpg/services/rpg-queue.service';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Regressão Fase 10 - Correções Parte 2.1', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let character: CharacterService;
  let rpgQueue: RpgQueueService;
  let entityModel: Model<RpgEntity>;
  const mockGenerateContent = jest.fn();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('phase10-bugfixes');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue({ generateContent: mockGenerateContent })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    character = app.get(CharacterService);
    rpgQueue = app.get(RpgQueueService);
    entityModel = app.get<Model<RpgEntity>>(getModelToken(RpgEntity.name));
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    mockGenerateContent.mockReset();
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({
        gamificationEnabled: true,
        rpgAiMaxPerDay: 10,
        penaltiesEnabled: true,
        gentleMode: false,
      })
      .expect(200);
  });

  it('grava victory no Diário, derrota inimigo fora do foco e recupera Sanidade ao concluir missão', async () => {
    const taskRes = await http
      .post('/tasks')
      .send({
        userId: USER,
        name: 'Derrotar Dragão da Pendência',
        deadline: '2026-12-13T18:00:00.000Z',
        pomodorosPlanned: 2,
        difficult: 3,
      })
      .expect(201);
    const taskId = taskRes.body._id;

    // Cria entidade RPG ativa sem iniciar foco/combate
    await entityModel.create({
      userId: USER,
      taskId,
      kind: 'encounter',
      narrativeTitle: 'Dragão da Pendência',
      monsterName: 'Ignis',
      monsterType: 'golem',
      maxHp: 100,
      currentHp: 100,
      status: 'active',
      generationVersion: 1,
      generationSource: 'procedural',
    });

    // Drena sanidade antes da conclusão
    await character.drainSanity(USER, 20, { source: 'app', cause: 'deadline' });
    const before = await character.snapshot(USER);
    expect(before.sanity).toBe(80);

    // Conclui tarefa fora do foco
    await http.patch(`/tasks/${taskId}/conclude`).expect(200);
    await new Promise((r) => setTimeout(r, 150));

    // 1. Entidade RPG derrotada mesmo sem combate ativo
    const entity = await entityModel.findOne({ userId: USER, taskId }).lean();
    expect(entity?.status).toBe('defeated');
    expect(entity?.currentHp).toBe(0);

    // 2. Vitória registrada no Diário (Chronicles)
    const chronicles = await http.get(`/chronicles/${USER}`).expect(200);
    const victory = (
      chronicles.body.entries as Array<{ kind: string; metadata?: { taskId?: string } }>
    ).find((e) => e.kind === 'victory' && e.metadata?.taskId === taskId);
    expect(victory).toBeDefined();

    // 3. Sanidade recuperada
    const after = await character.snapshot(USER);
    expect(after.sanity).toBeGreaterThan(80);
  });

  it('executa retentativas na fila RPG, usa maxOutputTokens >= 1024 e faz fallback procedural após 3 falhas', async () => {
    mockGenerateContent.mockRejectedValue(new Error('Gemini offline'));

    const job = await rpgQueue.enqueue(
      USER,
      {
        taskId: 'task-retry-1',
        name: 'Missão resiliente',
        difficulty: 2,
        pomodorosPlanned: 2,
      },
      { forceAi: true, defer: true },
    );
    expect(job).toBeTruthy();
    const jobId = String((job as unknown as { _id: unknown })._id);

    // Tentativa 1 e 2 falham -> volta para queued
    await rpgQueue.processJob(jobId, new Date(Date.now() - 10_000));
    await rpgQueue.processDueJobs(10, new Date(Date.now() + 60_000));
    // Tentativa 3 falha -> fallback procedural automático
    const result = await rpgQueue.processDueJobs(10, new Date(Date.now() + 120_000));
    expect(result).toBe(1);

    // Confirma chamada com maxOutputTokens = 1024
    expect(mockGenerateContent).toHaveBeenCalled();
    expect(mockGenerateContent.mock.calls[0][1].maxOutputTokens).toBe(1024);

    const entity = await entityModel.findOne({ userId: USER, taskId: 'task-retry-1' }).lean();
    expect(entity).toBeDefined();
    expect(entity?.generationSource).toBe('procedural');
    expect(entity?.status).toBe('active');
  });

  it('avalia Arco de Treino com protocolos por ato, Boss Gate multicritério e Decomposição Tática', async () => {
    const view = computeNarrativeLandmarks({
      projectId: 'proj-arc-1',
      narrativeMode: 'training-arc',
      tasks: [{ status: 'done', milestoneId: 'm1' }],
      gateEvidence: {
        openMilestoneTasks: 0,
        focusSessionsDone: 1,
        drillsDone: 0,
        durabilityEnabled: true,
        durabilityValue: 80,
      },
    });
    expect(view.bossGateUnlocked).toBe(false);
    expect(view.bossGateReasons.length).toBeGreaterThanOrEqual(2);
    expect(view.acts[0]?.drillTarget?.drills).toBe(1);
    expect(view.acts[2]?.drillTarget?.focusSessions).toBe(2);
    expect(view.acts[1]?.subtitle).toContain('skill checks');

    const combat = app.get(CombatService);
    const locked = await combat.tacticalBreak(USER, 'task-retry-1');
    expect(locked.applied).toBe(false);
    expect(locked.reason).toBe('skill-locked');

    const httpRes = await request(app.getHttpServer())
      .post(`/combat/tactical-break/${USER}`)
      .send({ taskId: 'task-retry-1' })
      .expect(201);
    expect(httpRes.body.applied).toBe(false);
    expect(httpRes.body.reason).toBe('skill-locked');
  });
});
