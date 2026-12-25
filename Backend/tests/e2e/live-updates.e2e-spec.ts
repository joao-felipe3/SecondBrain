import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { GanttService } from '../../src/projects/services/visualization';
import { startE2eApp, type E2eApp } from './support/e2e-app';

interface SseMessage {
  type: string;
  view?: string;
  origin?: string;
  projectId?: string;
}

/** Abre o fluxo SSE e junta as mensagens até `close()`. */
function openStream(port: number) {
  const messages: SseMessage[] = [];
  let buffer = '';
  let req: http.ClientRequest | null = null;
  const ready = new Promise<void>((resolve, reject) => {
    req = http.get({ port, path: '/events/stream', headers: { accept: 'text/event-stream' } }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => {
        buffer += chunk;
        let cut = buffer.indexOf('\n\n');
        while (cut >= 0) {
          const block = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const data = block
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trim())
            .join('');
          if (data) messages.push(JSON.parse(data) as SseMessage);
          if (messages.length === 1) resolve();
          cut = buffer.indexOf('\n\n');
        }
      });
    });
    req.on('error', reject);
  });
  return { messages, ready, close: () => req?.destroy() };
}

async function until(check: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!check() && Date.now() < end) await new Promise((r) => setTimeout(r, 25));
}

/** Onda C da Fase 7: cache das leituras e avisos ao vivo, com o Nest de verdade e o Mongo em memória. */
describe('Avisos ao vivo e cache das leituras (E2E)', () => {
  let e2e: E2eApp;
  let port: number;
  const api = () => e2e.http;

  beforeAll(async () => {
    e2e = await startE2eApp();
    await e2e.app.listen(0);
    port = (e2e.app.getHttpServer().address() as AddressInfo).port;
  });

  afterAll(() => e2e?.stop());

  it('avisa as visões que mudaram, com a aba que gravou', async () => {
    const stream = openStream(port);
    await stream.ready;
    expect(stream.messages[0]).toEqual({ type: 'ready' });

    await api()
      .post('/tasks')
      .set('X-Client-Id', 'aba-1')
      .send({ name: 'Ler o capítulo 3', pomodorosPlanned: 1 })
      .expect(201);

    await until(() => stream.messages.some((m) => m.view === 'tasks'));
    stream.close();
    const tasks = stream.messages.find((m) => m.view === 'tasks');
    expect(tasks).toMatchObject({ type: 'view.updated', origin: 'aba-1' });
    expect(stream.messages.map((m) => m.view)).toEqual(
      expect.arrayContaining(['tasks', 'gantt', 'critical-path']),
    );
  });

  it('o Gantt guardado é igual ao calculado na hora, antes e depois de uma gravação', async () => {
    const project = await api()
      .post('/projects')
      .send({
        name: 'Livro',
        description: 'Escrever o livro',
        color: '#336699',
        status: 'active',
        startDate: '2026-12-01',
        deadline: '2027-06-30',
        plannedHours: 40,
        shortTermGoal: 'Capítulo 1',
        midTermGoal: 'Metade',
        longTermGoal: 'Livro pronto',
      })
      .expect(201);
    const projectId = String(project.body._id);
    const task = await api()
      .post('/tasks')
      .send({ name: 'Capítulo 1', project: projectId, pomodorosPlanned: 2 })
      .expect(201);
    const gantt = e2e.app.get(GanttService);
    const fresh = async () =>
      JSON.parse(JSON.stringify(await gantt.getGanttData(projectId, { includeCompleted: true })));

    const first = await api().get(`/projects/${projectId}/gantt-data`).expect(200);
    const again = await api().get(`/projects/${projectId}/gantt-data`).expect(200);
    expect(again.body).toEqual(first.body);
    expect(first.body).toEqual(await fresh());

    // a gravação derruba a leitura guardada: o próximo GET já mostra o nome novo
    await api()
      .patch(`/tasks/${String(task.body._id)}`)
      .send({ name: 'Capítulo 1 (revisto)' })
      .expect(200);
    const after = await api().get(`/projects/${projectId}/gantt-data`).expect(200);
    expect(after.body.tasks.map((t: { name: string }) => t.name)).toContain('Capítulo 1 (revisto)');
    expect(after.body).toEqual(await fresh());
  });
});
