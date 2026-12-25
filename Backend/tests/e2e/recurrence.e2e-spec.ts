import { startE2eApp, type E2eApp } from './support/e2e-app';

interface OccurrenceBody {
  _id: string;
  name: string;
  status: string;
  deadline: string;
  isConcluded: boolean;
  recurringState: string;
  parentRecurringId?: string;
  isRecurringInstance?: boolean;
}

interface HabitSummary {
  id: string;
  currentStreak: number;
  completedCount: number;
  skippedCount: number;
}

/**
 * Hábitos do começo ao fim: criar, concluir e pular, com a próxima ocorrência aparecendo sozinha.
 * Pausar, encerrar, adiar e editar a série estão em `tests/integration/task-lifecycle.characterization.spec.ts`.
 */
describe('Hábitos (ponta a ponta)', () => {
  let e2e: E2eApp;
  let projectId: string;

  beforeAll(async () => {
    e2e = await startE2eApp();
    projectId = await e2e.createProject();
  });

  afterAll(() => e2e?.stop());

  /** O próximo dia da semana pedido (0 = domingo), ao meio-dia UTC, sempre depois de hoje. */
  function nextWeekday(weekday: number): Date {
    const date = new Date();
    date.setUTCHours(12, 0, 0, 0);
    do date.setUTCDate(date.getUTCDate() + 1);
    while (date.getUTCDay() !== weekday);
    return date;
  }

  async function createHabit(
    name: string,
    deadline: Date,
    rule: Record<string, unknown>,
  ): Promise<OccurrenceBody> {
    const { body } = await e2e.http
      .post('/tasks/habit/create')
      .send({
        name,
        deadline,
        project: projectId,
        microTaskType: 'habit',
        pomodorosPlanned: 1,
        checklist: ['Preparar', 'Fazer', 'Anotar'],
        autoGenerateChecklist: false,
        recurringRule: { interval: 1, ...rule },
      })
      .expect(201);
    return body as OccurrenceBody;
  }

  /** A ocorrência aberta da série, como aparece na lista de tarefas. */
  async function openOccurrence(seriesId: string): Promise<OccurrenceBody> {
    const { body } = await e2e.http.get('/tasks').expect(200);
    const open = (body as OccurrenceBody[]).filter(
      (task) => task.isRecurringInstance && !task.isConcluded && task.parentRecurringId === seriesId,
    );
    expect(open).toHaveLength(1);
    return open[0];
  }

  const conclude = (id: string) => e2e.http.patch(`/tasks/${id}/conclude`).expect(200);

  async function summaryOf(seriesId: string): Promise<HabitSummary | undefined> {
    const { body } = await e2e.http.get('/habits/dashboard').expect(200);
    return (body as { habits: HabitSummary[] }).habits.find((habit) => habit.id === seriesId);
  }

  it('segunda, quarta e sexta: cada conclusão traz o próximo dia da lista', async () => {
    let current = await createHabit('Academia', nextWeekday(1), {
      frequency: 'weekly',
      daysOfWeek: [1, 3, 5],
    });
    expect(current).toMatchObject({ status: 'todo', recurringState: 'pending' });
    const seriesId = String(current.parentRecurringId);

    const days: number[] = [];
    for (let i = 0; i < 4; i++) {
      days.push(new Date(current.deadline).getUTCDay());
      await conclude(current._id);
      current = await openOccurrence(seriesId);
      expect(current.name).toBe('Academia');
    }
    expect(days).toEqual([1, 3, 5, 1]);
  });

  it('se a data escolhida não é um dia do hábito, a primeira cai no dia seguinte da lista', async () => {
    const first = await createHabit('Corrida', nextWeekday(2), {
      frequency: 'weekly',
      daysOfWeek: [1, 3, 5],
    });
    expect(new Date(first.deadline).getUTCDay()).toBe(3);
  });

  it('pular um dia não quebra a sequência', async () => {
    const today = new Date();
    today.setUTCHours(12, 0, 0, 0);
    const first = await createHabit('Meditar', today, { frequency: 'daily' });
    const seriesId = String(first.parentRecurringId);

    await conclude(first._id);
    await conclude((await openOccurrence(seriesId))._id);
    expect(await summaryOf(seriesId)).toMatchObject({ currentStreak: 2, completedCount: 2 });

    const skipped = await openOccurrence(seriesId);
    const { body } = await e2e.http.post(`/tasks/${skipped._id}/skip`).expect(201);
    expect(body).toMatchObject({ recurringState: 'skipped', isConcluded: true });

    await conclude((await openOccurrence(seriesId))._id);
    expect(await summaryOf(seriesId)).toMatchObject({
      currentStreak: 3,
      completedCount: 3,
      skippedCount: 1,
    });
  });

  it('recusa um hábito sem regra de repetição', async () => {
    await e2e.http
      .post('/tasks/habit/create')
      .send({ name: 'Sem regra', project: projectId, microTaskType: 'habit', pomodorosPlanned: 1 })
      .expect(400);
  });
});
