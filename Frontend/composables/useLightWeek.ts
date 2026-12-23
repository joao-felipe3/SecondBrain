// Semana leve (Fase 15B, item 22): o período aceito, dividido entre o painel de carga e o Plano do dia.
import { ref } from 'vue';

/** Os dois dias incluídos (AAAA-MM-DD); `factor` é a parte da capacidade que continua valendo. */
export interface LightWeekPeriod {
  from: string;
  to: string;
  factor: number;
}

/** A última aceita, mesmo já terminada. Só o navegador preenche, com a resposta do servidor. */
export const currentLightWeek = ref<LightWeekPeriod | null>(null);

/** O painel de carga está aberto e oferece uma semana leve. */
export const lightWeekOffered = ref(false);

/** O período, se ele cobre `date`. */
export function lightWeekOn(date: string): LightWeekPeriod | null {
  const week = currentLightWeek.value;
  return week && date >= week.from && date <= week.to ? week : null;
}

/** Igual ao servidor: Survival e semana leve não se somam (vale o menor); o Berserk aceito continua aumentando. */
export function withLightWeek(dayFactor: number, date: string): number {
  const week = lightWeekOn(date);
  if (!week) return dayFactor;
  return dayFactor > 1 ? dayFactor * week.factor : Math.min(dayFactor, week.factor);
}
