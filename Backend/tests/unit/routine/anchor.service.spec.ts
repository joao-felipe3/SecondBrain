import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AnchorService } from '@src/routine/anchor.service';
import { InMemoryTaskRepository } from '../helpers/repositories';

const U = 'u1';
const WED = '2026-12-09';
const h = (hours: number, minutes = 0) => hours * 60 + minutes;
const at = (hours: number, minutes = 0) => new Date(Date.UTC(2026, 11, 9, hours, minutes));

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
  {
    id: 'home',
    name: 'Chegar em casa',
    kind: 'commute',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startMinute: h(18),
    durationMinutes: 30,
    isAnchor: true,
  },
  {
    id: 'gym',
    name: 'Treino',
    kind: 'workout',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startMinute: h(7),
    durationMinutes: 60,
    isAnchor: false,
  },
];

function fakeModel() {
  const rows: Array<Record<string, any>> = [];
  const match = (row: Record<string, any>, f: Record<string, any>) =>
    Object.entries(f).every(([k, v]) => row[k] === v);
  const lean = (value: unknown) => ({ lean: () => ({ exec: () => Promise.resolve(value) }) });
  return {
    rows,
    find: (f: Record<string, any>) => lean(rows.filter((r) => match(r, f)).map((r) => ({ ...r }))),
    findOne: (f: Record<string, any>) => lean(rows.find((r) => match(r, f)) ?? null),
    deleteOne: (f: Record<string, any>) => ({
      exec: () => {
        const at = rows.findIndex((r) => match(r, f));
        if (at >= 0) rows.splice(at, 1);
        return Promise.resolve({ deletedCount: at >= 0 ? 1 : 0 });
      },
    }),
    create: (doc: Record<string, any>) => {
      rows.push({ ...doc });
      return Promise.resolve(doc);
    },
  };
}

function setup() {
  const model = fakeModel();
  const tasks = new InMemoryTaskRepository();
  const publish = jest.fn();
  const list = jest.fn().mockResolvedValue(blocks);
  const routine = { list, inForce: list };
  const service = new AnchorService(model as never, routine as never, tasks, { publish } as never);
  return { service, model, tasks, publish };
}

