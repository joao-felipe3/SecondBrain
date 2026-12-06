import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QuickAddController } from '@src/tasks/controllers/quick-add.controller';
import { QuickAddParseDto } from '@src/tasks/dto/quick-add/quick-add-parse.dto';
import { currentUserOf } from '@src/shared/user/current-user.decorator';

const errorsOf = async (plain: object) =>
  (await validate(plainToInstance(QuickAddParseDto, plain), { whitelist: true }))
    .map((e) => e.property)
    .sort();
const valid = { text: 'ligar amanhã', today: '2026-12-03', projects: [{ id: 'p1', name: 'Chinês' }] };

describe('QuickAddParseDto', () => {
  it('should accept a valid body, with or without the user id', async () => {
    expect(await errorsOf(valid)).toEqual([]);
    expect(await errorsOf({ ...valid, userId: 'ana' })).toEqual([]);
    expect(await errorsOf({ ...valid, projects: [] })).toEqual([]);
  });

  it('should reject empty or too long text', async () => {
    expect(await errorsOf({ ...valid, text: '' })).toEqual(['text']);
    expect(await errorsOf({ ...valid, text: 'x'.repeat(301) })).toEqual(['text']);
    expect(await errorsOf({ ...valid, text: 'x'.repeat(300) })).toEqual([]);
    expect(await errorsOf({ ...valid, text: 5 })).toEqual(['text']);
  });

  it('should require today as YYYY-MM-DD', async () => {
    expect(await errorsOf({ ...valid, today: '03/12/2026' })).toEqual(['today']);
    expect(await errorsOf({ ...valid, today: undefined })).toEqual(['today']);
  });

  it('should limit and validate the project list', async () => {
    expect(
      await errorsOf({ ...valid, projects: Array.from({ length: 51 }, () => ({ id: 'a', name: 'b' })) }),
    ).toEqual(['projects']);
    expect(await errorsOf({ ...valid, projects: [{ id: 5, name: 'b' }] })).toEqual(['projects']);
    expect(await errorsOf({ ...valid, projects: 'x' })).toEqual(['projects']);
  });
});

describe('QuickAddController', () => {
  const body = plainToInstance(QuickAddParseDto, valid);
  // o usuário vem do `@CurrentUser()`, que lê o `userId` do corpo como a rota fazia
  const parse = (controller: QuickAddController, dto: QuickAddParseDto) =>
    controller.parse(dto, currentUserOf({ query: {}, body: dto }));
  const make = (maxPerDay: number | null, fails = false) => {
    const ai = { parse: jest.fn().mockResolvedValue({ available: true }) };
    const settings = {
      getSettings: fails
        ? jest.fn().mockRejectedValue(new Error('db'))
        : jest.fn().mockResolvedValue(maxPerDay === null ? {} : { quickAddAiMaxPerDay: maxPerDay }),
    };
    return { ai, settings, controller: new QuickAddController(ai as any, settings as any) };
  };

  it('should pass the user limit from the settings to the service', async () => {
    const { ai, settings, controller } = make(12);
    await parse(controller, Object.assign(body, { userId: 'ana' }));
    expect(settings.getSettings).toHaveBeenCalledWith('ana');
    expect(ai.parse).toHaveBeenCalledWith(
      { text: 'ligar amanhã', today: '2026-12-03', projects: valid.projects, userId: 'ana' },
      12,
    );
  });

  it('should use the default user and a limit of 30 when there is no id or no saved value', async () => {
    const { ai, settings, controller } = make(null);
    await parse(controller, plainToInstance(QuickAddParseDto, valid));
    expect(settings.getSettings).toHaveBeenCalledWith('default-user');
    expect(ai.parse.mock.calls[0]![1]).toBe(30);
  });

  it('should keep a limit of 0 (AI off) and fall back to 30 when the settings fail', async () => {
    const off = make(0);
    await parse(off.controller, plainToInstance(QuickAddParseDto, valid));
    expect(off.ai.parse.mock.calls[0]![1]).toBe(0);

    const failing = make(null, true);
    await parse(failing.controller, plainToInstance(QuickAddParseDto, valid));
    expect(failing.ai.parse.mock.calls[0]![1]).toBe(30);
  });
});
