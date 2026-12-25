import type { ChangeSource } from './change-feed';

/** As visões que o Frontend recarrega quando avisado. O nome vai no aviso (`view.updated`). */
export type LiveView =
  | 'tasks'
  | 'projects'
  | 'gantt'
  | 'pert'
  | 'critical-path'
  | 'waves'
  | 'character'
  | 'pomodoro'
  | 'rpg'
  | 'combat'
  | 'monitoring'
  | 'alerts'
  | 'progress'
  | 'day-layout'
  | 'commitments'
  | 'absences'
  | 'week-priorities'
  | 'life-areas'
  | 'due-items'
  | 'notes'
  | 'wellbeing';

/** Que visões cada gravação deixa velhas. Na dúvida, a visão entra: buscar de novo à toa é barato. */
export const VIEWS_BY_SOURCE: Record<ChangeSource, readonly LiveView[]> = {
  task: ['tasks', 'projects', 'gantt', 'pert', 'critical-path'],
  'task-dependency': ['gantt', 'pert', 'critical-path'],
  wave: ['waves', 'gantt', 'pert'],
  project: ['projects', 'gantt', 'pert'],
  game: ['character'],
  pomodoro: ['pomodoro'],
  rpg: ['rpg'],
  combat: ['combat', 'rpg'],
  monitoring: ['monitoring'],
  alert: ['alerts'],
  progress: ['progress'],
  'day-layout': ['day-layout'],
  commitment: ['commitments'],
  // o que conta como atrasado muda junto
  absence: ['absences', 'character'],
  'week-priorities': ['week-priorities'],
  'life-areas': ['life-areas'],
  'due-items': ['due-items'],
  notes: ['notes'],
  wellbeing: ['wellbeing'],
};

/** Etiqueta de cache de uma visão. */
export const viewTag = (view: LiveView): string => `view:${view}`;
