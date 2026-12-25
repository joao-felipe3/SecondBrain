import { BadRequestException } from '@nestjs/common';
import { AnchorService } from '@src/routine/anchor.service';
import { ClosingService } from '@src/routine/closing/closing.service';
import { InMemoryTaskRepository } from '../helpers/repositories';

const U = 'u1';
const WED = '2026-12-09';
const THU = '2026-12-10';
const h = (hours: number, minutes = 0) => hours * 60 + minutes;
const NOW = new Date(Date.UTC(2026, 11, 9, 22, 0));

const blocks = [
  {
    id: 'lunch',
    name: 'Almoço',
    kind: 'meal',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startMinute: h(12),
    durationMinutes: 60,
    isAnchor: true,
  },
];

/** Modelo em memória: só o que o serviço usa (findOne/find/create), com filtro por igualdade. */
function fakeModel() {
  const rows: Array<Record<string, any>> = [];
  const match = (row: Record<string, any>, f: Record<string, any>) =>
    Object.entries(f).every(([k, v]) => row[k] === v);
  const lean = (value: unknown) => ({ lean: () => ({ exec: () => Promise.resolve(value) }) });
  return {
    rows,
    find: (f: Record<string, any>) => lean(rows.filter((r) => match(r, f)).map((r) => ({ ...r }))),
    findOne: (f: Record<string, any>) => lean(rows.find((r) => match(r, f)) ?? null),
    create: (doc: Record<string, any>) => {
      rows.push({ ...doc });
      return Promise.resolve(doc);
    },
  };
}

function setup(withAnchor = true) {
  const anchorModel = fakeModel();
  const closingModel = fakeModel();
  const tasks = new InMemoryTaskRepository();
  const publish = jest.fn();
  const list = jest.fn().mockResolvedValue(withAnchor ? blocks : []);
  const routine = { list, inForce: list };
  const anchors = new AnchorService(anchorModel as never, routine as never, tasks, { publish } as never);
  const stepsAi = {
    suggest: jest
      .fn()
      .mockResolvedValue({ available: true, steps: ['Abrir o guia', 'Ler a primeira vogal'] }),
  };
  const layouts = {
    get: jest.fn().mockResolvedValue({ placements: [], savedAt: null }),
  };
  const service = new ClosingService(
    closingModel as never,
    tasks,
    anchors,
    { publish } as never,
    stepsAi as never,
    layouts as never,
  );
  return { service, tasks, closingModel, publish, stepsAi, layouts };
}

const open = (tasks: InMemoryTaskRepository, ...extra: Array<Record<string, unknown>>) =>
  tasks.seed(...extra.map((e) => ({ status: 'doing', pomodorosPlanned: 2, ...e })));

