// Carga de trabalho (Fase 15B, Fatia 4): tipos e textos, sem Vue.
import type { LightWeekPeriod } from '~/composables/useLightWeek';
import type { WorkType } from '~/composables/utils/workType';

export type LoadZone = 'light' | 'steady' | 'high' | 'excess';
export interface LightWeekView {
  active: LightWeekPeriod | null;
  offer: { reason: 'excess' | 'streak'; days: number; factor: number } | null;
}
export type LoadView = {
  byType: Array<{ type: WorkType | null; minutes: number }>;
  lightWeek: LightWeekView;
} & (
  | { status: 'learning'; days: number; worked: number; needDays: number; needWorked: number }
  | {
      status: 'ready';
      chronic: number;
      acute: number;
      balance: number;
      zone: LoadZone;
      weeks: Array<{ from: string; to: string; load: number; minutes: number }>;
      rated: number;
    }
);

export const ZONE_TEXT: Record<LoadZone, { title: string; advice: string }> = {
  light: {
    title: 'Abaixo do costume',
    advice: 'Você fez bem menos do que costuma. Se foi descanso, ótimo.',
  },
  steady: { title: 'No seu ritmo', advice: 'A semana está parecida com o que você costuma fazer.' },
  high: {
    title: 'Acima do costume',
    advice: 'A semana está mais pesada que o normal. Vale garantir pausas e sono.',
  },
  excess: {
    title: 'Bem acima do costume',
    advice:
      'Considere uns dias mais leves: menos blocos longos, tarefas simples e uma pausa de recuperação.',
  },
};

/** O que falta para o app saber, ou `null` quando não falta nada. */
export function missingText(view: Extract<LoadView, { status: 'learning' }>): string {
  const days = Math.max(0, view.needDays - view.days);
  const worked = Math.max(0, view.needWorked - view.worked);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    days ? `${count(days, 'dia', 'dias')} de histórico` : '',
    worked ? `${count(worked, 'dia', 'dias')} com trabalho registrado` : '',
  ]
    .filter(Boolean)
    .join(' e ');
}

/** "30/03" */
export const dayLabel = (day: string): string => day.slice(5).split('-').reverse().join('/');

/** "24/03 a 30/03" */
export const weekLabel = ({ from, to }: { from: string; to: string }): string =>
  [from, to].map(dayLabel).join(' a ');
