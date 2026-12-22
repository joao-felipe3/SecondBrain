// O ator do herói: estados e reações, separados do desenho. O resto do app diz O QUE aconteceu (tarefa concluída,
// foco em andamento, nível novo); aqui se decide o que o herói faz (parâmetros do corpo e gesto). O desenho
// (`HeroAvatar` + o boneco do `GuildPuppetCanvas`) só executa. A Fase 10 liga o servidor (FSM de combate) à
// `COMBAT_STATE_MAP` sem mexer no desenho (ver Project/adr/015-hero-actor-and-stage.md).
import type { HeroWound } from '~/composables/utils/character';
import type { HeroBodyParams } from '~/features/hero/composables/useWellbeing';

/** Estados que duram: o que o herói está "fazendo" enquanto nada de especial acontece. */
export type ActorState = 'idle' | 'focus' | 'tired' | 'energized';

/** Reações de uma vez só, disparadas por eventos do app. */
export type ReactionKind = 'task-done' | 'focus-done' | 'level-up' | 'cheer';

export interface Reaction {
  /** gesto do boneco (`animado`, `bocejo`); `null` = só efeito de tela, sem gesto */
  gesture: string | null;
}

export const REACTIONS: Record<ReactionKind, Reaction> = {
  'task-done': { gesture: 'animado' },
  'focus-done': { gesture: 'animado' },
  'level-up': { gesture: 'animado' },
  cheer: { gesture: 'animado' },
};

/** Parâmetros contínuos do boneco: os do corpo (`massa`, `cansaco`, `animo`) mais o `foco`. Tudo 0..1. */
export type ActorParams = HeroBodyParams & { foco: number };

/** Limiares para dar nome ao estado; abaixo deles, o herói está só `idle`. */
const STATE_THRESHOLD = 0.5;

export function deriveActorParams(body: HeroBodyParams, focusing: boolean): ActorParams {
  return { ...body, foco: focusing ? 1 : 0 };
}

/** Ferido ou cansado: postura caída, respiração lenta e olhos cansados, sem o gesto animado. Machucado não muda o corpo. */
export function woundedParams<T extends Record<string, number>>(
  params: T,
  wound: HeroWound,
  tired = false,
): T {
  if (wound !== 'wounded' && !tired) return params;
  const least = wound === 'wounded' ? 0.85 : 0.6;
  return { ...params, cansaco: Math.max(params.cansaco ?? 0, least), animo: 0 };
}

/** O estado que dura mais marcante: foco primeiro (é uma escolha do jogador), depois cansaço e ânimo. */
export function actorStateOf(params: Pick<ActorParams, 'cansaco' | 'animo' | 'foco'>): ActorState {
  if (params.foco >= STATE_THRESHOLD) return 'focus';
  if (params.cansaco >= STATE_THRESHOLD) return 'tired';
  if (params.animo >= STATE_THRESHOLD) return 'energized';
  return 'idle';
}

/** De que tipo de reação é um ganho do razão (`source`), ou `null` se o ganho não merece gesto. */
export function reactionForGain(source: string): ReactionKind | null {
  if (source === 'task-completed' || source === 'task') return 'task-done';
  if (source === 'focus-session' || source === 'pomodoro') return 'focus-done';
  if (source === 'mission' || source === 'achievement' || source === 'bonus') return 'cheer';
  return null;
}

// ===== Fase 10: o combate =====

/** Os estados da FSM de combate do servidor (Fase 10, requisito 8). */
export type CombatState = 'IDLE' | 'CHARGING' | 'FLOW_STATE' | 'INTERRUPTED';

/** Todas as 9 ações do player 2D de combate (Fase 10, item 49). */
export const HERO_ACTIONS = [
  'idle',
  'run',
  'attack',
  'defend',
  'hit',
  'victory',
  'gather',
  'flee',
  'hide',
] as const;
export type HeroAction = (typeof HERO_ACTIONS)[number];

export interface CombatPose {
  actor: ActorState;
  action: HeroAction;
  /** gesto a tocar na entrada do estado; `null` = nenhum ainda */
  gesture: string | null;
  /** a arte do gesto ainda não existe (a Fase 10 entrega o rig de combate); hoje cai no `actor` */
  pendingArt: boolean;
}

/**
 * Como o herói traduz cada estado de combate. As linhas que dizem `pendingArt` só ganham gesto quando houver rig de
 * combate (dano, ataque, vitória): a Fase 10 acrescenta o rig e troca `gesture`, sem mexer em quem chama.
 */
export const COMBAT_STATE_MAP: Record<CombatState, CombatPose> = {
  IDLE: { actor: 'idle', action: 'idle', gesture: null, pendingArt: false },
  CHARGING: { actor: 'focus', action: 'gather', gesture: null, pendingArt: false },
  FLOW_STATE: { actor: 'energized', action: 'attack', gesture: 'animado', pendingArt: false },
  INTERRUPTED: { actor: 'tired', action: 'defend', gesture: null, pendingArt: false },
};

export const actorForCombat = (state: CombatState): CombatPose => COMBAT_STATE_MAP[state];

export function reactionToHeroAction(reaction: ReactionKind | null): HeroAction {
  if (!reaction) return 'idle';
  return 'victory';
}
