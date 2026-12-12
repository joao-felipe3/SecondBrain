import type { CombatState } from './heroActor';

export type MonsterType = 'goblin' | 'slime' | 'golem' | 'boss';
export type MonsterAction = 'idle' | 'attack' | 'hit' | 'flee' | 'defeat';

export interface MonsterActorProfile {
  type: MonsterType;
  label: string;
  emoji: string;
  manifestUrl: string;
  /** altura do corpo parado no palco, em px; o herói tem 124 */
  stageHeight: number;
  stateActions: Record<CombatState, MonsterAction>;
}

export const MONSTER_ACTORS: Record<MonsterType, MonsterActorProfile> = {
  goblin: {
    type: 'goblin',
    label: 'Goblin da Distração',
    emoji: '👺',
    manifestUrl: '/sprites/monsters/goblin/manifest.json',
    stageHeight: 84,
    stateActions: {
      IDLE: 'idle',
      CHARGING: 'hit',
      FLOW_STATE: 'hit',
      INTERRUPTED: 'attack',
    },
  },
  slime: {
    type: 'slime',
    label: 'Slime da Procrastinação',
    emoji: '🟢',
    manifestUrl: '/sprites/monsters/slime/manifest.json',
    stageHeight: 50,
    stateActions: {
      IDLE: 'idle',
      CHARGING: 'hit',
      FLOW_STATE: 'hit',
      INTERRUPTED: 'attack',
    },
  },
  golem: {
    type: 'golem',
    label: 'Golem de Prazo',
    emoji: '🪨',
    manifestUrl: '/sprites/monsters/golem/manifest.json',
    stageHeight: 140,
    stateActions: {
      IDLE: 'idle',
      CHARGING: 'idle',
      FLOW_STATE: 'hit',
      INTERRUPTED: 'attack',
    },
  },
  boss: {
    type: 'boss',
    label: 'Chefe da Onda',
    emoji: '🐉',
    manifestUrl: '/sprites/monsters/boss/manifest.json',
    stageHeight: 164,
    stateActions: {
      IDLE: 'idle',
      CHARGING: 'attack',
      FLOW_STATE: 'hit',
      INTERRUPTED: 'attack',
    },
  },
};

export function monsterActionForCombat(type: MonsterType, state: CombatState): MonsterAction {
  const profile = MONSTER_ACTORS[type] ?? MONSTER_ACTORS.goblin;
  return profile.stateActions[state];
}
