import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  TemplatesService,
  sanitizeTemplateFields,
  sanitizeTemplateName,
} from '@src/templates/templates.service';
import { TemplatesController } from '@src/templates/templates.controller';
import { CreateTemplateDto, RenameTemplateDto } from '@src/templates/dto/template.dto';

const goodFields = {
  name: 'Aula de chinês',
  priority: 3,
  difficulty: 2,
  pomodorosPlanned: 2,
  projectId: 'p1',
  checklist: ['Revisar tons', 'Fazer exercícios'],
};

describe('sanitizeTemplateName', () => {
  it('should trim and accept 1 to 60 characters', () => {
    expect(sanitizeTemplateName('  Aula  ')).toBe('Aula');
    expect(sanitizeTemplateName('x'.repeat(60))).toHaveLength(60);
    expect(sanitizeTemplateName('x'.repeat(61))).toBeNull();
    expect(sanitizeTemplateName('   ')).toBeNull();
    expect(sanitizeTemplateName(5)).toBeNull();
    expect(sanitizeTemplateName(undefined)).toBeNull();
  });
});

describe('sanitizeTemplateFields', () => {
  it('should keep well formed fields as they are', () => {
    expect(sanitizeTemplateFields(goodFields)).toEqual(goodFields);
  });

  it('should reject anything that is not an object with a task name', () => {
    for (const bad of [null, undefined, 'x', 5, [], {}, { name: '  ' }, { name: 3 }]) {
      expect(sanitizeTemplateFields(bad)).toBeNull();
    }
  });

  it('should keep numbers only when they are integers in range', () => {
    const f = (over: Record<string, unknown>) => sanitizeTemplateFields({ ...goodFields, ...over })!;
    expect([f({ priority: 1 }).priority, f({ priority: 4 }).priority]).toEqual([1, 4]);
    expect([
      f({ priority: 0 }).priority,
      f({ priority: 5 }).priority,
      f({ priority: 2.5 }).priority,
    ]).toEqual([null, null, null]);
    expect([f({ difficulty: 0 }).difficulty, f({ difficulty: 5 }).difficulty]).toEqual([null, null]);
    expect([
      f({ pomodorosPlanned: 12 }).pomodorosPlanned,
      f({ pomodorosPlanned: 13 }).pomodorosPlanned,
    ]).toEqual([12, null]);
    expect(f({ priority: '3' }).priority).toBe(3);
    expect(f({ priority: 'alta' }).priority).toBeNull();
  });

  it('should trim and cap the task name, the project id and the checklist', () => {
    const out = sanitizeTemplateFields({
      ...goodFields,
      name: `  ${'x'.repeat(200)}  `,
      projectId: `  ${'p'.repeat(80)}  `,
      checklist: [' a ', '', 5, null, 'b'.repeat(100), ...Array.from({ length: 12 }, (_, i) => `i${i}`)],
    })!;
    expect(out.name).toHaveLength(120);
    expect(out.projectId).toHaveLength(64);
    expect(out.checklist).toHaveLength(10);
    expect(out.checklist.slice(0, 2)).toEqual(['a', 'b'.repeat(80)]);
  });

  it('should turn a blank or missing project into null and drop unknown fields', () => {
    expect(sanitizeTemplateFields({ ...goodFields, projectId: '  ' })!.projectId).toBeNull();
    expect(sanitizeTemplateFields({ ...goodFields, projectId: 7 })!.projectId).toBeNull();
    const out = sanitizeTemplateFields({
      ...goodFields,
      deadline: '2026-12-03',
      _id: 'x',
      admin: true,
    })!;
    expect(Object.keys(out).sort()).toEqual(
      ['checklist', 'difficulty', 'name', 'pomodorosPlanned', 'priority', 'projectId'].sort(),
    );
  });
});

