import { startE2eApp, type E2eApp } from './support/e2e-app';

interface TaskBody {
  _id: string;
  name: string;
  status: string;
  statusUpdatedAt?: string;
  isConcluded: boolean;
  kanbanOrder: number;
  message?: string;
}

/** Mural: colunas, ordem, genealogia e o retorno de conclusão, pelas mesmas rotas que a tela usa. */
describe('Mural de tarefas (ponta a ponta)', () => {
  let e2e: E2eApp;
  let projectId: string;

  beforeAll(async () => {
    e2e = await startE2eApp();
    projectId = await e2e.createProject();
  });

  afterAll(() => e2e?.stop());

  async function createTask(name: string, extra: Record<string, unknown> = {}): Promise<TaskBody> {
    const { body } = await e2e.http
      .post('/tasks')
      .send({ name, project: projectId, pomodorosPlanned: 1, ...extra })
      .expect(201);
    return body as TaskBody;
  }

  async function move(id: string, status: string, extra: Record<string, unknown> = {}) {
    const { body } = await e2e.http
      .patch(`/tasks/${id}/status`)
      .send({ status, ...extra })
      .expect(200);
    return body as TaskBody;
  }

  const read = async (id: string) => (await e2e.http.get(`/tasks/${id}`).expect(200)).body as TaskBody;

  describe('colunas', () => {
    it('a tarefa nasce em "a fazer" e passa pelas colunas até ser concluída', async () => {
      const task = await createTask('Escrever o relatório');
      expect(task).toMatchObject({ status: 'todo', isConcluded: false });

      for (const status of ['doing', 'review']) {
        expect(await move(task._id, status)).toMatchObject({ status, isConcluded: false });
        const saved = await read(task._id);
        expect(saved.status).toBe(status);
        expect(saved.statusUpdatedAt).toBeDefined();
      }

      expect(await move(task._id, 'done')).toMatchObject({ status: 'done', isConcluded: true });
      expect(await read(task._id)).toMatchObject({ status: 'done', isConcluded: true });
    });

    it('a concluída não sai de "concluído"', async () => {
      const task = await createTask('Já feita');
      await move(task._id, 'done');
      await e2e.http.patch(`/tasks/${task._id}/status`).send({ status: 'doing' }).expect(400);
      expect(await read(task._id)).toMatchObject({ status: 'done', isConcluded: true });
    });

    it('recusa coluna que não existe, id inválido e tarefa que não existe', async () => {
      const task = await createTask('Parada');
      const status = { status: 'doing' };
      await e2e.http.patch(`/tasks/${task._id}/status`).send({ status: 'pending' }).expect(400);
      await e2e.http.patch('/tasks/nao-e-um-id/status').send(status).expect(400);
      await e2e.http
        .patch(`/tasks/${'0'.repeat(24)}/status`)
        .send(status)
        .expect(404);
    });

    it('só conclui com o checklist completo, por qualquer caminho (Fase 2, requisito 5)', async () => {
      const checklist = [
        { item: 'Rascunho', completed: true, order: 0 },
        { item: 'Revisão', completed: false, order: 1 },
      ];
      const task = await createTask('Com passos', { checklist });
      const refused = [
        await e2e.http.patch(`/tasks/${task._id}/status`).send({ status: 'done' }).expect(409),
        await e2e.http.patch(`/tasks/${task._id}/conclude`).expect(409),
        await e2e.http.patch(`/tasks/${task._id}`).send({ isConcluded: true }).expect(409),
      ];
      for (const { body } of refused) {
        expect((body as TaskBody).message).toContain('Checklist incompleto: 1/2 (50%)');
      }
      expect(await read(task._id)).toMatchObject({ status: 'todo', isConcluded: false });

      await e2e.http.patch(`/tasks/${task._id}/checklist/1`).send({ completed: true }).expect(200);
      expect(await move(task._id, 'done')).toMatchObject({ status: 'done', isConcluded: true });
    });
  });

  describe('ordem na coluna', () => {
    it('quem chega vai para o fim, e dá para soltar no começo ou no meio', async () => {
      const column = await e2e.createProject('Só para a ordem');
      const tasks: TaskBody[] = [];
      for (const name of ['A', 'B', 'C', 'D']) {
        const task = await createTask(name, { project: column });
        tasks.push(await move(task._id, 'doing'));
      }
      const inOrder = async () => {
        const { body } = await e2e.http.get(`/projects/${column}/tasks`).expect(200);
        return (body as TaskBody[])
          .sort((a, b) => a.kanbanOrder - b.kanbanOrder)
          .map((task) => task.name);
      };
      expect(await inOrder()).toEqual(['A', 'B', 'C', 'D']);

      await move(tasks[3]._id, 'doing', { toIndex: 0 });
      expect(await inOrder()).toEqual(['D', 'A', 'B', 'C']);

      const late = await createTask('E', { project: column });
      await move(late._id, 'doing', { toIndex: 2 });
      expect(await inOrder()).toEqual(['D', 'A', 'E', 'B', 'C']);
    });
  });

  describe('genealogia', () => {
    it('mostra a cadeia de cima, da raiz para baixo, e os filhos diretos', async () => {
      const root = await createTask('Raiz');
      const middle = await createTask('Meio', { parentTaskId: root._id });
      const leaf = await createTask('Folha', { parentTaskId: middle._id });
      const names = async (id: string) => {
        const { body } = await e2e.http.get(`/tasks/${id}/lineage`).expect(200);
        const { ancestors, children, warnings } = body as Record<string, Array<{ name: string }>>;
        expect(warnings).toEqual([]);
        return { up: ancestors.map((node) => node.name), down: children.map((node) => node.name) };
      };

      expect(await names(root._id)).toEqual({ up: [], down: ['Meio'] });
      expect(await names(middle._id)).toEqual({ up: ['Raiz'], down: ['Folha'] });
      expect(await names(leaf._id)).toEqual({ up: ['Raiz', 'Meio'], down: [] });
    });
  });

  describe('retorno de conclusão', () => {
    const feedbackUrl = (id: string) => `/tasks/${id}/completion-feedback`;

    it('com a IA fora do ar, responde com o texto pronto', async () => {
      const task = await createTask('Sem IA');
      await move(task._id, 'done');
      const { body } = await e2e.http.post(feedbackUrl(task._id)).send({}).expect(201);
      const feedback = JSON.parse((body as { feedback: string }).feedback) as Record<string, string>;
      expect(feedback.celebration).toBeTruthy();
      expect(feedback.question).toContain('impedimento');
    });

    it('guarda o que a pessoa escreveu e devolve o mais recente', async () => {
      const task = await createTask('Com retorno');
      await move(task._id, 'done');
      const answer = (celebration: string) => ({
        celebration,
        validation: 'Revisão final aprovada',
        question: 'Houve algum impedimento?',
        impediments: 'Nenhum impedimento relevante',
      });
      await e2e.http.post(feedbackUrl(task._id)).send(answer('Primeira')).expect(201);
      await e2e.http.post(feedbackUrl(task._id)).send(answer('Segunda')).expect(201);

      const { body } = await e2e.http.get(feedbackUrl(task._id)).expect(200);
      expect(JSON.parse((body as { feedback: string }).feedback)).toMatchObject(answer('Segunda'));
    });
  });
});
