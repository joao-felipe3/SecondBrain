/**
 * Vocabulário do herói (fase 6) e a ponte com a gamificação. A curva de nível é UMA só, a da gamificação
 * (`gamification/rules/reward-rules.util.ts`, 100·nível^1,35); o frontend tem a mesma tabela em
 * `Frontend/features/hero/composables/useHeroAvatar.ts` (`xpToNextLevel`), e um teste lá confere.
 */
import { levelProgress, xpToNextLevel as curveXpToNext } from '../gamification/rules/reward-rules.util';
import type { Mood } from '../gamification/rules/check-in.util';

export const HERO_MOODS = ['produtivo', 'neutro', 'distracao'] as const;
export type HeroMood = (typeof HERO_MOODS)[number];

export const HERO_SLOTS = ['arma', 'capa', 'familiar'] as const;
export type HeroSlot = (typeof HERO_SLOTS)[number];

/** O humor do herói (português, como na arte) e o do check-in da gamificação. */
export const MOOD_TO_CHARACTER: Record<HeroMood, Mood> = {
  produtivo: 'productive',
  neutro: 'neutral',
  distracao: 'distracted',
};
export const MOOD_FROM_CHARACTER: Record<Mood, HeroMood> = {
  productive: 'produtivo',
  neutral: 'neutro',
  distracted: 'distracao',
};

/** XP para passar do nível `level` ao seguinte. */
export const xpToNextLevel = (level: number): number => curveXpToNext(level);

/** Nível a partir do XP total: `xp` é o que sobra dentro do nível atual. */
export function levelFromTotal(totalXp: number): { level: number; xp: number; xpForNext: number } {
  const total = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  const progress = levelProgress(total);
  return { level: progress.level, xp: progress.xpIntoLevel, xpForNext: progress.xpForNextLevel };
}
