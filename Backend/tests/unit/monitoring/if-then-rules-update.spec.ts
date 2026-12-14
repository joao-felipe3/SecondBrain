import { IfThenRulesService } from '../../../src/monitoring/services/if-then-rules.service';

describe('IfThenRulesService.update', () => {
  const rule = {
    set: jest.fn(),
    save: jest.fn().mockResolvedValue(undefined),
    toObject: jest.fn().mockReturnValue({ name: 'Nova' }),
  };
  const exec = jest.fn();
  const model = { findOne: jest.fn().mockReturnValue({ exec }) };
  const service = new IfThenRulesService(model as never, {} as never);

  beforeEach(() => jest.clearAllMocks());

  it('consulta só com texto e aplica apenas os campos enviados', async () => {
    exec.mockResolvedValue(rule);

    await expect(service.update('u1', 'r1', { name: 'Nova', enabled: undefined })).resolves.toEqual({
      name: 'Nova',
    });

    expect(model.findOne).toHaveBeenCalledWith({ _id: 'r1', userId: 'u1' });
    expect(rule.set).toHaveBeenCalledWith({ name: 'Nova' });
    expect(rule.save).toHaveBeenCalled();
  });

  it('devolve null quando a regra não é do usuário', async () => {
    exec.mockResolvedValue(null);

    await expect(service.update('u2', 'r1', { name: 'X' })).resolves.toBeNull();
    expect(rule.save).not.toHaveBeenCalled();
  });
});
