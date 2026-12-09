import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { MAX_ROUTINE_BLOCKS, RoutineService } from '@src/routine/routine.service';

const WED = '2026-12-09';
const h = (hours: number, minutes = 0) => hours * 60 + minutes;
let counter = 0;
const nextId = () => (++counter).toString(16).padStart(24, '0');

/** Modelo do Mongoose em memória: só o que o serviço usa. */
function fakeModel() {
  const rows: Array<Record<string, any>> = [];
  const match = (row: Record<string, any>, filter: Record<string, any>) =>
    Object.entries(filter).every(([key, value]) => String(row[key]) === String(value));
  const chain = (list: Array<Record<string, any>>) => {
    const api: any = {
      sort: (spec: Record<string, 1 | -1>) => {
        const [[key, dir]] = Object.entries(spec);
        list = [...list].sort((a, b) => (a[key] - b[key]) * dir);
        return api;
      },
      lean: () => api,
      exec: () => Promise.resolve(list.map((r) => ({ ...r }))),
    };
    return api;
  };
  const model: any = {
    rows,
    find: (filter: Record<string, any>) => chain(rows.filter((r) => match(r, filter))),
    countDocuments: (filter: Record<string, any>) =>
      Promise.resolve(rows.filter((r) => match(r, filter)).length),
    create: (doc: Record<string, any>) => {
      const row = { _id: nextId(), exceptions: [], ...doc };
      rows.push(row);
      return Promise.resolve({ toObject: () => ({ ...row }) });
    },
    insertMany: (docs: Array<Record<string, any>>) => {
      docs.forEach((doc) => rows.push({ _id: nextId(), ...doc }));
      return Promise.resolve();
    },
    findOneAndUpdate: (filter: Record<string, any>, update: Record<string, any>) => {
      const row = rows.find((r) => match(r, filter));
      if (row) {
        if (update.$addToSet) {
          for (const [k, v] of Object.entries(update.$addToSet)) if (!row[k].includes(v)) row[k].push(v);
        } else if (update.$pull) {
          for (const [k, v] of Object.entries(update.$pull))
            row[k] = row[k].filter((x: unknown) => x !== v);
        } else Object.assign(row, update);
      }
      return { lean: () => ({ exec: () => Promise.resolve(row ? { ...row } : null) }) };
    },
    deleteOne: (filter: Record<string, any>) => ({
      exec: () => {
        const i = rows.findIndex((r) => match(r, filter));
        if (i >= 0) rows.splice(i, 1);
        return Promise.resolve({ deletedCount: i >= 0 ? 1 : 0 });
      },
    }),
    deleteMany: (filter: Record<string, any>) => ({
      exec: () => {
        for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i], filter)) rows.splice(i, 1);
        return Promise.resolve();
      },
    }),
  };
  return model;
}

