// As trilhas da Academia só pelos nomes (Fase 18, item 16): para ligar uma nota, abrir a ligação e guardar cartões de
// qualquer sala, sem carregar as trilhas inteiras.
import { ref, shallowRef } from 'vue';
import { apiRequest } from '~/composables/api/http';

export interface StudyOutline {
  id: string;
  title: string;
  projectId: string | null;
  status: 'active' | 'paused' | 'completed' | 'archived';
  allowAi: boolean;
  useMyNotes: boolean;
  modules: { id: string; title: string; status: 'pending' | 'in_progress' | 'completed' }[];
}

const tracks = shallowRef<StudyOutline[]>([]);
const known = ref(false);
let asking: Promise<void> | null = null;

async function load() {
  const data = await apiRequest<unknown>('/academy/outline').catch(() => null);
  if (!Array.isArray(data)) return;
  tracks.value = data as StudyOutline[];
  known.value = true;
}

/** As trilhas mudam na sala delas, que não passa por aqui: cada tela que usa os nomes pede de novo. */
const refresh = () => (asking ??= load().finally(() => (asking = null)));

const trackOfModule = (moduleId: string) =>
  tracks.value.find(({ modules }) => modules.some(({ id }) => id === moduleId));

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetStudyOutline() {
  tracks.value = [];
  known.value = false;
}

export const useStudyOutline = () => ({ tracks, known, refresh, trackOfModule });
