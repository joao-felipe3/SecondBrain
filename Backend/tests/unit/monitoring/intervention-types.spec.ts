import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { IfThenTriggerDto } from '@src/monitoring/dto/monitoring.dto';
import { blockingTriggers, byPriority } from '@src/monitoring/rules/intervention-types';
import { InterventionEngineService } from '@src/monitoring/services/intervention-engine.service';

const chain = (value: unknown) => {
  const query: Record<string, jest.Mock> = {};
  for (const name of ['sort', 'limit', 'lean']) query[name] = jest.fn(() => query);
  query.exec = jest.fn().mockResolvedValue(value);
  return query;
};

function engine(open: unknown[] = [], recentSame: unknown = null) {
  const logs = {
    find: jest.fn(() => chain(open)),
    findOne: jest.fn().mockImplementation(() => chain(recentSame)),
    create: jest.fn(async (doc: object) => ({ toObject: () => doc })),
    updateMany: jest.fn(() => chain({ modifiedCount: 0 })),
  };
  const service = new InterventionEngineService(
    logs as never,
    {} as never,
    { find: () => chain([]) } as never,
    { find: async () => [] } as never,
  );
  return { logs, service };
}

describe('Tipos e prioridade das intervenções (ADR-023)', () => {
  it('bem-estar vem antes do Guardião, e os avisos de antes mantêm a ordem de chegada', () => {
    const order = byPriority([
      { triggerType: 'low-checkin' as const },
      { triggerType: 'dopamine-quota' as const },
      { triggerType: 'task-postponed' as const },
      { triggerType: 'vital-critical' as const },
      { triggerType: 'dopamine-source' as const },
      { triggerType: 'ultradian-break' as const },
    ]).map((i) => i.triggerType);
    expect(order).toEqual([
      'vital-critical',
      'ultradian-break',
      'dopamine-source',
      'dopamine-quota',
      'low-checkin',
      'task-postponed',
    ]);
  });

  it('a lista de pendentes sai por prioridade, com no máximo 10', async () => {
    const old = Array.from({ length: 12 }, () => ({ triggerType: 'time-of-day' }));
    const { service } = engine([...old, { triggerType: 'ultradian-break' }]);
    const pending = await service.listPending('ana');
    expect(pending).toHaveLength(10);
    expect(pending[0].triggerType).toBe('ultradian-break');
  });

  it('com a fonte de dopamina aberta, não cria também o aviso de distrações seguidas', async () => {
    expect(blockingTriggers('distraction-streak')).toEqual(['distraction-streak', 'dopamine-source']);
    const existing = { triggerType: 'dopamine-source' };
    const { service, logs } = engine([], existing);
    const result = await service.createIntervention({
      userId: 'ana',
      triggerType: 'distraction-streak',
      actionType: 'gentle-nudge',
      title: 't',
      message: 'm',
    });
    expect(result).toBe(existing);
    expect(logs.findOne.mock.calls[0][0]).toMatchObject({
      triggerType: { $in: ['distraction-streak', 'dopamine-source'] },
    });
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('a origem padrão é o app e pode vir do Guardião', async () => {
    const { service, logs } = engine();
    const base = { userId: 'ana', title: 't', message: 'm' };
    await service.createIntervention({
      ...base,
      triggerType: 'low-checkin',
      actionType: 'gentle-nudge',
    });
    await service.createIntervention({
      ...base,
      origin: 'os-guardian',
      triggerType: 'dopamine-source',
      actionType: 'show-intention',
    });
    expect(logs.create.mock.calls.map(([doc]) => (doc as { origin: string }).origin)).toEqual([
      'app',
      'os-guardian',
    ]);
  });

  it('os gatilhos do Guardião entram numa regra; os dos vitais, ainda não', async () => {
    const errors = (type: string) => validate(plainToInstance(IfThenTriggerDto, { type }));
    expect(await errors('low-checkin')).toHaveLength(0);
    expect(await errors('dopamine-source')).toHaveLength(0);
    expect(await errors('vital-critical')).toHaveLength(1);
  });
});
