// O painel "Meus hábitos" da Evolução: a grade das quatro semanas e quem vem primeiro.
import { describe, expect, it } from 'vitest';
import { habitRows, type HabitOverview } from '~/features/evolution/utils/habits';

const habit = (name: string, extra: Partial<HabitOverview> = {}): HabitOverview => ({
  id: name,
  taskId: `t-${name}`,
  name,
  state: 'active',
  currentStreak: 0,
  aderencePercent: 0,
  completedCount: 0,
  missedCount: 0,
  days: [],
  ...extra,
});
const TODAY = '2027-01-28';

describe('habitRows', () => {
  it('monta 28 dias até hoje e conta o que foi cumprido, sem os pulados', () => {
    const [row] = habitRows(
      [
        habit('Ler', {
          currentStreak: 1,
          days: [
            { day: '2027-01-01', status: 'missed' },
            { day: '2027-01-27', status: 'skipped' },
            { day: '2027-01-28', status: 'done' },
          ],
        }),
      ],
      TODAY,
    );
    expect(row!.cells).toHaveLength(28);
    expect(row!.cells[0]).toEqual({ day: '2027-01-01', status: 'missed' });
    expect(row!.cells[27]).toEqual({ day: TODAY, status: 'done' });
    expect(row!.cells[1]!.status).toBe('none');
    expect(row!.summary).toBe('1 de 2 nas últimas 4 semanas');
    expect(row!.streak).toBe('1 seguida');
  });

  it('a meta semanal conta a semana, e não os dias', () => {
    const [row] = habitRows(
      [
        habit('Correr', {
          week: { done: 1, goal: 3 },
          currentStreak: 2,
          completedCount: 5,
          aderencePercent: 50,
        }),
      ],
      TODAY,
    );
    expect(row).toMatchObject({
      summary: '1 de 3 nesta semana',
      streak: '2 semanas seguidas',
      rate: 0.5,
    });
  });

  it('o que cumpre menos vem primeiro, o sem registro por último, e o pausado fica de fora', () => {
    const day = (status: 'done' | 'missed') => ({ days: [{ day: TODAY, status }] });
    const rows = habitRows(
      [
        habit('Novo'),
        habit('Em dia', day('done')),
        habit('Caindo', day('missed')),
        habit('Parado', { state: 'paused' }),
      ],
      TODAY,
    );
    expect(rows.map(({ name }) => name)).toEqual(['Caindo', 'Em dia', 'Novo']);
  });
});
