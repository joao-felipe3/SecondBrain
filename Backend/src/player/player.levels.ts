/**
 * Curva de nível e regras de XP do jogador (fase 6, #9). Funções puras: o frontend tem a mesma curva em
 * `Frontend/features/hero/composables/useHeroAvatar.ts` (`xpToNextLevel`), e um teste lá confere a tabela.
 */

export const HERO_MOODS = ['produtivo', 'neutro', 'distracao'] as const;
export type HeroMood = (typeof HERO_MOODS)[number];

export const HERO_SLOTS = ['arma', 'capa', 'familiar'] as const;
export type HeroSlot = (typeof HERO_SLOTS)[number];

export type XpSource = 'task' | 'pomodoro';

/** Quanto cada coisa vale. Num lugar só para ajustar o ritmo da evolução. */
export const XP_RULES = {
  /** tarefa concluída: o `experience` dela (prioridade·2 + dificuldade·5), com este mínimo */
  taskMin: 10,
  /** pomodoro de foco concluído */
  focus: 10,
  /** sprint concluído (bloco curto) */
  sprint: 5,
} as const;

/** XP para passar do nível `level` ao seguinte. */
export function xpToNextLevel(level: number): number {
  return Math.round(100 * Math.pow(Math.max(1, level), 1.35));
}

/** Nível a partir do XP total: `xp` é o que sobra dentro do nível atual. */
export function levelFromTotal(totalXp: number): { level: number; xp: number; xpForNext: number } {
  let level = 1;
  let rest = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  while (rest >= xpToNextLevel(level)) {
    rest -= xpToNextLevel(level);
    level += 1;
  }
  return { level, xp: rest, xpForNext: xpToNextLevel(level) };
}

/** XP de uma tarefa concluída. */
export function taskXp(experience: unknown): number {
  const n = typeof experience === 'number' && Number.isFinite(experience) ? Math.round(experience) : 0;
  return Math.max(XP_RULES.taskMin, n);
}

/** XP de uma sessão de pomodoro (só foco e sprint concluídos valem). */
export function sessionXp(kind: string, completed: boolean): number {
  if (!completed) return 0;
  if (kind === 'focus') return XP_RULES.focus;
  if (kind === 'sprint') return XP_RULES.sprint;
  return 0;
}
