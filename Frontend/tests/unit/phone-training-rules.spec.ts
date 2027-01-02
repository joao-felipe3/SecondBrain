import { describe, expect, it } from 'vitest';
import { shiftDateKey } from '~/features/home/kitchen.types';
import {
  clockText,
  cycleStatus,
  durationText,
  goalText,
  hourText,
  impactLine,
  lastMarkText,
  leftText,
  loadHint,
  painStatus,
  rackDays,
  repUnit,
  setText,
  stepWeight,
  swapOptions,
} from '~/features/training/phoneTraining';
import type { WorkoutExerciseLog } from '~/features/training/training.types';
import { CATALOG, cycle, MONDAY, TODAY, session, suggestion, week } from './training-fixtures';

describe('regras do treino no celular', () => {
  it('pendura um escudo por dia, e treino pulado vira descanso', () => {
    const days = rackDays(
      week([
        session({ id: 'a', date: MONDAY, status: 'done' }),
        session({ id: 'b', date: shiftDateKey(MONDAY, 1), status: 'skipped' }),
        session({ id: 'c', date: shiftDateKey(MONDAY, 2), kind: 'cardio' }),
        session({ id: 'd', date: shiftDateKey(MONDAY, 3), status: 'done' }),
        session({ id: 'e', date: shiftDateKey(MONDAY, 3), plannedMinute: 420 }),
      ]),
      MONDAY,
      shiftDateKey(MONDAY, 2),
    );
    expect(days.map((day) => day.mark).join(' ')).toBe('done rest planned planned rest rest rest');
    expect(days[2]).toMatchObject({ today: true, cardio: true, name: 'Quarta' });
    expect(days[3]!.sessions.map((s) => s.id)).toEqual(['e', 'd']);
  });

  it('anda com a carga como as anilhas', () => {
    expect([0, 19, 20, 60, 61].map((kg) => stepWeight(kg, 1))).toEqual([1, 20, 22.5, 62.5, 62.5]);
    expect([0, 1, 20, 22.5, 61].map((kg) => stepWeight(kg, -1))).toEqual([0, 0, 19, 20, 60]);
    expect(stepWeight(1500, 1)).toBe(1500);
  });

  it('escreve horas, tempos e metas', () => {
    expect([hourText(1110), hourText(1260)]).toEqual(['18h30', '21h']);
    expect([clockText(65), clockText(3750), clockText(-3)]).toEqual(['1:05', '1:02:30', '0:00']);
    expect([durationText(45), durationText(60), durationText(90)]).toEqual(['45 s', '1 min', '1min30']);
    expect([repUnit('8-12'), repUnit('40 s'), repUnit('20 min')]).toEqual([
      'repetições',
      'segundos',
      'minutos',
    ]);
    expect([goalText('8-12'), goalText('40 s'), goalText('20 min')]).toEqual([
      '8 a 12 repetições',
      '40 s',
      '20 min',
    ]);
    expect([null, 0, 1, 4].map(leftText)).toEqual([
      'feita',
      'até o limite',
      'sobrou 1',
      'sobraram 4 ou mais',
    ]);
    const log = { muscleGroup: 'quads', targetReps: '8' } as WorkoutExerciseLog;
    expect(setText(log, { weightKg: 62.5, reps: 8 })).toBe('62,5 kg × 8');
    expect(setText(log, { weightKg: 0, reps: 8 })).toBe('8 repetições');
  });

  it('resume a sugestão, a última marca, o ciclo e a dor', () => {
    expect(loadHint(suggestion())).toMatchObject({ title: 'Dá para subir a carga', use: '62,5 kg' });
    expect(loadHint(suggestion({ action: 'increase_reps', suggestedReps: '9' }))?.use).toBe('9 rep.');
    expect(loadHint(suggestion({ action: 'deload', suggestedWeightKg: null }))?.use).toBe('');
    expect(loadHint(suggestion({ action: 'hold_or_reduce' }))?.title).toBe('Vá com cuidado');
    expect(loadHint(suggestion({ action: 'hold' }))).toBeNull();
    expect(lastMarkText(suggestion())).toBe('da última vez, 60 kg × 8');
    expect(lastMarkText(suggestion({ lastMark: null }))).toContain('primeira vez');
    expect(lastMarkText()).toBe('');
    expect(cycleStatus(null, [])).toBe('Nenhum ainda');
    expect(cycleStatus(null, [cycle()])).toBe('Sem bloco hoje');
    expect(
      painStatus(
        [{ date: TODAY }, { date: shiftDateKey(TODAY, -40) }] as unknown as Parameters<
          typeof painStatus
        >[0],
        TODAY,
      ),
    ).toBe('1 registro');
    expect(impactLine(null)).toBe('');
  });

  it('para trocar, mostra antes os substitutos cadastrados', () => {
    const names = swapOptions(CATALOG, {
      exerciseId: 'e1',
      name: 'Agachamento livre',
      muscleGroup: 'quads',
    } as WorkoutExerciseLog).map((option) => option.name);
    expect(names).toEqual(['Leg press', 'Cadeira extensora']);
  });
});
