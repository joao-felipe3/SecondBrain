/**
 * O plano devolve a capacidade do dia, e o app a manda de volta para criar os alertas de risco.
 */
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { DayPlanQueryDto } from '@src/projects/dto/day-plan.dto';

const errorsFor = (capacityMinutes: string) =>
  validateSync(plainToInstance(DayPlanQueryDto, { date: '2026-12-27', capacityMinutes })).map(
    ({ property }) => property,
  );

describe('DayPlanQueryDto: capacidade do dia', () => {
  it('aceita o tempo livre de uma rotina folgada, até o dia inteiro', () => {
    expect(errorsFor('768')).toEqual([]);
    expect(errorsFor('1440')).toEqual([]);
  });

  it('recusa mais do que um dia', () => {
    expect(errorsFor('1441')).toEqual(['capacityMinutes']);
  });
});
