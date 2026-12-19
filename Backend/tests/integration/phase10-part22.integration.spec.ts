/**
 * Testes de regressão ponta a ponta para os 13 itens da Parte 2.2 de FASE-10-PENDENCIAS.md.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection, Model } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { CombatService } from '@src/combat/services/combat.service';
import { CriticalStrikeService } from '@src/combat/services/critical-strike.service';
import { ThreatScannerService } from '@src/combat/services/threat-scanner.service';
import { GameLedgerService } from '@src/gamification/services/game-ledger.service';
import { computeNarrativeLandmarks } from '@src/projects/services/planning/narrative-progress.util';
import { RpgEntity } from '@src/rpg/schemas/rpg-entity.schema';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Regressão Fase 10 - Correções Parte 2.2', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let combat: CombatService;
  let criticalStrike: CriticalStrikeService;
  let threatScanner: ThreatScannerService;
  let ledger: GameLedgerService;
  let entityModel: Model<RpgEntity>;
  const mockGenerateContent = jest.fn();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('phase10-part22');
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
    combat = app.get(CombatService);
    criticalStrike = app.get(CriticalStrikeService);
    threatScanner = app.get(ThreatScannerService);
    ledger = app.get(GameLedgerService);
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
        penaltiesEnabled: true,
        gentleMode: false,
        planWeightDeadline: 175,
        planWeightPriority: 120,
        planWeightWave: 90,
      })
      .expect(200);
  });

  it('limita Bardo a 1x/semana, preserva pesos no Mestre (keep) e bloqueia relíquia duplicada no desfecho', async () => {
    mockGenerateContent.mockResolvedValue(
      JSON.stringify({
        title: 'Canto da Semana',
        narrative: 'Vitórias recentes celebradas.',
        highlight: 'Foco firme',
      }),
    );

    const b1 = await http.post(`/chronicles/${USER}/bard/generate`).expect(201);
    const b2 = await http.post(`/chronicles/${USER}/bard/generate`).expect(201);
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    expect(b2.body._id).toBe(b1.body._id);

    // Cena com o Mestre usando weightPreset: 'keep' não sobrescreve pesos manuais
    await http
      .post(`/chronicles/${USER}/mentor-scene`)
      .send({ learned: 'Foco curto funciona', adjustment: 'Manter ritmo', weightPreset: 'keep' })
      .expect(201);
    const settingsAfter = await http.get(`/settings/${USER}`).expect(200);
    expect(settingsAfter.body.planWeightDeadline).toBe(175);
    expect(settingsAfter.body.planWeightPriority).toBe(120);

    // Desfecho do projeto só pode ser selado 1 vez
    await http
      .post(`/chronicles/${USER}/project-ending`)
      .send({ projectId: 'proj-1', projectName: 'Projeto Um', endingChoice: 'triumph' })
      .expect(201);
    await http
      .post(`/chronicles/${USER}/project-ending`)
      .send({ projectId: 'proj-1', projectName: 'Projeto Um', endingChoice: 'wisdom' })
      .expect(400);
  });

  it('o Mestre conversa com os números da semana e só muda os pesos quando o conselho é seguido', async () => {
    mockGenerateContent.mockResolvedValue(
      JSON.stringify({
        counsel: 'Você citou reuniões e a semana não teve foco: proteja duas manhãs para as ondas.',
        suggestion: 'deep-work',
        reason: 'nenhum foco registrado',
      }),
    );
    const before = await http.get(`/chronicles/${USER}/mentor`).expect(200);
    expect(before.body.current).toBeNull();
    expect(before.body.stats).toMatchObject({ focusMinutes: 0, tasksDone: 0 });

    const scene = await http
      .post(`/chronicles/${USER}/mentor-scene`)
      .send({ learned: 'Reuniões quebram o dia', adjustment: 'Proteger as manhãs' })
      .expect(201);
    expect(scene.body.updatedSettings).toEqual({});
    expect(scene.body.entry.metadata.counsel).toMatchObject({ source: 'ai', suggestion: 'deep-work' });
    expect(mockGenerateContent).toHaveBeenCalledWith(
      expect.stringContaining('"Reuniões quebram o dia"'),
      expect.objectContaining({ promptId: 'chronicles.mentor-counsel' }),
    );

    const week = await http.get(`/chronicles/${USER}/mentor`).expect(200);
    expect(week.body.current.suggestion).toMatchObject({
      kind: 'deep-work',
      label: 'Priorizar foco profundo',
    });
    expect((await http.get(`/settings/${USER}`).expect(200)).body.planWeightWave).toBe(90);

    const entryId = scene.body.entry._id as string;
    await http.post(`/chronicles/${USER}/mentor-scene/${entryId}/accept`).expect(201);
    await http.post(`/chronicles/${USER}/mentor-scene/${entryId}/accept`).expect(201);
    const settings = (await http.get(`/settings/${USER}`).expect(200)).body;
    expect(settings).toMatchObject({
      planWeightDeadline: 90,
      planWeightPriority: 100,
      planWeightWave: 140,
    });

    await http
      .post(`/chronicles/${USER}/mentor-scene`)
      .send({ learned: 'outra', adjustment: 'outra' })
      .expect(400);
  });

  it('atos contam ondas, marcos e Boss Gate bloqueado', () => {
    const view = computeNarrativeLandmarks({
      projectId: 'p1',
      narrativeMode: 'training-arc',
      waves: [{ status: 'completed' }, { status: 'in-progress' }],
      tasks: [
        { status: 'done', milestoneId: 'm1' },
        { status: 'done', milestoneId: null },
        { status: 'todo', milestoneId: 'm2' },
      ],
      bossGateUnlocked: false,
    });
    expect(view.completedWaves).toBe(1);
    expect(view.totalWaves).toBe(2);
    expect(view.completedMilestones).toBe(1);
    expect(view.totalMilestones).toBe(2);
    expect(view.bossGateUnlocked).toBe(false);
    expect(view.acts[2]?.status).not.toBe('completed');
  });

  it('preserva regeneração do chefe ao clicar em Parar, aplica resistência de classe na Sanidade e reduz cooldown com Decomposição Tática', async () => {
    // 1. Boss regen após parar (completed: false) e retomar depois
    const boss = await entityModel.create({
      userId: USER,
      taskId: 'task-boss-1',
      kind: 'boss',
      narrativeTitle: 'Colosso do Prazo',
      monsterName: 'Kronos',
      monsterType: 'boss',
      maxHp: 200,
      currentHp: 100,
      status: 'active',
      generationVersion: 1,
      generationSource: 'procedural',
    });

    const t0 = new Date('2026-12-13T10:00:00.000Z');
    await combat.startCombat(USER, { taskId: 'task-boss-1', now: t0 });
    await combat.finishCombat(USER, { completed: false, now: t0 });
    const tLater = new Date(t0.getTime() + 30 * 60_000); // 30 min depois (> 10 min de graça)
    const resumed = await combat.startCombat(USER, { taskId: 'task-boss-1', now: tLater });
    expect(resumed.entity!.currentHp).toBeGreaterThan(100);

    // 2. Decomposição tática (exec_tactical_break) reduz cooldown do crítico para 15 min
    await ledger.setExtra(USER, { unlockedSkillIds: ['exec_tactical_break'] });
    const c1 = await criticalStrike.applyCriticalStrike({
      userId: USER,
      entityId: String(boss._id),
      triggerKey: 'step-1',
      source: 'checklist-step',
      now: tLater,
    });
    expect(c1.applied).toBe(true);

    // 16 min depois (> 15 min, < 30 min): sem exec_tactical_break daria cooldown; com ela acerta!
    const t16 = new Date(tLater.getTime() + 16 * 60_000);
    const c2 = await criticalStrike.applyCriticalStrike({
      userId: USER,
      entityId: String(boss._id),
      triggerKey: 'step-2',
      source: 'checklist-step',
      now: t16,
    });
    expect(c2.applied).toBe(true);

    // 3. Perda de Sanidade por prazo reduzida para Guardião
    await ledger.setExtra(USER, { characterClass: 'guardian', sanity: 100 });
    await http
      .post('/tasks')
      .send({
        userId: USER,
        name: 'Tarefa em fúria',
        deadline: new Date(Date.now() + 30 * 60_000).toISOString(),
        pomodorosPlanned: 1,
      })
      .expect(201);
    const scan = await threatScanner.scanNow(USER);
    expect(scan.furiousTasks.length).toBeGreaterThanOrEqual(1);
    expect(scan.drainedSanity).toBeLessThan(15);
  });
});