describe('sanitizeTemplateFields: modelos de hábito', () => {
  const habit = {
    ...goodFields,
    description: '  Alongar ao acordar  ',
    recurringRule: { frequency: 'weekdays', interval: 2 },
    target: 5,
    category: 'health',
  };

  it('mantém a regra, a meta, a categoria e a descrição quando vêm válidas', () => {
    expect(sanitizeTemplateFields(habit)).toEqual({
      ...goodFields,
      description: 'Alongar ao acordar',
      recurringRule: { frequency: 'weekdays', interval: 2 },
      target: 5,
      category: 'health',
    });
  });

  it('descarta frequência e categoria desconhecidas, meta e intervalo fora da faixa', () => {
    const out = sanitizeTemplateFields({
      ...goodFields,
      recurringRule: { frequency: 'hourly', interval: 2 },
      target: 9,
      category: 'magia',
    })!;
    expect(out).not.toHaveProperty('recurringRule');
    expect(out).not.toHaveProperty('target');
    expect(out).not.toHaveProperty('category');

    const bad = sanitizeTemplateFields({
      ...goodFields,
      recurringRule: { frequency: 'daily', interval: 99 },
    })!;
    expect(bad.recurringRule).toEqual({ frequency: 'daily', interval: 1 });
  });

  it('um modelo de tarefa comum continua com o mesmo formato (sem campos de hábito)', () => {
    expect(Object.keys(sanitizeTemplateFields(goodFields)!).sort()).toEqual(
      ['checklist', 'difficulty', 'name', 'pomodorosPlanned', 'priority', 'projectId'].sort(),
    );
  });

  it('dias da semana da regra: inteiros de 0 a 6, sem repetir e em ordem; o resto é descartado', () => {
    const out = sanitizeTemplateFields({
      ...goodFields,
      recurringRule: { frequency: 'weekly', interval: 1, daysOfWeek: [5, 1, 1, 9, -1, 'x', 2.5, 3] },
    })!;
    expect(out.recurringRule).toEqual({ frequency: 'weekly', interval: 1, daysOfWeek: [1, 3, 5] });
    const none = sanitizeTemplateFields({
      ...goodFields,
      recurringRule: { frequency: 'daily', daysOfWeek: [] },
    })!;
    expect(none.recurringRule).toEqual({ frequency: 'daily', interval: 1 });
  });

  it('descrição maior que 300 é cortada', () => {
    const out = sanitizeTemplateFields({ ...goodFields, description: 'x'.repeat(400) })!;
    expect(out.description).toHaveLength(300);
  });
});

describe('TemplatesService', () => {
  let model: {
    find: jest.Mock;
    create: jest.Mock;
    countDocuments: jest.Mock;
    exists: jest.Mock;
    findOneAndUpdate: jest.Mock;
    findOneAndDelete: jest.Mock;
  };
  let service: TemplatesService;
  const sort = jest.fn();

  beforeEach(() => {
    sort.mockReset().mockResolvedValue([]);
    model = {
      find: jest.fn().mockReturnValue({ sort }),
      create: jest.fn().mockImplementation(async (doc) => doc),
      countDocuments: jest.fn().mockResolvedValue(0),
      exists: jest.fn().mockResolvedValue(null),
      findOneAndUpdate: jest.fn(),
      findOneAndDelete: jest.fn(),
    };
    service = new TemplatesService(model as any);
  });

  it('um modelo de hábito sem regra de repetição repete todo dia', async () => {
    await service.create('ana', { name: 'Alongar', kind: 'habit', fields: goodFields });
    expect(model.create.mock.calls[0]![0]).toMatchObject({
      kind: 'habit',
      fields: { recurringRule: { frequency: 'daily', interval: 1 } },
    });
  });

  it('um modelo de hábito com regra mantém a regra dele', async () => {
    await service.create('ana', {
      name: 'Correr',
      kind: 'habit',
      fields: { ...goodFields, recurringRule: { frequency: 'weekly', interval: 1 }, target: 3 },
    });
    expect(model.create.mock.calls[0]![0].fields).toMatchObject({
      recurringRule: { frequency: 'weekly', interval: 1 },
      target: 3,
    });
  });

  it('should list only the user templates, oldest first', async () => {
    await service.list('ana');
    expect(model.find).toHaveBeenCalledWith({ userId: 'ana' });
    expect(sort).toHaveBeenCalledWith({ createdAt: 1 });
  });

  it('should create a template with sanitized name and fields, defaulting the kind to task', async () => {
    const out = await service.create('ana', { name: '  Aula  ', fields: { ...goodFields, extra: 1 } });
    expect(model.create).toHaveBeenCalledWith({
      userId: 'ana',
      name: 'Aula',
      kind: 'task',
      fields: goodFields,
    });
    expect(out).toMatchObject({ name: 'Aula', kind: 'task' });
    await service.create('ana', { name: 'Hábito', kind: 'habit', fields: goodFields });
    expect(model.create.mock.calls.at(-1)![0].kind).toBe('habit');
    await service.create('ana', { name: 'Outro', kind: 'qualquer', fields: goodFields });
    expect(model.create.mock.calls.at(-1)![0].kind).toBe('task');
  });

  it('should refuse a bad name, bad fields, a repeated name (any case) and the 51st template', async () => {
    await expect(service.create('ana', { name: '', fields: goodFields })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.create('ana', { name: 'A', fields: { name: '' } })).rejects.toThrow(
      BadRequestException,
    );

    model.exists.mockResolvedValue({ _id: 'x' });
    await expect(service.create('ana', { name: 'aula', fields: goodFields })).rejects.toThrow(
      'Já existe um modelo',
    );
    expect((model.exists.mock.calls[0]![0].name as RegExp).test('AULA')).toBe(true);
    expect((model.exists.mock.calls[0]![0].name as RegExp).test('aula 2')).toBe(false);

    model.exists.mockResolvedValue(null);
    model.countDocuments.mockResolvedValue(50);
    await expect(service.create('ana', { name: 'B', fields: goodFields })).rejects.toThrow('50 modelos');
    expect(model.create).not.toHaveBeenCalled();
  });

  it('should escape regular expression characters in the name when checking for repeats', async () => {
    await service.create('ana', { name: 'Aula (1+1)', fields: goodFields });
    const regex = model.exists.mock.calls[0]![0].name as RegExp;
    expect(regex.test('aula (1+1)')).toBe(true);
    expect(regex.test('aula 11')).toBe(false);
  });

  it('should rename within the user, refusing blank and repeated names, and say when not found', async () => {
    model.findOneAndUpdate.mockResolvedValue({ name: 'Novo' });
    expect(await service.rename('ana', 'id1', ' Novo ')).toEqual({ name: 'Novo' });
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'id1', userId: 'ana' },
      { $set: { name: 'Novo' } },
      { returnDocument: 'after' },
    );
    expect(model.exists.mock.calls[0]![0]._id).toEqual({ $ne: 'id1' });

    await expect(service.rename('ana', 'id1', '')).rejects.toThrow(BadRequestException);
    model.exists.mockResolvedValue({ _id: 'x' });
    await expect(service.rename('ana', 'id1', 'Igual')).rejects.toThrow('Já existe um modelo');
    model.exists.mockResolvedValue(null);
    model.findOneAndUpdate.mockResolvedValue(null);
    await expect(service.rename('ana', 'id1', 'Novo')).rejects.toThrow(NotFoundException);
  });

  it('should delete only the user template and say when it is not found', async () => {
    model.findOneAndDelete.mockResolvedValue({ _id: 'id1' });
    expect(await service.remove('ana', 'id1')).toEqual({ deleted: true });
    expect(model.findOneAndDelete).toHaveBeenCalledWith({ _id: 'id1', userId: 'ana' });
    model.findOneAndDelete.mockResolvedValue(null);
    await expect(service.remove('ana', 'id1')).rejects.toThrow(NotFoundException);
  });
});

