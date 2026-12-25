import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { MongooseModule, getModelToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types } from 'mongoose';
import { DomainEventsModule } from '@src/shared/events/domain-events.module';
import { AbsenceCalendarModule } from '@src/shared/absence/absence-calendar.module';
import { CacheModule } from '@src/shared/cache/cache.module';
import { AIModule } from '@src/ai/ai.module';
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { TraceabilityModule } from '@src/traceability/traceability.module';
import { TasksModule } from '@src/tasks/tasks.module';
import { RTMController } from '@src/traceability/rtm.controller';
import { RTMWorkflowService } from '@src/traceability/services';

/**
 * A rastreabilidade virou módulo próprio na Fase 7 (B-02). Este teste sobe o módulo de verdade (banco em memória) para
 * provar que a injeção fecha: Requirement registrado aqui, WBS/ondas/progresso vindos do ProjectsModule e as tarefas
 * do TasksModule, sem que o TasksModule registre coleção alheia.
 */
describe('TraceabilityModule (subir o módulo)', () => {
  let mongo: MongoMemoryServer;
  let app: TestingModule;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    app = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        EventEmitterModule.forRoot(),
        MongooseModule.forRoot(mongo.getUri()),
        DomainEventsModule,
        CacheModule,
        AbsenceCalendarModule,
        AIModule,
        TraceabilityModule,
      ],
    })
      // O teste é sobre a injeção, não sobre IA: sem o substituto ele exige uma chave do Gemini (o CI não tem).
      .overrideProvider(GeminiExecutorService)
      .useValue({})
      .compile();
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  it('resolve o controller e lista a jornada de um projeto vazio', async () => {
    expect(app.get(RTMController)).toBeDefined();
    const result = await app
      .get(RTMWorkflowService)
      .listRequirements(new Types.ObjectId().toHexString());
    expect(result).toMatchObject({ success: true, count: 0, requirements: [] });
  });

  it('o TasksModule não registra mais as coleções da rastreabilidade nem as de projetos', () => {
    const tasks = app.select(TasksModule);
    for (const name of ['Requirement', 'WBSNode', 'ProjectWave', 'ProjectProgress']) {
      expect(() => tasks.get(getModelToken(name), { strict: true })).toThrow();
    }
  });
});
