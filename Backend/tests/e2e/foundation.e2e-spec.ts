import { startE2eApp, type E2eApp } from './support/e2e-app';

interface ChecklistItemResponse {
  item: string;
  completed: boolean;
  order?: number;
}

interface TaskResponse {
  _id?: string;
  name?: string;
  description?: string;
  microTaskType?: string;
  project?: string;
  checklist?: ChecklistItemResponse[];
  pertOptimisticMinutes?: number;
  pertMostLikelyMinutes?: number;
  pertPessimisticMinutes?: number;
  pertExpectedMinutes?: number;
  pertVariance?: number;
  message?: string;
}

describe('Sprint 1: Foundation Backend + Schema (E2E)', () => {
  let e2e: E2eApp;
  let projectId: string;

  beforeAll(async () => {
    e2e = await startE2eApp();
    projectId = await e2e.createProject();
  });

  afterAll(() => e2e?.stop());

  describe('Scenario 1: Create micro-task with valid PERT', () => {
    it('should create micro-task with auto-generated checklist', async () => {
      const payload = {
        name: 'Implementar middleware de autenticação',
        description: 'Setup JWT validation com refresh tokens',
        microTaskType: 'complex',
        project: projectId,
        pomodorosPlanned: 3,
        deadline: new Date(Date.now() + 86400000 * 3),
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 30,
        pertMostLikelyMinutes: 60,
        pertPessimisticMinutes: 120,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

      const body = response.body as TaskResponse;

      // Validate basic structure
      expect(body).toBeDefined();
      expect(body._id).toBeDefined();
      expect(body.name).toBe(payload.name);
      expect(body.microTaskType).toBe('complex');

      // Validate PERT calculation
      expect(body.pertOptimisticMinutes).toBe(30);
      expect(body.pertMostLikelyMinutes).toBe(60);
      expect(body.pertPessimisticMinutes).toBe(120);
      expect(body.pertExpectedMinutes).toBeDefined();
      expect(body.pertVariance).toBeDefined();

      // Validate checklist auto-generation
      expect(body.checklist).toBeDefined();
      expect(Array.isArray(body.checklist)).toBe(true);

      const checklist = body.checklist ?? [];
      expect(checklist.length).toBeGreaterThanOrEqual(3);
      expect(checklist.length).toBeLessThanOrEqual(10);

      // Validate checklist item structure
      checklist.forEach((item: ChecklistItemResponse, index: number) => {
        expect(item).toHaveProperty('item');
        expect(item).toHaveProperty('completed');
        expect(item).toHaveProperty('order');
        expect(typeof item.item).toBe('string');
        expect(item.item.length).toBeGreaterThan(0);
        expect(typeof item.completed).toBe('boolean');
        expect(item.completed).toBe(false);
        expect(item.order).toBe(index);
      });

      // Validate PERT calculation: TE = (O + 4M + P) / 6
      const expectedTE = (30 + 4 * 60 + 120) / 6;
      expect(body.pertExpectedMinutes).toBe(Math.round(expectedTE));
    });
  });

  describe('Scenario 2: Reject micro-task with invalid PERT', () => {
    it('should reject when optimistic >= likely', async () => {
      const payload = {
        name: 'Invalid PERT test 1',
        description: 'optimistic >= likely should fail',
        microTaskType: 'subtask',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 60,
        pertMostLikelyMinutes: 60,
        pertPessimisticMinutes: 120,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('PERT inválido');
      expect(body.message).toContain('optimistic');
    });

    it('should reject when likely >= pessimistic', async () => {
      const payload = {
        name: 'Invalid PERT test 2',
        description: 'likely >= pessimistic should fail',
        microTaskType: 'habit',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 5,
        pertMostLikelyMinutes: 20,
        pertPessimisticMinutes: 20,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('PERT inválido');
    });

    it('should reject when any PERT value <= 0', async () => {
      const payload = {
        name: 'Invalid PERT test 3',
        description: 'negative PERT should fail',
        microTaskType: 'quick',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: -5,
        pertMostLikelyMinutes: 10,
        pertPessimisticMinutes: 20,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('PERT');
    });

    it('should reject when only partial PERT provided', async () => {
      const payload = {
        name: 'Partial PERT test',
        description: 'only some PERT fields provided',
        microTaskType: 'habit',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 5,
        pertMostLikelyMinutes: 10,
        // pessimistic missing
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(400);

      const body = response.body as TaskResponse;
      expect(body.message).toContain('PERT');
    });
  });

  describe('Scenario 3: Generate and persist checklist', () => {
    it('should retrieve micro-task with checklist intact', async () => {
      // Create task
      const createPayload = {
        name: 'Persistência de checklist test',
        description: 'Verify checklist persists in DB',
        microTaskType: 'complex',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 20,
        pertMostLikelyMinutes: 40,
        pertPessimisticMinutes: 80,
      };

      const createResponse = await e2e.http.post('/tasks/micro').send(createPayload).expect(201);

      const createBody = createResponse.body as TaskResponse;
      const taskId = createBody._id || '';
      const originalChecklist = createBody.checklist || [];

      // Retrieve task
      const getResponse = await e2e.http.get(`/tasks/micro/${taskId}`).expect(200);

      const getBody = getResponse.body as TaskResponse;
      const getChecklist = getBody.checklist || [];

      // Verify checklist persisted
      expect(getBody.checklist).toBeDefined();
      expect(getChecklist).toHaveLength(originalChecklist.length);

      // Item-by-item validation
      getChecklist.forEach((item: ChecklistItemResponse, index: number) => {
        expect(item.item).toBe(originalChecklist[index]?.item);
        expect(item.completed).toBe(false);
        expect(item.order).toBe(index);
      });
    });

    it('should update checklist and persist changes', async () => {
      // Create task
      const createPayload = {
        name: 'Checklist update test',
        description: 'Test checklist modification',
        microTaskType: 'habit',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 5,
        pertMostLikelyMinutes: 10,
        pertPessimisticMinutes: 20,
      };

      const createResponse = await e2e.http.post('/tasks/micro').send(createPayload).expect(201);

      const createBody = createResponse.body as TaskResponse;
      const taskId = createBody._id || '';

      // Update checklist
      const updatedChecklist = [
        { item: 'Executar hábito', completed: true, order: 0 },
        { item: 'Registrar resultado', completed: false, order: 1 },
        { item: 'Refletir sobre resultado', completed: false, order: 2 },
      ];

      const updateResponse = await e2e.http
        .post(`/tasks/${taskId}/checklist`)
        .send({ checklist: updatedChecklist })
        .expect(201);

      const updateBody = updateResponse.body as TaskResponse;
      const updateChecklist = updateBody.checklist || [];

      // Verify update response
      expect(updateChecklist).toHaveLength(3);
      expect(updateChecklist[0]?.completed).toBe(true);

      // Verify persistence: retrieve again
      const getResponse = await e2e.http.get(`/tasks/micro/${taskId}`).expect(200);

      const getBody = getResponse.body as TaskResponse;
      const getChecklist = getBody.checklist || [];

      expect(getChecklist[0]?.completed).toBe(true);
      expect(getChecklist[1]?.completed).toBe(false);
    });
  });

  describe('Objetivo SMART', () => {
    const smartObjective = {
      summary: 'Passar no exame',
      specific: 'Estudar os quatro módulos',
      weeklyHours: 6,
      risks: ['Semana de provas'],
    };

    it('guarda o que foi escrito no livro ao criar o projeto e ao editar', async () => {
      const id = await e2e.createProject('Com objetivo', { smartObjective });
      const read = async () => (await e2e.http.get(`/projects/${id}`).expect(200)).body as unknown;
      expect(await read()).toMatchObject({ smartObjective });

      const edited = { ...smartObjective, summary: 'Passar com folga', weeklyHours: 8 };
      await e2e.http.patch(`/projects/${id}`).send({ smartObjective: edited }).expect(200);
      expect(await read()).toMatchObject({ name: 'Com objetivo', smartObjective: edited });
    });

    it('editar outro campo não mexe no objetivo', async () => {
      const id = await e2e.createProject('Objetivo quieto', { smartObjective });
      await e2e.http.patch(`/projects/${id}`).send({ name: 'Novo nome' }).expect(200);
      const { body } = await e2e.http.get(`/projects/${id}`).expect(200);
      expect(body).toMatchObject({ name: 'Novo nome', smartObjective });
    });
  });

  describe('Scenario 4: Bulk insert 100 micro-tasks', () => {
    const types = ['subtask', 'habit', 'quick', 'complex'];

    it('should insert 100 micro-tasks and list them in the project', async () => {
      const bulkProject = await e2e.createProject('Lote');
      const tasks = Array.from({ length: 100 }, (_, i) => ({
        name: `Tarefa do lote ${i + 1}`,
        microTaskType: types[i % 4],
        project: bulkProject,
        pomodorosPlanned: 1,
        deadline: new Date(Date.now() + 86400000),
      }));

      const response = await e2e.http
        .post('/tasks/bulk')
        .send({ tasks, autoDependencies: { mode: 'none' } })
        .expect(201);
      const { insertedCount, taskIds } = response.body as { insertedCount: number; taskIds: string[] };
      expect(insertedCount).toBe(100);
      expect(new Set(taskIds).size).toBe(100);

      const listed = await e2e.http.get(`/projects/${bulkProject}/tasks`).expect(200);
      const saved = listed.body as TaskResponse[];
      expect(saved.map((task) => task._id).sort()).toEqual([...taskIds].sort());
      for (const type of types) {
        expect(saved.filter((task) => task.microTaskType === type)).toHaveLength(25);
      }
    });
  });

  describe('PERT Calculation Verification', () => {
    it('should calculate PERT correctly (E = (O + 4M + P) / 6)', async () => {
      const testCases = [
        { o: 10, m: 20, p: 40, expected: Math.round((10 + 4 * 20 + 40) / 6) },
        { o: 5, m: 10, p: 20, expected: Math.round((5 + 4 * 10 + 20) / 6) },
        { o: 30, m: 60, p: 120, expected: Math.round((30 + 4 * 60 + 120) / 6) },
      ];

      for (const tc of testCases) {
        const payload = {
          name: `PERT calc test: O=${tc.o}, M=${tc.m}, P=${tc.p}`,
          description: 'Verify PERT formula',
          microTaskType: 'quick',
          project: projectId,
          pomodorosPlanned: 1,
          autoGenerateChecklist: true,
          pertOptimisticMinutes: tc.o,
          pertMostLikelyMinutes: tc.m,
          pertPessimisticMinutes: tc.p,
        };

        const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

        const body = response.body as TaskResponse;
        expect(body.pertExpectedMinutes).toBe(tc.expected);
      }
    });
  });

  describe('Edge Cases', () => {
    it('should handle very small PERT values', async () => {
      const payload = {
        name: 'Very small PERT',
        description: 'Minimum viable task',
        microTaskType: 'quick',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 1,
        pertMostLikelyMinutes: 2,
        pertPessimisticMinutes: 3,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

      const body = response.body as TaskResponse;
      expect(body.pertExpectedMinutes).toBeDefined();
      expect(body.pertExpectedMinutes).toBeGreaterThan(0);
    });

    it('should handle large PERT values', async () => {
      const payload = {
        name: 'Large PERT',
        description: 'Very complex task',
        microTaskType: 'complex',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 600,
        pertMostLikelyMinutes: 1200,
        pertPessimisticMinutes: 2400,
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

      const body = response.body as TaskResponse;
      expect(body.pertExpectedMinutes).toBeDefined();
      expect(body.pertExpectedMinutes).toBeGreaterThan(600);
    });

    it('should handle micro-tasks without deadline', async () => {
      const payload = {
        name: 'No deadline task',
        description: 'Task without specific deadline',
        microTaskType: 'habit',
        project: projectId,
        pomodorosPlanned: 1,
        autoGenerateChecklist: true,
        pertOptimisticMinutes: 5,
        pertMostLikelyMinutes: 10,
        pertPessimisticMinutes: 20,
        // deadline omitted
      };

      const response = await e2e.http.post('/tasks/micro').send(payload).expect(201);

      const body = response.body as TaskResponse;
      expect(body._id).toBeDefined();
      // deadline may be null or auto-calculated
    });
  });
});
