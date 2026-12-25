import { describe, it, expect } from 'vitest';
import {
  addDays,
  agendaDays,
  buildMonthGrid,
  buildWeek,
  dayKey,
  dayToDate,
  dayToDeadline,
  deadlineDay,
  groupByDay,
  longDayLabel,
  monthTitle,
  projectDeadlineItems,
  shiftMonth,
  taskItems,
  visibleRange,
  waveItems,
  weekTitle,
  type CalendarWave,
} from '~/features/calendar/composables/calendarDays';
import { todayKey } from '~/composables/utils/dayKeys';

describe('dias do calendário', () => {
  it('conta dias e meses sem depender do fuso', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(shiftMonth('2026-12-16', 1)).toBe('2027-01-01');
    expect(shiftMonth('2026-01-31', -2)).toBe('2025-11-01');
    expect(dayKey(dayToDate('2026-12-16'))).toBe('2026-12-16');
  });

  it('escreve os títulos em português', () => {
    expect(monthTitle('2026-12-16')).toBe('Dezembro 2026');
    expect(longDayLabel('2026-12-16')).toMatch(/^Quarta-feira, 16 de dezembro$/);
  });
});

describe('deadlineDay: o dia de calendário de um prazo', () => {
  it('prazo à meia-noite UTC vale o dia UTC (não cai um dia antes no Brasil)', () => {
    expect(deadlineDay('2027-01-10T00:00:00.000Z')).toBe('2027-01-10');
    expect(deadlineDay('2027-01-10')).toBe('2027-01-10');
    expect(deadlineDay(new Date('2027-03-01T00:00:00Z'))).toBe('2027-03-01');
  });

  it('prazo com hora vale o dia local', () => {
    expect(deadlineDay(new Date(2027, 0, 10, 15, 30))).toBe('2027-01-10');
    expect(deadlineDay(new Date(2027, 0, 10, 23, 59))).toBe('2027-01-10');
  });

  it('ignora o que não é data', () => {
    expect(deadlineDay(null)).toBeNull();
    expect(deadlineDay(undefined)).toBeNull();
    expect(deadlineDay('')).toBeNull();
    expect(deadlineDay('amanhã')).toBeNull();
  });

  it('o prazo gravado ao escolher um dia volta ao mesmo dia', () => {
    for (const key of ['2026-12-31', '2027-01-01', '2027-02-28', '2028-02-29']) {
      expect(deadlineDay(dayToDeadline(key))).toBe(key);
    }
  });
});

describe('grade do mês', () => {
  const grid = buildMonthGrid('2026-12-16', '2026-12-16');

  it('tem sempre 42 dias, de domingo a sábado', () => {
    expect(grid).toHaveLength(42);
    expect(grid[0]!.weekday).toBe(0);
    expect(grid[0]!.key).toBe('2026-11-29');
    expect(grid[41]!.key).toBe('2027-01-09');
    expect(buildMonthGrid('2026-02-10', '2026-02-10')).toHaveLength(42);
  });

  it('marca os dias do mês, os vizinhos e o dia de hoje', () => {
    expect(grid.filter((c) => c.inMonth)).toHaveLength(31);
    expect(grid[0]!.inMonth).toBe(false);
    expect(grid.filter((c) => c.isToday).map((c) => c.key)).toEqual(['2026-12-16']);
    expect(grid.find((c) => c.key === '2026-12-01')!.dayNumber).toBe(1);
  });

  it('começa na própria segunda semana quando o mês começa no domingo', () => {
    // 1º de fevereiro de 2026 é domingo
    expect(buildMonthGrid('2026-02-14', '2026-02-14')[0]!.key).toBe('2026-02-01');
  });
});

describe('semana', () => {
  it('vai de domingo a sábado em volta do dia', () => {
    const week = buildWeek('2026-12-16', '2026-12-16');
    expect(week.map((c) => c.key)).toEqual([
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
    ]);
    expect(weekTitle(week)).toBe('13 a 19 de dezembro 2026');
  });

  it('na virada de mês e de ano mostra os dois meses', () => {
    const week = buildWeek('2026-12-30', '2026-12-30');
    expect(week[0]!.key).toBe('2026-12-27');
    expect(week[6]!.key).toBe('2027-01-02');
    expect(weekTitle(week)).toBe('27 dez a 2 jan 2027');
  });

  it('o período visível acompanha a visão', () => {
    expect(visibleRange('2026-12-16', 'month', '2026-12-16')).toEqual({
      from: '2026-11-29',
      to: '2027-01-09',
    });
    expect(visibleRange('2026-12-16', 'week', '2026-12-16')).toEqual({
      from: '2026-12-13',
      to: '2026-12-19',
    });
  });

  it('a agenda conta hoje e os sete dias seguintes', () => {
    const days = agendaDays('2026-12-28');
    expect(days).toHaveLength(8);
    expect(days[0]).toBe('2026-12-28');
    expect(days[7]).toBe('2027-01-04');
  });
});

