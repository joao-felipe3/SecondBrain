import type { RoutineKind } from './routine.util';

export interface RoutineTemplateBlock {
  name: string;
  kind: RoutineKind;
  daysOfWeek: number[];
  startMinute: number;
  durationMinutes: number;
  isAnchor?: boolean;
}

export interface RoutineTemplate {
  id: string;
  name: string;
  description: string;
  blocks: RoutineTemplateBlock[];
}

const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const h = (hours: number, minutes = 0) => hours * 60 + minutes;

const SLEEP: RoutineTemplateBlock = {
  name: 'Sono',
  kind: 'sleep',
  daysOfWeek: ALL,
  startMinute: h(23),
  durationMinutes: h(8),
};

/** Modelos de partida (item 1): todos editáveis depois. Âncoras: refeições, chegar em casa e pós-aula. */
export const ROUTINE_TEMPLATES: readonly RoutineTemplate[] = [
  {
    id: 'student',
    name: 'Estudante',
    description: 'Aulas pela manhã de segunda a sexta, almoço, jantar e a volta para casa.',
    blocks: [
      SLEEP,
      {
        name: 'Café da manhã',
        kind: 'meal',
        daysOfWeek: ALL,
        startMinute: h(6, 30),
        durationMinutes: 30,
      },
      {
        name: 'Deslocamento (ida)',
        kind: 'commute',
        daysOfWeek: WEEKDAYS,
        startMinute: h(7),
        durationMinutes: 30,
      },
      {
        name: 'Aula',
        kind: 'class',
        daysOfWeek: WEEKDAYS,
        startMinute: h(7, 30),
        durationMinutes: h(4, 30),
      },
      {
        name: 'Pós-aula',
        kind: 'other',
        daysOfWeek: WEEKDAYS,
        startMinute: h(12),
        durationMinutes: 15,
        isAnchor: true,
      },
      {
        name: 'Almoço',
        kind: 'meal',
        daysOfWeek: ALL,
        startMinute: h(12, 30),
        durationMinutes: 60,
        isAnchor: true,
      },
      {
        name: 'Chegar em casa',
        kind: 'commute',
        daysOfWeek: WEEKDAYS,
        startMinute: h(18),
        durationMinutes: 15,
        isAnchor: true,
      },
      {
        name: 'Jantar',
        kind: 'meal',
        daysOfWeek: ALL,
        startMinute: h(19, 30),
        durationMinutes: 45,
        isAnchor: true,
      },
    ],
  },
  {
    id: 'office',
    name: 'Trabalho em horário comercial',
    description: 'Expediente das 9h às 18h de segunda a sexta, com almoço, deslocamento e jantar.',
    blocks: [
      SLEEP,
      { name: 'Café da manhã', kind: 'meal', daysOfWeek: ALL, startMinute: h(7), durationMinutes: 30 },
      {
        name: 'Deslocamento (ida)',
        kind: 'commute',
        daysOfWeek: WEEKDAYS,
        startMinute: h(8),
        durationMinutes: 45,
      },
      {
        name: 'Trabalho (manhã)',
        kind: 'work',
        daysOfWeek: WEEKDAYS,
        startMinute: h(9),
        durationMinutes: h(3),
      },
      {
        name: 'Almoço',
        kind: 'meal',
        daysOfWeek: ALL,
        startMinute: h(12),
        durationMinutes: 60,
        isAnchor: true,
      },
      {
        name: 'Trabalho (tarde)',
        kind: 'work',
        daysOfWeek: WEEKDAYS,
        startMinute: h(13),
        durationMinutes: h(5),
      },
      {
        name: 'Deslocamento (volta)',
        kind: 'commute',
        daysOfWeek: WEEKDAYS,
        startMinute: h(18),
        durationMinutes: 45,
      },
      {
        name: 'Chegar em casa',
        kind: 'commute',
        daysOfWeek: WEEKDAYS,
        startMinute: h(18, 45),
        durationMinutes: 15,
        isAnchor: true,
      },
      {
        name: 'Jantar',
        kind: 'meal',
        daysOfWeek: ALL,
        startMinute: h(20),
        durationMinutes: 45,
        isAnchor: true,
      },
    ],
  },
  {
    id: 'blank',
    name: 'Em branco',
    description: 'Só o sono. Você monta o resto.',
    blocks: [SLEEP],
  },
];

export const templateById = (id: string): RoutineTemplate | undefined =>
  ROUTINE_TEMPLATES.find((template) => template.id === id);