describe('RoutineService', () => {
  let model: ReturnType<typeof fakeModel>;
  let service: RoutineService;

  const lunch = {
    name: 'Almoço',
    kind: 'meal' as const,
    daysOfWeek: [3, 1, 3],
    startMinute: h(12),
    durationMinutes: 60,
  };

  beforeEach(() => {
    model = fakeModel();
    service = new RoutineService(model);
  });

  it('cria um bloco limpando o nome e os dias repetidos', async () => {
    const created = await service.create('u1', { ...lunch, name: '  Almoço  ', isAnchor: true });
    expect(created).toMatchObject({
      name: 'Almoço',
      daysOfWeek: [1, 3],
      isAnchor: true,
      energyCost: null,
    });
    expect(await service.list('u1')).toHaveLength(1);
  });

  it('a rotina é de cada usuário', async () => {
    await service.create('u1', lunch);
    expect(await service.list('u2')).toHaveLength(0);
  });

  it('recusa passar do limite de blocos', async () => {
    for (let i = 0; i < MAX_ROUTINE_BLOCKS; i++) await service.create('u1', lunch);
    await expect(service.create('u1', lunch)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lista em ordem de horário', async () => {
    await service.create('u1', { ...lunch, name: 'Jantar', startMinute: h(20) });
    await service.create('u1', { ...lunch, name: 'Café', startMinute: h(7) });
    expect((await service.list('u1')).map((b) => b.name)).toEqual(['Café', 'Jantar']);
  });

  it('edita só o que veio, e não edita o bloco de outro usuário', async () => {
    const { id } = await service.create('u1', lunch);
    const updated = await service.update('u1', id, { durationMinutes: 45, isAnchor: true });
    expect(updated).toMatchObject({ name: 'Almoço', durationMinutes: 45, isAnchor: true });
    await expect(service.update('u2', id, { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('id inválido é "não encontrado", não erro do banco', async () => {
    await expect(service.update('u1', 'abc', { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('u1', 'abc')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('apaga um bloco', async () => {
    const { id } = await service.create('u1', lunch);
    expect(await service.remove('u1', id)).toEqual({ deleted: true });
    expect(await service.list('u1')).toHaveLength(0);
    await expect(service.remove('u1', id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('exceção pula só aquele dia e some ao ser removida', async () => {
    const { id } = await service.create('u1', { ...lunch, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
    const withException = await service.addException('u1', id, WED);
    expect(withException.exceptions).toEqual([WED]);
    expect((await service.addException('u1', id, WED)).exceptions).toEqual([WED]); // sem duplicar
    expect((await service.budget('u1', WED)).routineMinutes).toBe(0);
    expect((await service.removeException('u1', id, WED)).exceptions).toEqual([]);
    expect((await service.budget('u1', WED)).routineMinutes).toBe(60);
    await expect(service.addException('u1', id, '09/12/2026')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  describe('modelos prontos', () => {
    it('lista os modelos', () => {
      expect(service.templates().map((t) => t.id)).toEqual(['student', 'office', 'blank']);
    });

    it('aplica um modelo com sono e âncoras', async () => {
      const blocks = await service.applyTemplate('u1', 'student');
      expect(blocks.some((b) => b.kind === 'sleep')).toBe(true);
      expect(blocks.filter((b) => b.isAnchor).map((b) => b.name)).toEqual(
        expect.arrayContaining(['Almoço', 'Chegar em casa', 'Pós-aula']),
      );
    });

    it('com rotina já cadastrada, recusa sem replace e troca com replace', async () => {
      await service.create('u1', lunch);
      await expect(service.applyTemplate('u1', 'blank')).rejects.toBeInstanceOf(ConflictException);
      const blocks = await service.applyTemplate('u1', 'blank', true);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toMatchObject({ kind: 'sleep', templateId: 'blank' });
    });

    it('modelo desconhecido não existe', async () => {
      await expect(service.applyTemplate('u1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('orçamento e capacidade', () => {
    it('sem rotina: capacidade nula (vale a das configurações) e dia padrão', async () => {
      expect(await service.capacityFor('u1', WED)).toBeNull();
      expect(await service.budget('u1', WED)).toMatchObject({
        hasRoutine: false,
        boundsFrom: 'default',
      });
    });

    it('com rotina: capacidade = livre menos a folga', async () => {
      await service.applyTemplate('u1', 'office');
      const budget = await service.budget('u1', WED);
      expect(budget.hasRoutine).toBe(true);
      expect(await service.capacityFor('u1', WED)).toBe(budget.plannableMinutes);
      expect(budget.plannableMinutes).toBeLessThan(budget.awakeMinutes);
    });

    it('com minutos planejados devolve o estado do dia', async () => {
      await service.applyTemplate('u1', 'office');
      const free = (await service.budget('u1', WED)).freeMinutes;
      expect((await service.budget('u1', WED, free + 30)).overcommit).toMatchObject({
        state: 'over',
        overflowMinutes: 30,
      });
      expect((await service.budget('u1', WED, 0)).overcommit?.state).toBe('comfortable');
      expect((await service.budget('u1', WED)).overcommit).toBeNull();
    });

    it('dia inválido é recusado', async () => {
      await expect(service.budget('u1', '2026-13-40')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('a semana soma o que cabe planejar e traz as horas', async () => {
      await service.applyTemplate('u1', 'office');
      const week = await service.weekly('u1', WED);
      expect(week.perDay).toHaveLength(7);
      expect(week.hours).toBeCloseTo(week.minutes / 60, 1);
      expect(week.hasRoutine).toBe(true);
    });
  });
});
