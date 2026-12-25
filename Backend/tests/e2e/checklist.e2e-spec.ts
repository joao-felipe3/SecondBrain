import { startE2eApp, type E2eApp } from './support/e2e-app';

interface ChecklistItemResponse {
  item: string;
  completed: boolean;
  completedAt?: string;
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
 * 3. Complete 100% → save → enable "Concluir" → success
 */
describe('Sprint 2: Checklist Validation & Historical Context (E2E)', () => {
  let e2e: E2eApp;
  let projectId: string;
  let taskId: string;

  beforeAll(async () => {
    e2e = await startE2eApp();
    projectId = await e2e.createProject();
  });

  afterAll(() => e2e?.stop());

  describe('Scenario 1: Create micro-task with historical context', () => {
    it('should create micro-task and generate checklist with historical context', async () => {
      const payload = {
        name: 'Implementar endpoint de autenticação',
        description: 'Setup JWT com validação de token',
        microTaskType: 'complex',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 30,
        pertMostLikelyMinutes: 60,
        pertPessimisticMinutes: 90,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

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
        pomodorosPlanned: 1,
        autoGenerateChecklist: false,
        checklist: [{ item: 'Do something', completed: false }],
        pertOptimisticMinutes: 5,
        pertMostLikelyMinutes: 10,
        pertPessimisticMinutes: 15,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('mínimo 3');
    });
  });

  describe('Scenario 2: Edit checklist items & verify progress', () => {
    it('should update individual checklist item', async () => {
      if (!taskId) {
        throw new Error('taskId not set');
      }

      const response = await e2e.http
        .patch(`/tasks/${taskId}/checklist/0`)
        .send({ completed: true })
        .expect(200);

      const body = response.body as TaskResponse;
      expect(body.checklist).toBeDefined();

      const checklist = body.checklist ?? [];
      expect(checklist[0]?.completed).toBe(true);
      const saved = await e2e.http.get(`/tasks/${taskId}`).expect(200);
      const at = (saved.body as TaskResponse).checklist?.[0]?.completedAt;
      expect(at).toBe(checklist[0]?.completedAt);
      expect(Number.isNaN(Date.parse(at ?? ''))).toBe(false);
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

      const response = await e2e.http
        .post(`/tasks/${taskId}/checklist`)
        .send({ checklist: updatedChecklist })
        .expect(201);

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

      const response = await e2e.http.get(`/tasks/micro/${taskId}`).expect(200);

      const checklist = (response.body as TaskResponse).checklist ?? [];
      expect(checklist.map((item) => item.completed)).toEqual([true, true, false, false]);

      // 3 de 4
      const updated = await e2e.http
        .patch(`/tasks/${taskId}/checklist/2`)
        .send({ completed: true })
        .expect(200);
      expect((updated.body as TaskResponse).completionPercentage).toBe(75);
    });
  });

  describe('Scenario 3: Allow conclusion when checklist 100%', () => {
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

      await e2e.http.post(`/tasks/${taskId}/checklist`).send({ checklist: completeChecklist });

      // Mark as concluded should succeed
      const response = await e2e.http.patch(`/tasks/${taskId}/conclude`).expect(200);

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

      const createResponse = await e2e.http.post('/tasks').send(payload).expect(201);

      const createBody = createResponse.body as TaskResponse;
      const regularTaskId = createBody._id;

      // Should allow conclusion without checklist validation
      const concludeResponse = await e2e.http.patch(`/tasks/${regularTaskId}/conclude`).expect(200);

      const concludeBody = concludeResponse.body as TaskResponse;
      expect(concludeBody.isConcluded).toBe(true);
    });
  });

  describe('Scenario 4: Validate checklist structure', () => {
    it('should reject checklist with duplicates', async () => {
      const payload = {
        name: 'Duplicate items test',
        description: 'Should fail',
        microTaskType: 'habit',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: false,
        checklist: [
          { item: 'Same item', completed: false },
          { item: 'Some item', completed: false },
          { item: 'Same Item', completed: false }, // Case-insensitive duplicate
        ],
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('duplicado');
    });

    it('should ignore blank items', async () => {
      const payload = {
        name: 'Empty items test',
        description: 'O item em branco sai e os outros ficam',
        microTaskType: 'habit',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: false,
        checklist: [
          { item: 'Valid item', completed: false },
          { item: '', completed: false },
          { item: 'Another item', completed: false },
          { item: 'Last item', completed: false },
        ],
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

      const { checklist = [] } = response.body as TaskResponse;
      expect(checklist.map((entry) => entry.item)).toEqual(['Valid item', 'Another item', 'Last item']);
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
          pomodorosPlanned: 1,
          autoGenerateChecklist: false,
          checklist,
          pertOptimisticMinutes: 10,
          pertMostLikelyMinutes: 20,
          pertPessimisticMinutes: 30,
        };

        const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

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
        pomodorosPlanned: 1,
        autoGenerateChecklist: false,
        checklist,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('10');
    });
  });
});
