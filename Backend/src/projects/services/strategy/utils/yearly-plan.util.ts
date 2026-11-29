/**
 * "Metas por Ano": o desdobramento do Hoshin Kanri que serve para uma pessoa só —
 * objetivo de longo prazo → meta de cada ano → o que fazer neste ano. Substitui a X-Matrix, cuja
 * matriz de correlações (e as linhas feitas de pedaços de frases do SMART) não informava nada.
 *
 * Horas planejadas por ano vêm das fatias das ondas (uma onda que atravessa a virada do ano é
 * dividida pelos dias em cada ano); horas feitas vêm dos registros de progresso. Funções puras.
 */

export interface YearlyWaveInput {
  waveNumber: number;
  startDate: Date;
  endDate: Date;
  slices: Array<{ packageName: string; hours: number }>;
}

export interface YearlyMilestone {
  date: Date;
  label: string;
}

export interface YearPlan {
  year: number;
  state: 'past' | 'current' | 'future';
  goal: string | null;
  plannedHours: number;
  doneHours: number;
  waveNumbers: number[];
  /** pacotes trabalhados no ano, do que mais recebe horas para o que menos */
  packages: Array<{ name: string; hours: number }>;
  milestones: Array<{ date: string; label: string }>;
}

const DAY = 24 * 60 * 60 * 1000;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Fração de [start, end) que cai em cada ano */
export function splitByYear(start: Date, end: Date): Map<number, number> {
  const out = new Map<number, number>();
  const total = end.getTime() - start.getTime();
  if (total <= 0) {
    out.set(start.getUTCFullYear(), 1);
    return out;
  }
  let cursor = start.getTime();
  while (cursor < end.getTime()) {
    const year = new Date(cursor).getUTCFullYear();
    const nextYear = Date.UTC(year + 1, 0, 1);
    const stop = Math.min(nextYear, end.getTime());
    out.set(year, (out.get(year) ?? 0) + (stop - cursor) / total);
    cursor = stop;
  }
  return out;
}

export function buildYearlyPlan(input: {
  now: Date;
  waves: YearlyWaveInput[];
  progress: Array<{ date: Date; hours: number }>;
  milestones: YearlyMilestone[];
  goals: Array<{ year: number; goal: string }>;
}): YearPlan[] {
  const { now } = input;
  const thisYear = now.getUTCFullYear();
  const years = new Map<
    number,
    { planned: number; done: number; waves: Set<number>; packages: Map<string, number> }
  >();
  const ensure = (y: number) => {
    let entry = years.get(y);
    if (!entry) {
      entry = { planned: 0, done: 0, waves: new Set(), packages: new Map() };
      years.set(y, entry);
    }
    return entry;
  };

  for (const w of input.waves) {
    if (Number.isNaN(w.startDate.getTime()) || Number.isNaN(w.endDate.getTime())) continue;
    const share = splitByYear(
      w.startDate,
      new Date(Math.max(w.endDate.getTime(), w.startDate.getTime() + DAY)),
    );
    for (const [year, fraction] of share) {
      const entry = ensure(year);
      entry.waves.add(w.waveNumber);
      for (const s of w.slices) {
        const hours = (Number(s.hours) || 0) * fraction;
        entry.planned += hours;
        if (s.packageName)
          entry.packages.set(s.packageName, (entry.packages.get(s.packageName) ?? 0) + hours);
      }
    }
  }

  for (const p of input.progress) {
    if (p.hours > 0 && !Number.isNaN(p.date.getTime())) ensure(p.date.getUTCFullYear()).done += p.hours;
  }

  const goalByYear = new Map(
    input.goals.filter((g) => g.goal?.trim()).map((g) => [Number(g.year), g.goal.trim()]),
  );
  for (const m of input.milestones) if (!Number.isNaN(m.date.getTime())) ensure(m.date.getUTCFullYear());
  for (const y of goalByYear.keys()) ensure(y);

  return [...years.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, e]) => ({
      year,
      state:
        year < thisYear
          ? ('past' as const)
          : year === thisYear
            ? ('current' as const)
            : ('future' as const),
      goal: goalByYear.get(year) ?? null,
      plannedHours: round1(e.planned),
      doneHours: round1(e.done),
      waveNumbers: [...e.waves].sort((a, b) => a - b),
      packages: [...e.packages.entries()]
        .map(([name, hours]) => ({ name, hours: round1(hours) }))
        .filter((p) => p.hours > 0)
        .sort((a, b) => b.hours - a.hours),
      milestones: input.milestones
        .filter((m) => !Number.isNaN(m.date.getTime()) && m.date.getUTCFullYear() === year)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .map((m) => ({ date: m.date.toISOString(), label: m.label })),
    }));
}