describe('ClosingService.view', () => {
  it('conta como pendente o que está no plano salvo, e ignora a lista antiga do aparelho', async () => {
    const { service, tasks, layouts } = setup();
    const [saved, stale] = tasks.seed(
      { name: 'No plano', status: 'todo', deadline: new Date('2026-12-30') },
      { name: 'Tirada em outro aparelho', status: 'todo', deadline: new Date('2026-12-30') },
    );
    const pending = async () =>
      (await service.view(U, WED, 0, [stale.id])).pending.map((task) => task.name);
    expect(await pending()).toEqual(['Tirada em outro aparelho']);

    layouts.get.mockResolvedValue({
      placements: [{ taskId: saved.id, window: 0 }],
      savedAt: '2026-12-09T10:00:00.000Z',
    });
    expect(await pending()).toEqual(['No plano']);
  });

  it('lista as pendências do dia, sugere o preparo e mostra a âncora de amanhã', async () => {
    const { service, tasks } = setup();
    const [a] = open(tasks, { name: 'Em andamento' });
    tasks.seed({ name: 'Próxima quest', status: 'todo', priority: 5, deadline: new Date('2026-12-30') });
    tasks.seed({ name: 'Feita', isConcluded: true, status: 'done' });

    const view = await service.view(U, WED, 0);
    expect(view.pending.map((t) => t.id)).toEqual([a.id]);
    expect(view.suggestions.map((t) => t.name)).toEqual(['Próxima quest']);
    expect(view.tomorrow).toMatchObject({
      day: THU,
      slots: 3,
      anchor: { blockId: 'lunch', name: 'Almoço' },
    });
    expect(view.closed).toBeNull();
  });

  it('soma as tarefas que o cliente alocou no dia e recusa dia inválido', async () => {
    const { service, tasks } = setup();
    const [t] = tasks.seed({ name: 'Alocada', status: 'todo', deadline: new Date('2026-12-30') });
    expect((await service.view(U, WED, 0, [t.id])).pending).toHaveLength(1);
    await expect(service.view(U, '09/12', 0)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('o modelo de um hábito não é pendência nem sugestão; a ocorrência é', async () => {
    const { service, tasks } = setup();
    const rule = {
      recurringRule: { frequency: 'daily', interval: 1 },
      deadline: new Date('2026-12-09T15:00:00Z'),
    };
    const [template, instance] = tasks.seed(
      { name: 'Ler (série)', status: 'todo', ...rule, isRecurringInstance: false },
      { name: 'Ler', status: 'todo', ...rule, isRecurringInstance: true, parentRecurringId: 'x' },
    );
    const view = await service.view(U, WED, 0);
    expect(view.pending.map((t) => t.id)).toEqual([instance.id]);
    expect(view.suggestions).toEqual([]);

    // nem se um aparelho antigo mandar guardar
    await service.close(U, { day: WED, items: [{ taskId: template.id }] }, NOW);
    expect(tasks.get(template.id)?.shelf).toBeFalsy();
  });

  it('presa a um dia que passou, a tarefa volta às sugestões; a de amanhã já está preparada', async () => {
    const { service, tasks } = setup();
    const quest = { status: 'todo', deadline: new Date('2026-12-30'), anchorBlockId: 'lunch' };
    tasks.seed(
      { name: 'Esquecida', ...quest, anchorDay: '2026-12-01' },
      { name: 'Preparada', ...quest, anchorDay: THU },
    );
    const view = await service.view(U, WED, 0);
    expect(view.suggestions.map((t) => t.name)).toEqual(['Esquecida']);
  });

  it('não lista o que já está guardado', async () => {
    const { service, tasks } = setup();
    open(tasks, { name: 'Guardada', shelf: 'parked' });
    const view = await service.view(U, WED, 0);
    expect(view.pending).toEqual([]);
    expect(view.parkedCount).toBe(1);
  });
});

describe('ClosingService.close', () => {
  it('sem escolha, guarda as pendências (padrão) e não apaga nada', async () => {
    const { service, tasks, publish } = setup();
    const [a, b] = open(tasks, { name: 'A' }, { name: 'B' });
    const result = await service.close(
      U,
      { day: WED, items: [{ taskId: a.id }, { taskId: b.id }] },
      NOW,
    );
    expect(result.items.map((i) => i.destination)).toEqual(['park', 'park']);
    expect((await tasks.findById(a.id))?.shelf).toBe('parked');
    expect((await tasks.findById(a.id))?.shelvedDay).toBe(WED);
    expect(tasks.rows.size).toBe(2);
    expect(publish).toHaveBeenCalledWith(
      'day.closed',
      expect.objectContaining({ day: WED, shelvedCount: 2 }),
    );
  });

  it('ancora amanhã na primeira âncora e respeita o limite de 3, guardando o que não coube', async () => {
    const { service, tasks } = setup();
    const four = open(tasks, { name: '1' }, { name: '2' }, { name: '3' }, { name: '4' });
    const result = await service.close(
      U,
      { day: WED, items: four.map((t) => ({ taskId: t.id, destination: 'anchor' })) },
      NOW,
    );
    const anchored = result.items.filter((i) => i.destination === 'anchor');
    expect(anchored).toHaveLength(3);
    expect(result.notAnchored).toEqual([four[3].id]);
    expect((await tasks.findById(four[3].id))?.shelf).toBe('parked');
    expect(await tasks.findById(four[0].id)).toMatchObject({ anchorBlockId: 'lunch', anchorDay: THU });
  });

  it('prepara até 3 itens: tarefa existente ou item novo, presos à âncora de amanhã', async () => {
    const { service, tasks } = setup();
    const [existing] = tasks.seed({ name: 'Existente', status: 'todo' });
    const result = await service.close(
      U,
      {
        day: WED,
        prepare: [{ taskId: existing.id }, { name: 'Separar o material' }, { name: 'a' }, { name: 'b' }],
      },
      NOW,
    );
    expect(result.prepared).toHaveLength(3);
    expect(result.prepared.every((p) => p.anchored)).toBe(true);
    const created = [...tasks.rows.values()].find((t) => t.name === 'Separar o material');
    expect(created).toMatchObject({ kind: 'quest', anchorBlockId: 'lunch', anchorDay: THU });
  });

  it('sem âncora amanhã, o preparo vira tarefa com prazo amanhã, sem prender a nada', async () => {
    const { service, tasks } = setup(false);
    const result = await service.close(U, { day: WED, prepare: [{ name: 'Separar o material' }] }, NOW);
    expect(result.prepared[0]).toMatchObject({ anchored: false });
    const created = [...tasks.rows.values()].find((t) => t.name === 'Separar o material');
    expect(created?.anchorBlockId).toBeUndefined();
    expect(created!.deadline!.toISOString().startsWith(THU)).toBe(true);
  });

  it('quebra em micro-passos: os passos entram no checklist e a tarefa fica guardada', async () => {
    const { service, tasks } = setup();
    const [t] = open(tasks, { name: 'Grande' });
    await service.close(
      U,
      {
        day: WED,
        items: [
          { taskId: t.id, destination: 'split', steps: ['abrir o arquivo', ' ', 'ler a seção 1'] },
        ],
      },
      NOW,
    );
    const saved = await tasks.findById(t.id);
    expect(saved?.shelf).toBe('parked');
    expect(saved?.checklist).toEqual([
      { item: 'abrir o arquivo', completed: false, order: 0 },
      { item: 'ler a seção 1', completed: false, order: 1 },
    ]);
  });

  it('arquiva quando o destino é arquivar', async () => {
    const { service, tasks } = setup();
    const [t] = open(tasks, { name: 'Velha' });
    await service.close(U, { day: WED, items: [{ taskId: t.id, destination: 'archive' }] }, NOW);
    expect((await tasks.findById(t.id))?.shelf).toBe('archived');
  });

  it('fechar de novo devolve o primeiro encerramento, sem regravar nem reavisar', async () => {
    const { service, tasks, closingModel, publish } = setup();
    const [t] = open(tasks, { name: 'A' });
    await service.close(U, { day: WED, items: [{ taskId: t.id }] }, NOW);
    const again = await service.close(
      U,
      { day: WED, items: [{ taskId: t.id, destination: 'archive' }] },
      new Date(),
    );
    expect(again.alreadyClosed).toBe(true);
    expect(closingModel.rows).toHaveLength(1);
    expect(publish.mock.calls.filter((c) => c[0] === 'day.closed')).toHaveLength(1);
    expect((await tasks.findById(t.id))?.shelf).toBe('parked');
  });

  it('a versão rápida da manhã seguinte fecha o dia anterior e marca como tardia', async () => {
    const { service, tasks, publish } = setup();
    const [t] = open(tasks, { name: 'A' });
    await service.close(
      U,
      { day: WED, late: true, items: [{ taskId: t.id }] },
      new Date(Date.UTC(2026, 11, 10, 8)),
    );
    expect(publish).toHaveBeenCalledWith('day.closed', expect.objectContaining({ late: true }));
    expect((await service.view(U, WED, 0)).closed).toMatchObject({ late: true });
  });

  it('ignora tarefa que não existe sem falhar', async () => {
    const { service } = setup();
    const result = await service.close(U, { day: WED, items: [{ taskId: 'f'.repeat(24) }] }, NOW);
    expect(result.items).toEqual([]);
  });
});

describe('plano do dia', () => {
  it('a tarefa guardada sai do conjunto que o plano considera', async () => {
    const { tasks } = setup();
    tasks.seed({ name: 'No jogo' }, { name: 'Guardada', shelf: 'parked' });
    const visible = await tasks.find({ concluded: false, done: false, shelved: false });
    expect(visible.map((t) => t.name)).toEqual(['No jogo']);
  });
});

describe('ClosingService.suggestSteps', () => {
  it('manda à IA o contexto da tarefa e o que a pessoa digitou', async () => {
    const { service, tasks, stepsAi } = setup();
    const [task] = open(tasks, {
      name: 'Exercitar pronúncia das vogais',
      description: 'com áudio guia',
      project: 'Mandarim',
      pomodorosPlanned: 2,
    });
    const result = await service.suggestSteps('u1', {
      taskId: task.id,
      day: '2026-12-09',
      hint: '  só tenho o celular  ',
      existingSteps: ['Abrir o guia', ' '],
    });
    expect(result).toEqual({ available: true, steps: ['Abrir o guia', 'Ler a primeira vogal'] });
    expect(stepsAi.suggest).toHaveBeenCalledWith(
      'u1',
      '2026-12-09',
      expect.objectContaining({
        name: 'Exercitar pronúncia das vogais',
        description: 'com áudio guia',
        project: 'Mandarim',
        hint: 'só tenho o celular',
        existingSteps: ['Abrir o guia'],
      }),
    );
  });

  it('tarefa que não existe dá 404 e dia inválido dá 400, sem gastar a IA', async () => {
    const { service, stepsAi } = setup();
    await expect(service.suggestSteps('u1', { taskId: 'nada', day: '2026-12-09' })).rejects.toThrow(
      'Tarefa não encontrada',
    );
    await expect(service.suggestSteps('u1', { taskId: 'x', day: 'ontem' })).rejects.toThrow(
      'AAAA-MM-DD',
    );
    expect(stepsAi.suggest).not.toHaveBeenCalled();
  });
});

describe('ClosingService.close com o painel aberto há um tempo', () => {
  it('a tarefa concluída nesse meio tempo não vai para a estante nem para o preparo', async () => {
    const { service, tasks } = setup();
    const [a, b] = open(tasks, { name: 'Concluída' }, { name: 'Preparada' });
    await tasks.update(a.id, { isConcluded: true, status: 'done' });
    await tasks.update(b.id, { isConcluded: true, status: 'done' });
    const result = await service.close(
      U,
      { day: WED, prepare: [{ taskId: b.id }], items: [{ taskId: a.id, destination: 'park' }] },
      NOW,
    );
    expect(result.items).toEqual([]);
    expect(result.prepared).toEqual([]);
    expect((await tasks.findById(a.id))?.shelf).toBeFalsy();
  });
});
