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

export const CHAPTERS_KEY = 'secondbrain:tour:chapters';

export interface ChaptersState {
  /** O capítulo aberto e a fala em que está. */
  active?: string;
  index: number;
  /** Os já vistos ou dispensados, que não se oferecem de novo. */
  seen: string[];
}

const chapters = ref<ChaptersState>({ index: 0, seen: [] });

function setChapters(state: ChaptersState) {
  chapters.value = state;
  try {
    localStorage.setItem(CHAPTERS_KEY, JSON.stringify(state));
  } catch {
    // sem armazenamento vale só até recarregar
  }
}

function loadChapters() {
  try {
    const saved = JSON.parse(localStorage.getItem(CHAPTERS_KEY) ?? 'null') as ChaptersState | null;
    chapters.value = Array.isArray(saved?.seen) ? saved : { index: 0, seen: [] };
  } catch {
    chapters.value = { index: 0, seen: [] };
  }
}

export const openChapter = (id: string) => setChapters({ ...chapters.value, active: id, index: 0 });

export const goToStep = (index: number) => setChapters({ ...chapters.value, index });

/** Terminado, deixado ou recusado: não se oferece de novo. */
export const closeChapter = (id: string) =>
  setChapters({ index: 0, seen: [...new Set([...chapters.value.seen, id])] });

/** Para "Recomeçar do zero": o Foguinho volta como da primeira vez. */
export function forgetTour() {
  localStorage.removeItem(TOUR_KEY);
  localStorage.removeItem(CHAPTERS_KEY);
}

export function loadTour() {
  loadChapters();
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

export const useTour = () => ({ tour, chapters });
