import type { TrainingDayView } from '~/composables/useDayPlan';
import { clock } from '~/composables/utils/dayAllocation';

/**
 * A frase do treino do dia. Sem `minute`, conta o que muda no dia inteiro; com ele, fala só quando agora cai na janela
 * em que o foco profundo deve esperar.
 */
export function trainingDayText(training?: TrainingDayView | null, minute?: number | null): string {
  if (!training) return '';
  const window = training.avoidDeepFocusWindow;
  if (typeof minute === 'number') {
    if (!window || minute < window.startMinute || minute >= window.endMinute) return '';
    return `Treino pesado há pouco: até ${clock(window.endMinute)}, prefira uma tarefa leve.`;
  }
  const parts: string[] = [];
  if (training.capacityFactor < 1) {
    parts.push(`Treino hoje: cabe ${Math.round(training.capacityFactor * 100)}%.`);
  }
  if (window) {
    parts.push(`Evite foco profundo das ${clock(window.startMinute)} às ${clock(window.endMinute)}.`);
  }
  return parts.join(' ');
}
