// Dias de ausência (Fase 17B, item 22): neles nada vence, cobra ou avisa. O prazo gravado não muda; o que cai numa
// ausência passa a valer no primeiro dia de volta. Quem busca e grava os períodos é o `useAbsence`.
import { shallowRef } from 'vue';
import { addDays, type DayKey } from '~/composables/utils/dayKeys';

/** De um dia ao outro, os dois incluídos. */
export interface DaySpan {
  from: DayKey;
  to: DayKey;
}
export interface AbsencePeriod extends DaySpan {
  id: string;
}

/** Os períodos marcados, do mais novo para o mais antigo. Eles nunca se encostam: o servidor junta. */
export const absences = shallowRef<AbsencePeriod[]>([]);

export const absenceOn = (day: DayKey): AbsencePeriod | null =>
  absences.value.find(({ from, to }) => from <= day && day <= to) ?? null;

/** O dia em que um prazo vale de fato. */
export function dueAfterAbsence(day: DayKey): DayKey {
  const period = absenceOn(day);
  return period ? addDays(period.to, 1) : day;
}
