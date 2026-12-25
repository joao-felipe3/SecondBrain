// Dias que não contam (Fase 17B, itens 22 e 23). Tudo aqui são dias locais (AAAA-MM-DD); nenhum prazo gravado muda.
import { addDays, diffDays } from '../../gamification/rules/game-days.util';

/**
 * `away`: a pessoa marcou que está fora, e nada vence, cobra ou avisa. `unused`: dias em que o app nem foi aberto; só
 * deixam de tirar vida.
 */
export const ABSENCE_KINDS = ['away', 'unused'] as const;
export type AbsenceKind = (typeof ABSENCE_KINDS)[number];

/** De um dia ao outro, os dois incluídos. */
export interface DaySpan {
  from: string;
  to: string;
}

export const daysOf = ({ from, to }: DaySpan): number => diffDays(from, to) + 1;

/** Junta os períodos que se tocam ou se cruzam, em ordem. */
export function mergeSpans(spans: readonly DaySpan[]): DaySpan[] {
  const merged: DaySpan[] = [];
  for (const { from, to } of [...spans].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = merged.at(-1);
    if (last && from <= addDays(last.to, 1)) last.to = to > last.to ? to : last.to;
    else merged.push({ from, to });
  }
  return merged;
}

/** O calendário de ausência de uma pessoa, já lido. */
export class AbsentDays {
  readonly spans: readonly DaySpan[];

  constructor(spans: readonly DaySpan[] = []) {
    this.spans = mergeSpans(spans);
  }

  spanOn(day: string): DaySpan | null {
    return this.spans.find(({ from, to }) => from <= day && day <= to) ?? null;
  }

  has(day: string): boolean {
    return this.spanOn(day) !== null;
  }

  /** O dia em que um prazo vale: o que cai numa ausência passa para o primeiro dia de volta. */
  dueOn(day: string): string {
    const span = this.spanOn(day);
    return span ? addDays(span.to, 1) : day;
  }

  /** Quantos dias de ausência há entre os dois dias, incluídos. */
  count(from: string, to: string): number {
    return this.spans.reduce((sum, span) => {
      const start = span.from > from ? span.from : from;
      const end = span.to < to ? span.to : to;
      return start <= end ? sum + daysOf({ from: start, to: end }) : sum;
    }, 0);
  }

  /** Dias presentes que se passaram de `from` (fora da conta) até `to`. */
  elapsed(from: string, to: string): number {
    return diffDays(from, to) - this.count(addDays(from, 1), to);
  }

  /** Os dias de ausência entre os dois, um a um. */
  list(from: string, to: string): string[] {
    const days: string[] = [];
    for (let day = from; day <= to; day = addDays(day, 1)) if (this.has(day)) days.push(day);
    return days;
  }

  with(span: DaySpan): AbsentDays {
    return new AbsentDays([...this.spans, span]);
  }
}

export const NEVER_ABSENT = new AbsentDays();
