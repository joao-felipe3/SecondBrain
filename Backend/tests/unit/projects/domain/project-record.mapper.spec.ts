import { Types } from 'mongoose';
import {
  PROJECT_FIELDS,
  toProjectInsert,
  toProjectRecord,
  toProjectUpdate,
} from '@src/projects/domain/project-record.mapper';

const oid = () => new Types.ObjectId();

describe('mapeador de projeto (Fase 7, itens 4 e 5)', () => {
  it('documento antigo: ids em texto, padrões no que falta, sem recompensa', () => {
    const task = oid();
    const old = {
      _id: oid(),
      __v: 0,
      name: 'Chinês',
      tasks: [task],
      experience: 300,
      reward: 120,
      startDate: new Date('2025-01-01T12:00:00Z'),
      deadline: new Date('2027-01-01T12:00:00Z'),
    };

    const record = toProjectRecord(old);

    expect(record).toMatchObject({
      id: old._id.toHexString(),
      _id: old._id.toHexString(),
      name: 'Chinês',
      kind: 'goal', // projeto de antes do Cotidiano
      userId: 'default-user',
      tasks: [task.toHexString()],
      yearlyGoals: [],
      plannedHours: 0,
      totalHoursWorked: 0,
      progressPercentage: 0,
    });
    for (const key of ['experience', 'reward', '__v']) expect(record).not.toHaveProperty(key);
    expect(record).not.toHaveProperty('smartObjective');
    expect(record).not.toHaveProperty('archivedByCycle');
  });

  it('documento novo: SMART completo, metas do ano e marca do ciclo', () => {
    const record = toProjectRecord({
      _id: oid(),
      name: 'Chinês',
      kind: 'routine',
      smartObjective: { summary: 'HSK 4', weeklyHours: 5, risks: ['tempo'] },
      yearlyGoals: [{ year: 2027, goal: 'HSK 2' }],
      archivedByCycle: { cycleId: 'c1', previousStatus: 'active' },
    });

    expect(record.kind).toBe('routine');
    expect(record.smartObjective).toMatchObject({ summary: 'HSK 4', weeklyHours: 5, risks: ['tempo'] });
    expect(record.yearlyGoals).toEqual([{ year: 2027, goal: 'HSK 2' }]);
    expect(record.archivedByCycle).toEqual({ cycleId: 'c1', previousStatus: 'active' });
  });

  it('marca do ciclo vazia (null ou sem id) some', () => {
    expect(toProjectRecord({ _id: oid(), archivedByCycle: null })).not.toHaveProperty('archivedByCycle');
    expect(toProjectRecord({ _id: oid(), archivedByCycle: {} })).not.toHaveProperty('archivedByCycle');
  });

  it('gravação: só campos conhecidos; null apaga na mudança parcial', () => {
    expect(toProjectInsert({ name: 'P', reward: 3, archivedByCycle: null } as never)).toEqual({
      name: 'P',
    });
    expect(
      toProjectUpdate({ status: 'archived', archivedByCycle: null, experience: 1 } as never),
    ).toEqual({
      $set: { status: 'archived' },
      $unset: { archivedByCycle: '' },
    });
    expect(PROJECT_FIELDS).not.toContain('experience');
    expect(PROJECT_FIELDS).not.toContain('reward');
  });

  it('documento vazio é erro', () => {
    expect(() => toProjectRecord(undefined)).toThrow('documento vazio');
  });
});