describe('AnchorService.complete', () => {
  it('grava o toque, publica anchor.completed e guarda a hora', async () => {
    const { service, model, publish } = setup();
    const result = await service.complete(U, { blockId: 'lunch', day: WED }, at(12, 20));
    expect(result).toMatchObject({ alreadyDone: false, completedAt: at(12, 20).toISOString() });
    expect(model.rows).toHaveLength(1);
    expect(publish).toHaveBeenCalledWith(
      'anchor.completed',
      expect.objectContaining({ blockId: 'lunch', day: WED, name: 'Almoço' }),
    );
  });

  it('tocar de novo devolve o primeiro toque, sem regravar nem reavisar (a janela do Combo não reinicia)', async () => {
    const { service, model, publish } = setup();
    await service.complete(U, { blockId: 'lunch', day: WED }, at(12, 20));
    const again = await service.complete(U, { blockId: 'lunch', day: WED }, at(13, 5));
    expect(again).toMatchObject({ alreadyDone: true, completedAt: at(12, 20).toISOString() });
    expect(model.rows).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('recusa bloco que não é âncora e bloco que não existe', async () => {
    const { service } = setup();
    await expect(service.complete(U, { blockId: 'gym', day: WED })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.complete(U, { blockId: 'xx', day: WED })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('âncora avulsa pede nome e vale sem bloco na rotina', async () => {
    const { service, model } = setup();
    await expect(service.complete(U, { blockId: 'manual:cafe', day: WED })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await service.complete(U, { blockId: 'manual:cafe', day: WED, label: 'Café' }, at(9));
    expect(model.rows[0]).toMatchObject({ blockId: 'manual:cafe', label: 'Café' });
  });
});

describe('âncora marcada por engano', () => {
  const tzOffsetMinutes = 180; // Brasília

  it('recusa um dia que ainda não chegou, no relógio de quem toca', async () => {
    const { service, model } = setup();
    // 02:30 em UTC do dia 9 ainda é dia 8 em Brasília
    await expect(
      service.complete(U, { blockId: 'lunch', day: WED, tzOffsetMinutes }, at(2, 30)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.rows).toHaveLength(0);
    await service.complete(U, { blockId: 'lunch', day: WED, tzOffsetMinutes }, at(3));
    expect(model.rows).toHaveLength(1);
  });

  it('sem o fuso, recusa só o dia que não começou em lugar nenhum', async () => {
    const { service } = setup();
    await expect(
      service.complete(U, { blockId: 'lunch', day: '2026-12-11' }, at(12)),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.complete(U, { blockId: 'lunch', day: '2026-12-08' }, at(12)),
    ).resolves.toBeDefined();
  });

  it('desfazer solta a âncora e avisa; de novo, não faz nada', async () => {
    const { service, model, publish } = setup();
    await service.complete(U, { blockId: 'lunch', day: WED }, at(9));
    publish.mockClear();
    expect(await service.undo(U, 'lunch', WED)).toEqual({ undone: true });
    expect(model.rows).toHaveLength(0);
    expect(publish).toHaveBeenCalledWith(
      'anchor.undone',
      expect.objectContaining({ blockId: 'lunch', day: WED, kind: 'meal' }),
    );
    expect(await service.undo(U, 'lunch', WED)).toEqual({ undone: false });
    expect(publish).toHaveBeenCalledTimes(1);
    // e pode ser marcada de novo, na hora certa
    const again = await service.complete(U, { blockId: 'lunch', day: WED }, at(12, 20));
    expect(again).toMatchObject({ alreadyDone: false, completedAt: at(12, 20).toISOString() });
  });
});

describe('"Pulei" e âncora marcada tarde', () => {
  const tzOffsetMinutes = 180; // Brasília
  const local = (hours: number, minutes = 0) => at(hours + 3, minutes);

  it('pular a refeição responde a âncora, solta as tarefas e não abre o Combo', async () => {
    const { service, tasks, publish } = setup();
    const [a] = tasks.seed({ name: 'Estudar' });
    await service.attach(U, { taskId: a.id, blockId: 'lunch', day: WED });
    const answer = await service.complete(U, { blockId: 'lunch', day: WED, skipped: true }, at(13));
    expect(answer).toMatchObject({ skipped: true, alreadyDone: false });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(
      'anchor.skipped',
      expect.objectContaining({ blockId: 'lunch', day: WED, kind: 'meal' }),
    );
    expect(await service.completionAt(U, 'lunch', WED)).toBeNull();
    expect(await service.comboFrom(U, 'lunch', WED)).toBeNull();
    const [lunch] = (await service.day(U, WED, 0, at(13, 5))).anchors;
    expect(lunch).toMatchObject({ status: 'skipped', completedAt: null });
    expect(lunch.stack[0].state).toBe('anchor-missed');
    expect(lunch.substitute).toMatchObject({ blockId: 'home' });
  });

  it('só refeição se pula; a primeira resposta fica até ser desfeita', async () => {
    const { service, model } = setup();
    await expect(
      service.complete(U, { blockId: 'home', day: WED, skipped: true }, at(18)),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.complete(U, { blockId: 'lunch', day: WED, skipped: true }, at(12, 30));
    const again = await service.complete(U, { blockId: 'lunch', day: WED }, at(12, 40));
    expect(again).toMatchObject({ skipped: true, alreadyDone: true });
    await service.undo(U, 'lunch', WED);
    expect(model.rows).toHaveLength(0);
  });

  it('conta as refeições feitas e puladas do dia, e só as refeições', async () => {
    const { service } = setup();
    expect(await service.mealsOn(U, WED)).toEqual({ ate: 0, skipped: 0 });
    await service.complete(U, { blockId: 'home', day: WED }, at(18));
    await service.complete(U, { blockId: 'lunch', day: WED }, at(12, 30));
    expect(await service.mealsOn(U, WED)).toEqual({ ate: 1, skipped: 0 });
    await service.undo(U, 'lunch', WED);
    await service.complete(U, { blockId: 'lunch', day: WED, skipped: true }, at(12, 30));
    expect(await service.mealsOn(U, WED)).toEqual({ ate: 0, skipped: 1 });
  });

  it('almoço marcado às 20h vale como feito, mas não abre o Combo', async () => {
    const { service, tasks } = setup();
    const [a] = tasks.seed({ name: 'Estudar' });
    await service.attach(U, { taskId: a.id, blockId: 'lunch', day: WED });
    await service.complete(U, { blockId: 'lunch', day: WED, tzOffsetMinutes }, local(20));
    expect(await service.completionAt(U, 'lunch', WED)).toEqual(local(20));
    expect(await service.comboFrom(U, 'lunch', WED)).toBeNull();
    const [lunch] = (await service.day(U, WED, tzOffsetMinutes, local(20, 5))).anchors;
    expect(lunch).toMatchObject({ status: 'done', late: true });
    expect(lunch.stack[0].state).toBe('window-lost');
  });

  it('marcado logo depois do horário ainda abre o Combo', async () => {
    const { service } = setup();
    await service.complete(U, { blockId: 'lunch', day: WED, tzOffsetMinutes }, local(13, 25));
    expect(await service.comboFrom(U, 'lunch', WED)).toEqual(local(13, 25));
  });
});

describe('AnchorService.attach e a pilha', () => {
  it('prende até 3 tarefas e recusa a quarta', async () => {
    const { service, tasks } = setup();
    const [a, b, c, d] = tasks.seed({ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' });
    for (const t of [a, b, c]) await service.attach(U, { taskId: t.id, blockId: 'lunch', day: WED });
    await expect(service.attach(U, { taskId: d.id, blockId: 'lunch', day: WED })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    // reprender uma que já está na pilha não conta em dobro
    await expect(service.attach(U, { taskId: a.id, blockId: 'lunch', day: WED })).resolves.toBeDefined();
    expect(tasks.get(a.id)).toMatchObject({ anchorBlockId: 'lunch', anchorDay: WED });
  });

  it('só prende a bloco que é âncora; soltar devolve a tarefa comum', async () => {
    const { service, tasks } = setup();
    const [a] = tasks.seed({ name: 'A' });
    await expect(service.attach(U, { taskId: a.id, blockId: 'gym', day: WED })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await service.attach(U, { taskId: a.id, blockId: 'lunch', day: WED });
    await service.detach(a.id);
    expect(tasks.get(a.id)?.anchorBlockId).toBeUndefined();
  });
});

describe('AnchorService.day', () => {
  it('mostra a situação da pilha: espera, pronta, janela perdida e âncora sem registro', async () => {
    const { service, tasks } = setup();
    const [a] = tasks.seed({ name: 'Estudar' });
    await service.attach(U, { taskId: a.id, blockId: 'lunch', day: WED });

    const before = await service.day(U, WED, 0, at(11));
    expect(before.anchors[0].stack[0].state).toBe('waiting');

    await service.complete(U, { blockId: 'lunch', day: WED }, at(12, 20));
    expect((await service.day(U, WED, 0, at(12, 40))).anchors[0].stack[0].state).toBe('ready');
    expect((await service.day(U, WED, 0, at(13, 10))).anchors[0].stack[0].state).toBe('window-lost');
  });

  it('âncora sem toque depois do horário fica sem registro e sugere a substituta, sem mover nada', async () => {
    const { service, tasks } = setup();
    const [a] = tasks.seed({ name: 'Estudar' });
    await service.attach(U, { taskId: a.id, blockId: 'lunch', day: WED });
    const view = await service.day(U, WED, 0, at(14));
    const lunch = view.anchors.find((x) => x.blockId === 'lunch')!;
    expect(lunch.status).toBe('unregistered');
    expect(lunch.stack[0].state).toBe('anchor-missed');
    expect(lunch.substitute).toMatchObject({ blockId: 'home' });
    expect(tasks.get(a.id)?.anchorBlockId).toBe('lunch');
  });

  it('recusa dia inválido', async () => {
    await expect(setup().service.day(U, '09/12/2026')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('AnchorService.firstQuest', () => {
  it('devolve a primeira Quest aberta da pilha (maior prioridade) e o "trocar" pula para a seguinte', async () => {
    const { service, tasks } = setup();
    const [low, high, up] = tasks.seed(
      { name: 'Baixa', priority: 1 },
      { name: 'Alta', priority: 5 },
      { name: 'Arrumar', priority: 9, kind: 'upkeep', pillar: 'order' },
    );
    for (const t of [low, high, up])
      await service.attach(U, { taskId: t.id, blockId: 'lunch', day: WED });
    const first = await service.firstQuest(U, 'lunch', WED);
    expect(first).toEqual({ task: { id: high.id, name: 'Alta' }, available: 2 });
    expect((await service.firstQuest(U, 'lunch', WED, 1)).task?.name).toBe('Baixa');
    expect((await service.firstQuest(U, 'lunch', WED, 2)).task?.name).toBe('Alta');
  });

  it('sem pilha não há sugestão', async () => {
    expect(await setup().service.firstQuest(U, 'lunch', WED)).toEqual({ task: null, available: 0 });
  });
});
