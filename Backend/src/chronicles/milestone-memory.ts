/** A cada quantos níveis o Bardo guarda uma memória (ADR-022). */
export const MILESTONE_STEP = 5;

/** O marco mais alto cruzado ao subir de `from` para `to`, ou `null`. Vários de uma vez viram uma memória só. */
export function milestoneReached(from: number, to: number): number | null {
  const level = Math.floor(to / MILESTONE_STEP) * MILESTONE_STEP;
  return level > from && level > 0 ? level : null;
}

export interface MemoryFacts {
  level: number;
  /** nível da memória anterior; `null` na primeira, que conta desde o começo */
  previousLevel: number | null;
  days: number | null;
  missions: number;
  focusMinutes: number;
  projects: Array<{ name: string; count: number }>;
  highlights: string[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function memoryText(facts: MemoryFacts): string {
  const span = facts.previousLevel
    ? `Do nível ${facts.previousLevel} ao ${facts.level}`
    : `Do começo até o nível ${facts.level}`;
  const days = facts.days ? `, em ${plural(facts.days, 'dia', 'dias')}` : '';
  const hours = Math.round(facts.focusMinutes / 60);
  const focus =
    hours >= 1 ? `${hours} h de foco` : plural(facts.focusMinutes, 'minuto', 'minutos') + ' de foco';
  return [
    `${span}${days}: ${plural(facts.missions, 'missão concluída', 'missões concluídas')} e ${focus}.`,
    facts.projects.length
      ? `Onde mais avançou: ${facts.projects.map((p) => `${p.name} (${p.count})`).join(', ')}.`
      : '',
    facts.highlights.length ? `Entre as conquistas: ${facts.highlights.join('; ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
