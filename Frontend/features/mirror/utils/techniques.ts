// Técnicas pessoais e retrato (Fase 15B, Fatia 5): tipos e textos, sem Vue.
import { duration } from '~/features/journal/utils/journal';
import type { SelfProfile } from '~/features/mirror/utils/selfProfile';

export interface TechniqueView {
  id: string;
  when: string;
  action: string;
  context: { type: string; value: string | null } | null;
  fromPattern: string | null;
}

/** Para começar com um toque; nada é guardado sem a pessoa escolher. */
export const STARTERS: ReadonlyArray<{ name: string; when: string; action: string }> = [
  {
    name: 'Só 5 minutos',
    when: 'eu estiver evitando começar',
    action: 'faço só 5 minutos, sem compromisso de continuar',
  },
  {
    name: 'Rascunho feio',
    when: 'eu travar tentando fazer perfeito',
    action: 'faço uma versão ruim de propósito e melhoro depois',
  },
  {
    name: 'Dividir',
    when: 'a tarefa parecer grande demais',
    action: 'divido em passos de até 25 minutos e faço só o primeiro',
  },
  {
    name: 'Respirar',
    when: 'a ansiedade apertar',
    action: 'respiro fundo por 2 minutos, soltando o ar devagar',
  },
  {
    name: 'Revisão rápida',
    when: 'eu voltar a algo parado há dias',
    action: 'releio por 2 minutos o que já fiz antes de seguir',
  },
];

export const techniqueText = ({ when, action }: Pick<TechniqueView, 'when' | 'action'>): string =>
  `Quando ${when}, ${/^(eu|me) /i.test(action) ? action : `eu ${action}`}`;

export interface PortraitView {
  windowDays: number;
  bestPeriod: { period: number; share: number } | null;
  quality: { average: number; count: number } | null;
  freeMinutesPerDay: number | null;
  morningEnergy: number | null;
  focusMinutesPerWeek: number | null;
  concluded: number;
  postponed: number;
  /** O que a pessoa contou de si. */
  said: SelfProfile | null;
}

const PERIODS = ['de madrugada', 'de manhã', 'à tarde', 'à noite'];

export interface PortraitText {
  known: string[];
  missing: string[];
}

/** O que o app já sabe e o que falta para saber o resto. */
export function portraitText(view: PortraitView): PortraitText {
  const { bestPeriod, quality, freeMinutesPerDay: free, morningEnergy, focusMinutesPerWeek } = view;
  const known: string[] = [];
  const missing: string[] = [];
  if (bestPeriod) {
    const share = Math.round(bestPeriod.share * 100);
    known.push(`Você foca mais ${PERIODS[bestPeriod.period]}: ${share}% do tempo de foco.`);
  } else {
    missing.push(
      'Em que parte do dia você mais foca: precisa de 5 horas de foco, a maior parte no mesmo período.',
    );
  }
  if (focusMinutesPerWeek !== null) {
    known.push(`Faz em média ${duration(focusMinutesPerWeek)} de foco por semana.`);
  } else missing.push('Seu tempo de foco por semana: precisa de uma semana de sessões.');
  if (free !== null) known.push(`Sua rotina deixa cerca de ${duration(free)} livres por dia.`);
  else missing.push('Quanto tempo livre você tem: cadastre a rotina no Gabinete do Dia.');
  if (morningEnergy !== null) {
    known.push(`Sua energia pela manhã fica em torno de ${morningEnergy} de 100.`);
  } else missing.push('Sua energia pela manhã: precisa de 3 check-ins.');
  if (quality) {
    known.push(`Você dá nota ${String(quality.average).replace('.', ',')} de 5 às suas sessões.`);
  } else missing.push('A qualidade das suas sessões: precisa de 5 notas.');
  if (view.concluded || view.postponed) {
    known.push(
      `Conclusões nos últimos ${view.windowDays} dias: ${view.concluded}. Adiamentos: ${view.postponed}.`,
    );
  }
  return { known, missing };
}
