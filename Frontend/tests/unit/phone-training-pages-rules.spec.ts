import { describe, expect, it } from 'vitest';
import { shiftDateKey } from '~/features/home/kitchen.types';
import type { TrainingDayImpact } from '~/features/home/health-review.types';
import {
  blockLine,
  chartScale,
  cycleProgress,
  energyLine,
  findExercises,
  gearOf,
  liftedText,
  listText,
  nextBlockText,
  onDay,
  recordOf,
  recordView,
  restAdvice,
  shortGoal,
  trailPath,
  trailPoint,
  weekDays,
  weekLabel,
  weekRange,
} from '~/features/training/phoneTrainingPages';
import type { MicrocycleSession } from '~/features/training/training.types';
import { block, CATALOG, cycle, item, record, session, week } from './training-fixtures';

// a semana de 28/12/2026 (segunda) a 03/01/2027
const MON = '2026-12-28';
const on = (day: number) => shiftDateKey(MON, day);

describe('regras das páginas do treino no celular', () => {
  it('a semana guarda também os treinos pulados, na ordem do relógio', () => {
    const days = weekDays(
      week([
        session({ id: 'late', date: on(1), plannedMinute: 1200 }),
        session({ id: 'early', date: on(1), plannedMinute: 480, status: 'skipped' }),
      ]),
      MON,
      on(2),
    );
    expect(days.map((d) => d.number)).toEqual([28, 29, 30, 31, 1, 2, 3]);
    expect(days[1]!.sessions.map((s) => s.id)).toEqual(['early', 'late']);
    expect(days.map((d) => d.past)).toEqual([true, true, false, false, false, false, false]);
    expect(days[2]!.today).toBe(true);
  });

  it('diz a semana, o bloco e o dia em palavras', () => {
    expect(weekRange(MON)).toBe('28/12 a 03/01');
    expect(weekLabel(null, MON, MON)).toBe('Esta semana');
    expect(weekLabel(null, '2027-01-04', MON)).toBe('Semana que vem');
    expect(weekLabel(null, '2026-12-07', MON)).toBe('Fora do ciclo');
    const inBlock = week([]);
    inBlock.cycleContext = {
      macrocycleId: 'c',
      macrocycleTitle: '',
      mesocycleId: 'b1',
      mesocycleTitle: 'Base',
      focus: 'strength',
      week: block().weeks[2]!,
    };
    expect(weekLabel(inBlock, MON, MON)).toBe('Semana pesada do bloco Base');
    expect([onDay(on(1)), onDay('2027-01-02'), onDay('2027-01-03')]).toEqual([
      'na terça',
      'no sábado',
      'no domingo',
    ]);
    expect(listText(['costas', 'bíceps', 'core'])).toBe('costas, bíceps e core');
    expect(shortGoal('8-12')).toBe('8 a 12');
  });

  it('conta a Energia e as tarefas leves só quando há treino', () => {
    const impact = {
      hasTraining: true,
      energyCost: 20,
      workCapacityFactor: 0.8,
      avoidDeepFocusWindow: { startMinute: 1110, endMinute: 1260 },
    } as TrainingDayImpact;
    expect(energyLine(impact)).toBe('Gasta 20 de Energia. Até as 21h, tarefas leves.');
    expect(energyLine({ ...impact, avoidDeepFocusWindow: null })).toContain('Hoje cabem 80%');
    expect(energyLine({ ...impact, hasTraining: false })).toBe('');
  });

  describe('o descanso de 48 horas', () => {
    const legs = (over: Partial<MicrocycleSession>) =>
      session({ intensity: 'medium', muscleGroups: ['quads', 'core'], ...over });
    const advise = (moving: MicrocycleSession, others: MicrocycleSession[]) =>
      restAdvice(moving, [moving, ...others], weekDays(week([]), MON, on(0)));

    it('avisa do músculo que se repete e propõe um dia livre de hoje em diante', () => {
      const advice = advise(legs({ date: on(1) }), [legs({ id: 's2', date: on(2) })]);
      expect(advice?.text).toBe('Na quarta também tem quadríceps: menos de 48 h de descanso.');
      expect(advice?.better).toBe(on(0));
    });
    it('não conta o treino pulado, o core nem a mobilidade', () => {
      expect(
        advise(legs({ date: on(1) }), [legs({ id: 's2', date: on(2), status: 'skipped' })])?.ok,
      ).toBe(true);
      const core = legs({ date: on(1), muscleGroups: ['core'] });
      expect(advise(core, [legs({ id: 's2', date: on(2) })])).toBeNull();
      expect(advise(legs({ kind: 'mobility' }), [])).toBeNull();
    });
    it('dois treinos pesados no mesmo dia também são demais', () => {
      const heavy = legs({ date: on(5), intensity: 'heavy', muscleGroups: ['chest'] });
      expect(advise(heavy, [legs({ id: 's2', date: on(5), intensity: 'heavy' })])?.text).toBe(
        'No sábado já tem outro treino pesado.',
      );
    });
  });

  it('mostra o recorde em quilos ou, sem carga, em segundos e repetições', () => {
    const squat = record();
    expect(recordView(squat)).toMatchObject({ weighted: true, best: '82,5 kg' });
    expect(recordView(squat).points.at(-1)).toEqual({ date: '2027-01-01', value: 82.5 });
    const plank = record({ exerciseName: 'Prancha abdominal', maxWeightKg: 0, bestReps: 40 });
    expect(recordView(plank).best).toBe('40 s');
    expect(recordView({ ...plank, exerciseName: 'Flexão' }).best).toBe('40 repetições');
    expect(liftedText(850)).toEqual({ value: '850 kg', unit: 'levantados' });
    expect(liftedText(5640).value).toBe('5,6 t');
  });

  it('o gráfico cabe inteiro na escala, mesmo com um ponto só', () => {
    for (const values of [[70, 72.5, 82.5], [60], [40, 45, 40], [1]]) {
      const { low, high, lines } = chartScale(values);
      expect(low).toBeLessThan(Math.min(...values));
      expect(high).toBeGreaterThan(Math.max(...values));
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.length).toBeLessThan(6);
    }
  });

  it('situa hoje no ciclo e desenha a trilha até ali', () => {
    expect(cycleProgress(cycle(), '2026-12-30')).toMatchObject({ week: 3, total: 12, over: false });
    expect(cycleProgress(cycle(), '2026-12-01')).toMatchObject({ week: null, ratio: null, over: false });
    expect(cycleProgress(cycle(), '2027-04-01')).toMatchObject({ week: null, over: true });
    const { x, y } = trailPoint(0.25);
    expect(trailPath(0.25).endsWith(`L${x.toFixed(1)} ${y.toFixed(1)}`)).toBe(true);
  });

  it('o próximo bloco começa onde o último acaba', () => {
    expect(blockLine(block())).toBe('Força · 4 semanas, de 14/12 a 10/01');
    expect(nextBlockText(cycle(), 4)).toBe('De 11/01 a 07/02. Depois dele sobram 4 semanas.');
    expect(nextBlockText(cycle(), 8)).toBe('De 11/01 a 07/03. Fecha o ciclo.');
    expect(nextBlockText(cycle(), 9)).toBe('De 11/01 a 14/03. Passa 6 dias da data final do ciclo.');
    expect(nextBlockText(cycle({ mesocycles: [] }), 1)).toContain('De 14/12 a 20/12');
  });

  it('acha exercícios sem ligar para acento, pelo aparelho, pelo substituto e pelo músculo', () => {
    const find = (text: string, filter = 'all') => findExercises(CATALOG, text, filter).map((e) => e.id);
    expect(find('LEG PRESS')).toEqual(['e1']);
    expect(find('reto')).toEqual(['e3']);
    expect(find('', 'legs')).toEqual(['e1', 'e2']);
    expect(find('reto', 'legs')).toEqual([]);
    expect(findExercises([item('x', 'Flexão')], 'flexao', 'all')).toHaveLength(1);
  });

  it('escolhe o desenho pelo primeiro aparelho, e acha o recorde pelo id ou pelo nome', () => {
    const gear = (name: string, ...equipment: string[]) => gearOf(item('x', name, { equipment }));
    expect(gear('Agachamento', 'barra', 'rack')).toBe('barbell');
    expect(gear('Remada', 'halteres', 'banco')).toBe('dumbbell');
    expect(gear('Puxada', 'polia')).toBe('pulley');
    expect(gear('Barra fixa')).toBe('body');
    expect(gearOf(item('x', 'Corrida', { muscleGroup: 'cardio' }))).toBe('heart');
    const records = [
      record({ exerciseKey: 'id:e1' }),
      record({ exerciseKey: 'name:y', exerciseName: 'SUPINO reto' }),
    ];
    expect(recordOf(records, CATALOG[0]!)).toBe(records[0]);
    expect(recordOf(records, CATALOG[2]!)).toBe(records[1]);
    expect(recordOf(records, CATALOG[1]!)).toBeUndefined();
  });
});
