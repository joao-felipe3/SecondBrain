// O passeio guiado do Foguinho: em que passo está. Fica no aparelho, para sobreviver a uma recarga no meio do caminho.
import { ref } from 'vue';

export const TOUR_KEY = 'secondbrain:tour';
export const TOUR_STEPS = ['welcome', 'create', 'focus', 'running', 'conclude', 'finale'] as const;

export type TourStep = (typeof TOUR_STEPS)[number];

export interface TourState {
  /** `done`: já terminou ou foi dispensado, e não se oferece de novo. */
  step: TourStep | 'done';
  /** As missões que já existiam quando o passo de criar começou. */
  known?: string[];
  /** A missão criada no passeio. */
  taskId?: string;
}

/** Nulo: este aparelho nunca viu o passeio. */
const tour = ref<TourState | null>(null);

export function loadTour() {
  try {
    const saved = JSON.parse(localStorage.getItem(TOUR_KEY) ?? 'null') as TourState | null;
    tour.value = saved && (saved.step === 'done' || TOUR_STEPS.includes(saved.step)) ? saved : null;
  } catch {
    tour.value = null;
  }
}

export function setTour(state: TourState) {
  tour.value = state;
  try {
    localStorage.setItem(TOUR_KEY, JSON.stringify(state));
  } catch {
    // sem armazenamento o passeio vale só até recarregar
  }
}

export const startTour = () => setTour({ step: 'welcome' });
export const endTour = () => setTour({ step: 'done' });

export const useTour = () => ({ tour });
