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

function focusText(minutes: number): string {
  const hours = Math.round(minutes / 60);
  return hours >= 1 ? `${hours} h de foco` : `${plural(minutes, 'minuto', 'minutos')} de foco`;
}

export function memoryText(facts: MemoryFacts): string {
  const span = facts.previousLevel
    ? `Do nível ${facts.previousLevel} ao ${facts.level}`
    : `Do começo até o nível ${facts.level}`;
  const days = facts.days ? `, em ${plural(facts.days, 'dia', 'dias')}` : '';
  return [
    `${span}${days}: ${plural(facts.missions, 'missão concluída', 'missões concluídas')} e ${focusText(facts.focusMinutes)}.`,
    facts.projects.length
      ? `Onde mais avançou: ${facts.projects.map((p) => `${p.name} (${p.count})`).join(', ')}.`
      : '',
    facts.highlights.length ? `Entre as conquistas: ${facts.highlights.join('; ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** A mesma memória para quem desligou o jogo: só o trabalho, sem nível nem missão. */
export function workMemory(facts: MemoryFacts): { title: string; body: string } {
  const lines = [
    `${plural(facts.missions, 'tarefa concluída', 'tarefas concluídas')} e ${focusText(facts.focusMinutes)}.`,
  ];
  if (facts.projects.length) {
    lines.push(`Onde mais avançou: ${facts.projects.map((p) => `${p.name} (${p.count})`).join(', ')}.`);
  }
  return {
    title: facts.days
      ? `O que você fez em ${plural(facts.days, 'dia', 'dias')}`
      : 'O que você fez até aqui',
    body: lines.join('\n'),
  };
}
