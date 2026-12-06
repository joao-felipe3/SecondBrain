import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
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
import { ProjectRepository } from '../../src/projects/repositories/project.repository';

interface ChecklistItemResponse {
  item: string;
  completed: boolean;
  order?: number;
}

interface TaskResponse {
  _id: string;
  checklist?: ChecklistItemResponse[];
  completionPercentage?: number;
  isConcluded?: boolean;
  message?: string;
}

/**
 * Sprint 2 E2E Tests: Gold Standard Checklists
 *
 * Scenarios covered:
 * 1. Create micro-task → generate checklist with historical context → list items
 * 2. Edit multiple checklist items → save → verify progress % updates
 * 3. Try conclude task with 50% checklist → error 400 "checklist must be 100%"
 * 4. Complete 100% → save → enable "Concluir" → success
 */
describe('Sprint 2: Checklist Validation & Historical Context (E2E)', () => {
  let app: INestApplication;
  let mongoServer: MongoMemoryServer;
  let projectId: string;
  let taskId: string;

  beforeAll(async () => {
    // Start in-memory MongoDB
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        EventEmitterModule.forRoot(),
        MongooseModule.forRoot(mongoUri),
        // global no AppModule desde a Fase 7 (onda A): os módulos publicam eventos por ele
        DomainEventsModule,
        CacheModule,
        TasksModule,
        ProjectsModule,
        AIModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // Setup: Create test project
    // a criação de tarefa recusa projeto que não existe (404): o projeto precisa estar no banco
    projectId = (
      await app.get(ProjectRepository).create({
        name: 'Projeto E2E',
        description: 'Projeto dos testes E2E',
        status: 'active',
        color: '#3366ff',
        longTermGoal: 'Longo',
        midTermGoal: 'Médio',
        shortTermGoal: 'Curto',
        plannedHours: 100,
        startDate: new Date(),
        deadline: new Date(Date.now() + 90 * 86400000),
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
    await mongoServer.stop();
  });

  describe('Scenario 1: Create micro-task with historical context', () => {
    it('should create micro-task and generate checklist with historical context', async () => {
      const payload = {
        name: 'Implementar endpoint de autenticação',
        description: 'Setup JWT com validação de token',
        microTaskType: 'complex',
        project: projectId,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 30,
        pertMostLikelyMinutes: 60,
        pertPessimisticMinutes: 90,
      };

      const response = await request(app.getHttpServer() as App)
        .post('/tasks/micro')
        .send(payload)
        .expect(201);

      const body = response.body as TaskResponse;

      expect(body).toBeDefined();
      expect(body._id).toBeDefined();
      expect(body.checklist).toBeDefined();
      expect(Array.isArray(body.checklist)).toBe(true);

      const checklist = body.checklist ?? [];
      expect(checklist.length).toBeGreaterThanOrEqual(3);
      expect(checklist.length).toBeLessThanOrEqual(10);

      // Validate checklist structure
      checklist.forEach((item: ChecklistItemResponse) => {
        expect(item.item).toBeDefined();
        expect(typeof item.completed).toBe('boolean');
        expect(Number.isFinite(item.order || 0)).toBe(true);
      });

      taskId = body._id;
    });

    it('should reject checklist with < 3 items', async () => {
      const payload = {
        name: 'Quick task',
        description: 'Minimal task',
        microTaskType: 'quick',
        project: projectId,
        autoGenerateChecklist: false,
        checklist: [{ item: 'Do something', completed: false }],
        pertOptimisticMinutes: 5,
        pertMostLikelyMinutes: 10,
        pertPessimisticMinutes: 15,
      };

      const response = await request(app.getHttpServer() as App)
        .post('/tasks/micro')
        .send(payload)
        .expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('mínimo 3');
    });
  });

  describe('Scenario 2: Edit checklist items & verify progress', () => {
    it('should update individual checklist item', async () => {
      if (!taskId) {
        throw new Error('taskId not set');
      }

      const response = await request(app.getHttpServer() as App)
        .patch(`/tasks/${taskId}/checklist/0`)
        .send({ completed: true })
        .expect(200);

      const body = response.body as TaskResponse;
      expect(body.checklist).toBeDefined();

      const checklist = body.checklist ?? [];
      expect(checklist[0]?.completed).toBe(true);
      expect(body.completionPercentage).toBeDefined();
      expect(body.completionPercentage).toBeGreaterThan(0);
    });

    it('should update full checklist and persist changes', async () => {
      if (!taskId) {
        throw new Error('taskId not set');
      }

      const updatedChecklist = [
        { item: 'Estruturar projeto', completed: true, order: 0 },
        { item: 'Implementar autenticação', completed: true, order: 1 },
        { item: 'Testar endpoints', completed: false, order: 2 },
        { item: 'Documentar API', completed: false, order: 3 },
      ];

      const response = await request(app.getHttpServer() as App)
        .post(`/tasks/${taskId}/checklist`)
        .send({ checklist: updatedChecklist })
        .expect(200);

      const body = response.body as TaskResponse;
      const checklist = body.checklist ?? [];
      expect(checklist).toHaveLength(4);
      expect(checklist[0]?.completed).toBe(true);
      expect(checklist[2]?.completed).toBe(false);
    });

    it('should calculate correct progress percentage', async () => {
      if (!taskId) {
        throw new Error('taskId not set');
      }

      const response = await request(app.getHttpServer() as App)
        .get(`/tasks/micro/${taskId}`)
        .expect(200);

      const body = response.body as TaskResponse;
      const checklist = body.checklist ?? [];
      const completed = checklist.filter((item: ChecklistItemResponse) => item.completed).length;
      const percentage = Math.round((completed / checklist.length) * 100);

      expect(percentage).toBeGreaterThanOrEqual(0);
      expect(percentage).toBeLessThanOrEqual(100);
    });
  });

  describe('Scenario 3: Reject conclusion with incomplete checklist', () => {
    it('should block task conclusion when checklist < 100%', async () => {
      if (!taskId) {
        throw new Error('taskId not set');
      }

      // Ensure checklist is not 100% complete
      const incompleteChecklist = [
        { item: 'Task 1', completed: true, order: 0 },
        { item: 'Task 2', completed: false, order: 1 },
        { item: 'Task 3', completed: false, order: 2 },
      ];

      await request(app.getHttpServer() as App)
        .post(`/tasks/${taskId}/checklist`)
        .send({ checklist: incompleteChecklist });

      // Try to mark as concluded
      const response = await request(app.getHttpServer() as App)
        .patch(`/tasks/${taskId}/conclude`)
        .expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('incompleto');
      expect(body.message).toContain('%');
    });
  });

  describe('Scenario 4: Allow conclusion when checklist 100%', () => {
    it('should allow task conclusion when checklist is 100% complete', async () => {
      if (!taskId) {
        throw new Error('taskId not set');
      }

      // Set checklist to 100%
      const completeChecklist = [
        { item: 'Task 1', completed: true, order: 0 },
        { item: 'Task 2', completed: true, order: 1 },
        { item: 'Task 3', completed: true, order: 2 },
      ];

      await request(app.getHttpServer() as App)
        .post(`/tasks/${taskId}/checklist`)
        .send({ checklist: completeChecklist });

      // Mark as concluded should succeed
      const response = await request(app.getHttpServer() as App)
        .patch(`/tasks/${taskId}/conclude`)
        .expect(200);

      const body = response.body as TaskResponse;
      expect(body.isConcluded).toBe(true);
    });

    it('should allow task conclusion when task has no checklist', async () => {
      // Create task without micro-type (no checklist required)
      const payload = {
        name: 'Regular task without checklist',
        project: projectId,
        pomodorosPlanned: 1,
        deadline: new Date(Date.now() + 86400000),
      };

      const createResponse = await request(app.getHttpServer() as App)
        .post('/tasks')
        .send(payload)
        .expect(201);

      const createBody = createResponse.body as TaskResponse;
      const regularTaskId = createBody._id;

      // Should allow conclusion without checklist validation
      const concludeResponse = await request(app.getHttpServer() as App)
        .patch(`/tasks/${regularTaskId}/conclude`)
        .expect(200);

      const concludeBody = concludeResponse.body as TaskResponse;
      expect(concludeBody.isConcluded).toBe(true);
    });
  });

  describe('Scenario 5: Validate checklist structure', () => {
    it('should reject checklist with duplicates', async () => {
      const payload = {
        name: 'Duplicate items test',
        description: 'Should fail',
        microTaskType: 'habit',
        project: projectId,
        autoGenerateChecklist: false,
        checklist: [
          { item: 'Same item', completed: false },
          { item: 'Some item', completed: false },
          { item: 'Same Item', completed: false }, // Case-insensitive duplicate
        ],
      };

      const response = await request(app.getHttpServer() as App)
        .post('/tasks/micro')
        .send(payload)
        .expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('duplicado');
    });

    it('should reject checklist with empty items', async () => {
      const payload = {
        name: 'Empty items test',
        description: 'Should fail',
        microTaskType: 'habit',
        project: projectId,
        autoGenerateChecklist: false,
        checklist: [
          { item: 'Valid item', completed: false },
          { item: '', completed: false },
          { item: 'Another item', completed: false },
        ],
      };

      const response = await request(app.getHttpServer() as App)
        .post('/tasks/micro')
        .send(payload)
        .expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('vazi');
    });

    it('should accept checklist with 3-10 valid items', async () => {
      for (let count = 3; count <= 10; count++) {
        const checklist = Array.from({ length: count }, (_, i) => ({
          item: `Item ${i + 1}`,
          completed: false,
        }));

        const payload = {
          name: `Test with ${count} items`,
          description: 'Should pass',
          microTaskType: 'subtask',
          project: projectId,
          autoGenerateChecklist: false,
          checklist,
          pertOptimisticMinutes: 10,
          pertMostLikelyMinutes: 20,
          pertPessimisticMinutes: 30,
        };

        const response = await request(app.getHttpServer() as App)
          .post('/tasks/micro')
          .send(payload)
          .expect(201);

        const body = response.body as TaskResponse;
        expect(body.checklist).toHaveLength(count);
      }
    });

    it('should reject checklist with > 10 items', async () => {
      const checklist = Array.from({ length: 11 }, (_, i) => ({
        item: `Item ${i + 1}`,
        completed: false,
      }));

      const payload = {
        name: 'Too many items',
        description: 'Should fail',
        microTaskType: 'complex',
        project: projectId,
        autoGenerateChecklist: false,
        checklist,
      };

      const response = await request(app.getHttpServer() as App)
        .post('/tasks/micro')
        .send(payload)
        .expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('10');
    });
  });

  describe('Performance: Bulk checklist operations', () => {
    it('should handle 50+ tasks with checklists without lag', async () => {
      const startTime = Date.now();
      const tasks: string[] = [];

      for (let i = 0; i < 50; i++) {
        const payload = {
          name: `Perf test task ${i}`,
          description: `Task ${i} for performance testing`,
          microTaskType: 'habit',
          project: projectId,
          autoGenerateChecklist: true,
          pertOptimisticMinutes: 5,
          pertMostLikelyMinutes: 10,
          pertPessimisticMinutes: 15,
        };

        const response = await request(app.getHttpServer() as App)
          .post('/tasks/micro')
          .send(payload);

        if (response.status === 201) {
          const body = response.body as TaskResponse;
          if (body._id) {
            tasks.push(body._id);
          }
        }
      }

      const elapsed = Date.now() - startTime;
      const avgTime = elapsed / 50;

      expect(tasks).toHaveLength(50);
      expect(avgTime).toBeLessThan(500); // < 500ms per task on average
    });
  });
});