describe('template DTOs and controller', () => {
  const errorsOf = async (cls: any, plain: object) =>
    (await validate(plainToInstance(cls, plain))).map((e) => e.property).sort();

  it('should validate the create body', async () => {
    expect(await errorsOf(CreateTemplateDto, { name: 'A', fields: {} })).toEqual([]);
    expect(await errorsOf(CreateTemplateDto, { name: 'A', kind: 'habit', fields: {} })).toEqual([]);
    expect(await errorsOf(CreateTemplateDto, { name: '', fields: {} })).toEqual(['name']);
    expect(await errorsOf(CreateTemplateDto, { name: 'x'.repeat(61), fields: {} })).toEqual(['name']);
    expect(await errorsOf(CreateTemplateDto, { name: 'A', kind: 'outro', fields: {} })).toEqual([
      'kind',
    ]);
    expect(await errorsOf(CreateTemplateDto, { name: 'A' })).toEqual(['fields']);
    expect(await errorsOf(CreateTemplateDto, { name: 'A', fields: 'x' })).toEqual(['fields']);
  });

  it('should validate the rename body', async () => {
    expect(await errorsOf(RenameTemplateDto, { name: 'Novo' })).toEqual([]);
    expect(await errorsOf(RenameTemplateDto, { name: '' })).toEqual(['name']);
  });

  it('should pass the user id and the body to the service', async () => {
    const svc = {
      list: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({}),
      rename: jest.fn().mockResolvedValue({}),
      remove: jest.fn().mockResolvedValue({}),
    };
    const controller = new TemplatesController(svc as any);
    await controller.list('ana');
    await controller.create('ana', { name: 'A', fields: {} });
    await controller.rename('ana', 'id1', { name: 'B' });
    await controller.remove('ana', 'id1');
    expect(svc.list).toHaveBeenCalledWith('ana');
    expect(svc.create).toHaveBeenCalledWith('ana', { name: 'A', fields: {} });
    expect(svc.rename).toHaveBeenCalledWith('ana', 'id1', 'B');
    expect(svc.remove).toHaveBeenCalledWith('ana', 'id1');
  });
});
