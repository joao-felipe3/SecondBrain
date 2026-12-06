/**
 * Normalization utilities for task properties and text
 */

import { MICRO_TASK_PREFERRED_MINUTES } from '../constants/wbs.constants';

// os de texto puro foram para `shared/text` (Fase 7, B-03); quem importa daqui continua igual
export {
  extractVerb,
  normalizeTitle,
  taskTitleKey,
  templateTitle,
} from '../../../../shared/text/title-keys';
export {
  normalizeMicroTaskType,
  normalizeWorkflowTypes,
} from '../../../../shared/text/micro-task-types';

/**
 * Normalize preferred pomodoros value (1-3 range)
 */
export function normalizePreferredPomodoros(value?: number): number {
  const v = Number(value);
  if (!Number.isFinite(v)) return Math.ceil(MICRO_TASK_PREFERRED_MINUTES / 25);
  return Math.max(1, Math.min(3, Math.round(v)));
}

/**
 * Normalize cognitive mode to valid enum value (low/medium/high)
 */
export function normalizeCognitiveMode(value?: string): string {
  const v = String(value || '')
    .toLowerCase()
    .trim();
  if (['low', 'medium', 'high'].includes(v)) return v;
  return 'medium';
}

/**
 * Map cognitive type to micro-task type
 */
export function mapCognitiveTypeToMicroTaskType(type?: string): string {
  switch (type) {
    case 'capture':
      return 'prepare';
    case 'review':
      return 'review';
    case 'test':
      return 'test';
    case 'deep':
      return 'produce';
    default:
      return 'practice';
  }
}

/**
 * Map micro-task type to cognitive mode
 */
export function mapMicroTaskTypeToCognitiveMode(type?: string): string {
  switch (String(type || '').toLowerCase()) {
    case 'prepare':
      return 'low';
    case 'review':
      return 'low';
    case 'practice':
      return 'medium';
    case 'produce':
      return 'high';
    case 'test':
      return 'high';
    case 'consolidate':
      return 'medium';
    default:
      return 'medium';
  }
}

/**
 * Map cognitive mode to GTD context tag
 */
export function mapCognitiveModeToContextTag(mode?: string): string {
  switch (String(mode || '').toLowerCase()) {
    case 'low':
      return '@celular/offline';
    case 'high':
      return '@mesa/foco';
    default:
      return '@computador';
  }
}