describe('marcas dos dias', () => {
  const projects = [
    {
      _id: 'p1',
      name: 'Chinês',
      color: '#c62828',
      deadline: '2027-06-30T00:00:00.000Z',
      status: 'in-progress',
    },
    {
      _id: 'p2',
      name: 'Horta',
      color: '#22c55e',
      deadline: '2027-01-15T00:00:00.000Z',
      status: 'completed',
    },
    { _id: 'p3', name: 'Sem prazo', color: '#000' },
  ];
  const tasks = [
    {
      _id: 't1',
      name: 'Revisar cartões',
      deadline: '2027-01-10T00:00:00.000Z',
      priority: 1,
      project: 'p1',
    },
    {
      _id: 't2',
      name: 'Ditado de tons',
      deadline: '2027-01-10T00:00:00.000Z',
      priority: 4,
      project: 'p1',
    },
    {
      _id: 't3',
      name: 'Instalar o Anki',
      deadline: '2027-01-10T00:00:00.000Z',
      priority: 3,
      isConcluded: true,
    },
    { _id: 't4', name: 'Beber água', deadline: '2027-01-10T00:00:00.000Z', microTaskType: 'habit' },
    { _id: 't5', name: 'Sem prazo' },
  ];

  it('transforma tarefas em marcas, com o tipo, a prioridade e a cor do projeto', () => {
    const items = taskItems(tasks, projects);
    expect(items.map((i) => i.id)).toEqual(['t1', 't2', 't3', 't4']);
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    expect(byId.t1).toMatchObject({
      kind: 'task',
      priority: 'low',
      color: '#c62828',
      projectName: 'Chinês',
    });
    expect(byId.t2).toMatchObject({ priority: 'high', done: false });
    expect(byId.t3).toMatchObject({ done: true });
    expect(byId.t4).toMatchObject({ kind: 'habit' });
  });

  it('mostra o prazo dos projetos em andamento e esconde os encerrados', () => {
    const items = projectDeadlineItems(projects);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'deadline:p1',
      kind: 'deadline',
      day: '2027-06-30',
      color: '#c62828',
    });
  });

  it('cada onda vira duas marcas: começo e fim', () => {
    const waves: CalendarWave[] = [
      {
        projectId: 'p1',
        projectName: 'Chinês',
        color: '#c62828',
        waveNumber: 3,
        startDate: '2027-01-05T00:00:00.000Z',
        endDate: '2027-02-08T00:00:00.000Z',
        status: 'planned',
      },
    ];
    const items = waveItems(waves);
    expect(items.map((i) => [i.kind, i.day])).toEqual([
      ['wave-start', '2027-01-05'],
      ['wave-end', '2027-02-08'],
    ]);
    expect(items[0]!.title).toContain('onda 3');
  });

  it('ordena o dia: prazos e ondas, tarefas abertas por prioridade, hábitos e, por fim, as feitas', () => {
    const items = [
      ...taskItems(tasks, projects),
      ...waveItems([
        {
          projectId: 'p1',
          projectName: 'Chinês',
          color: '#c62828',
          waveNumber: 1,
          startDate: '2027-01-10T00:00:00.000Z',
          endDate: '2027-03-01T00:00:00.000Z',
          status: 'planned',
        },
      ]),
    ];
    const day = groupByDay(items).get('2027-01-10')!;
    expect(day.map((i) => i.id)).toEqual([
      'wave:p1:1:start',
      't2', // alta
      't1', // baixa
      't4', // hábito
      't3', // concluída
    ]);
  });
});

describe('taskItems', () => {
  it('mostra as vezes do hábito, não o modelo da série', () => {
    const rule = { microTaskType: 'habit', recurringRule: { frequency: 'weekly-goal', interval: 1 } };
    const items = taskItems(
      [
        { _id: 'modelo', deadline: '2026-12-25', isRecurringInstance: false, ...rule },
        { _id: 'vez', deadline: '2026-12-27', parentRecurringId: 'modelo', ...rule },
      ],
      [],
    );
    expect(items.map((i) => i.id)).toEqual(['vez']);
  });

  it('deixa de fora a tarefa guardada ou arquivada', () => {
    const deadline = '2026-12-10T12:00:00.000Z';
    const items = taskItems(
      [
        { _id: 'a', deadline },
        { _id: 'b', deadline, shelf: 'parked' },
        { _id: 'c', deadline, shelf: 'archived' },
      ],
      [],
    );
    expect(items.map((i) => i.id)).toEqual(['a']);
  });
});

describe('todayKey', () => {
  it('é o dia local', () => {
    expect(todayKey(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03');
  });
});
