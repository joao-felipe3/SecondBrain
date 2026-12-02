// "Registrar sessão" (dados de /projects/:id/sessions; ver study-session.service.ts no Backend) e a
// versão dos dados do projeto, para as páginas do livro recarregarem depois de um registro.
import { readonly, ref } from 'vue';

export interface StudySession {
  id: string;
  date: string;
  hours: number;
  packageId: string | null;
  packageName: string | null;
  note: string | null;
}

export interface StudySessionOverview {
  sessions: StudySession[];
  packages: Array<{ id: string; name: string }>;
}

export const QUICK_MINUTES = [15, 30, 60, 90];
const MIN_MINUTES = 15;
const MAX_MINUTES = 16 * 60;

/** "15 min", "1 h", "1 h 30 min" */
export function durationText(hours: number): string {
  const total = Math.round((Number(hours) || 0) * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const minutesToHours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

export function durationError(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < MIN_MINUTES) {
    return `Informe pelo menos ${MIN_MINUTES} minutos.`;
  }
  return minutes > MAX_MINUTES ? 'Uma sessão vai até 16 horas.' : '';
}

/** Data de hoje no fuso do navegador, no formato do campo de data */
export function todayInput(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const version = ref(0);
/** Muda quando algo registrado altera o ritmo/progresso: as páginas que o mostram recarregam */
export const projectDataVersion = readonly(version);
export const touchProjectData = () => {
  version.value++;
};
