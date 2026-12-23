// Padrões do Espelho (Fase 15B, Fatia 3, itens 15 e 21). Regras puras: em que situação um gargalo ou um adiamento
// aparece mais do que nas outras. É uma contagem com comparação, não uma prova de causa.
import type { MomentFacts } from '../../journal/rules/moment-facts.util';
import type { Bottleneck } from './debrief.util';

/** Números provisórios, à espera do uso real (ver FASE-15B-PENDENCIAS.md). */
export const PATTERN_TUNING = {
  windowDays: 30,
  /** Vezes que algo precisa acontecer na mesma situação para virar padrão. */
  minCount: 4,
  /** Quantas observações de fora são precisas para haver com o que comparar. */
  minOthers: 4,
  /** Quanto mais frequente do que nas outras situações. */
  lift: 1.5,
  lowEnergy: 40,
  maxShown: 6,
} as const;

/** `postponed`: a tarefa mudou para uma data mais longe. Os demais são os gargalos da conversa. */
export type PatternTopic = Bottleneck | 'postponed';
export type PatternContextType = 'any' | 'tag' | 'period' | 'kind' | 'low-energy' | 'vague';

export interface PatternContext {
  type: PatternContextType;
  value: string | null;
}

export interface Observation {
  /** O que aconteceu; `null` numa observação que só serve de comparação. */
  topic: PatternTopic | null;
  facts: MomentFacts;
}

export interface Pattern {
  key: string;
  topic: PatternTopic;
  context: PatternContext;
  /** Quantas vezes aconteceu nesta situação, e em quantas observações dela. */
  count: number;
  total: number;
}

const keyOf = (topic: PatternTopic, { type, value }: PatternContext) =>
  value === null ? `${topic}@${type}` : `${topic}@${type}:${value}`;

function contextsOf(facts: MomentFacts): PatternContext[] {
  return [
    ...facts.tags.map((value) => ({ type: 'tag' as const, value })),
    { type: 'period', value: String(facts.period) },
    { type: 'kind', value: facts.taskKind },
    { type: 'low-energy', value: null },
    { type: 'vague', value: null },
  ];
}

/** A observação está nesta situação? `null` quando não dá para saber. */
export function matches({ type, value }: PatternContext, facts: MomentFacts): boolean | null {
  switch (type) {
    case 'tag':
      return facts.tags.includes(value!);
    case 'period':
      return String(facts.period) === value;
    case 'kind':
      return facts.taskKind === value;
    case 'low-energy':
      return facts.energy === null ? null : facts.energy < PATTERN_TUNING.lowEnergy;
    case 'vague':
      return facts.vague;
    default:
      return true;
  }
}

function measure(topic: PatternTopic, context: PatternContext, all: readonly Observation[]) {
  const t = PATTERN_TUNING;
  let [count, total, othersCount, others] = [0, 0, 0, 0];
  for (const { topic: seen, facts } of all) {
    const inside = matches(context, facts);
    if (inside === null) continue;
    const hit = seen === topic ? 1 : 0;
    if (inside) {
      total += 1;
      count += hit;
    } else {
      others += 1;
      othersCount += hit;
    }
  }
  if (count < t.minCount || others < t.minOthers) return null;
  const share = count / total;
  const othersShare = othersCount / others;
  return share >= othersShare * t.lift
    ? { count, total, strength: share / Math.max(othersShare, 0.01) }
    : null;
}

/** As situações em que um assunto aparece mais do que nas outras, da diferença maior para a menor. */
function inContext(topic: PatternTopic, all: readonly Observation[]) {
  const contexts = new Map<string, PatternContext>();
  for (const { topic: seen, facts } of all) {
    if (seen === topic)
      for (const context of contextsOf(facts)) contexts.set(keyOf(topic, context), context);
  }
  return [...contexts].flatMap(([key, context]) => {
    const found = measure(topic, context, all);
    return found ? [{ key, topic, context, ...found }] : [];
  });
}

/**
 * Compara as conversas entre si, e os adiamentos com as conclusões. Um gargalo que se repete sem depender da situação
 * aparece uma vez só, com o contexto `any`.
 */
export function findPatterns(
  conversations: ReadonlyArray<{ bottleneck: Bottleneck; facts: MomentFacts }>,
  postponed: readonly MomentFacts[],
  completed: readonly MomentFacts[],
): Pattern[] {
  const talks: Observation[] = conversations.map(({ bottleneck, facts }) => ({
    topic: bottleneck,
    facts,
  }));
  const moves: Observation[] = [
    ...postponed.map((facts) => ({ topic: 'postponed' as const, facts })),
    ...completed.map((facts) => ({ topic: null, facts })),
  ];
  const found = inContext('postponed', moves);
  for (const topic of new Set(conversations.map((talk) => talk.bottleneck))) {
    const specific = inContext(topic, talks);
    const count = talks.filter((talk) => talk.topic === topic).length;
    if (specific.length) found.push(...specific);
    else if (count >= PATTERN_TUNING.minCount) {
      const context: PatternContext = { type: 'any', value: null };
      found.push({
        key: keyOf(topic, context),
        topic,
        context,
        count,
        total: talks.length,
        strength: 1,
      });
    }
  }
  return found
    .sort((a, b) => b.strength - a.strength || b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, PATTERN_TUNING.maxShown)
    .map(({ key, topic, context, count, total }) => ({ key, topic, context, count, total }));
}
