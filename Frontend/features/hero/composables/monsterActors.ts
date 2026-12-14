import type { CombatState } from './heroActor';

export type MonsterType = 'goblin' | 'slime' | 'golem' | 'boss' | 'chief';
export type MonsterAction = 'idle' | 'attack' | 'hit' | 'flee' | 'defeat';

export interface MonsterActorProfile {
  type: MonsterType;
  label: string;
  emoji: string;
  manifestUrl: string;
  /** altura onde o golpe acerta, em px de arte acima dos pés */
  chest: number;
  /** altura do número de dano, em px de arte acima dos pés */
  head: number;
  /** distância a que os dois ficam na hora do golpe, em px de arte */
  reach: number;
  /** a folha olha para a direita e precisa ser espelhada para encarar o herói (as do 3D já saem viradas) */
  flip?: boolean;
  stateActions: Record<CombatState, MonsterAction>;
}

export const MONSTER_ACTORS: Record<MonsterType, MonsterActorProfile> = {
  goblin: {
    type: 'goblin',
    label: 'Goblin da Distração',
    emoji: '👺',
    manifestUrl: '/sprites/monsters/goblin-px/manifest.json',
    chest: 36,
    head: 100,
    reach: 44,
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
    manifestUrl: '/sprites/monsters/slime-px/manifest.json',
    chest: 20,
    head: 56,
    reach: 40,
    flip: true,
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
    manifestUrl: '/sprites/monsters/golem-px/manifest.json',
    chest: 52,
    head: 122,
    reach: 62,
    stateActions: {
      IDLE: 'idle',
      CHARGING: 'idle',
      FLOW_STATE: 'hit',
      INTERRUPTED: 'attack',
    },
  },
  chief: {
    type: 'chief',
    label: 'Grolm, o chefe goblin',
    emoji: '👑',
    manifestUrl: '/sprites/monsters/chief-px/manifest.json',
    chest: 44,
    head: 124,
    reach: 52,
    stateActions: {
      IDLE: 'idle',
      CHARGING: 'hit',
      FLOW_STATE: 'hit',
      INTERRUPTED: 'attack',
    },
  },
  boss: {
    type: 'boss',
    label: 'Chefe da Onda',
    emoji: '🛡️',
    manifestUrl: '/sprites/monsters/knight-px/manifest.json',
    chest: 76,
    head: 150,
    reach: 74,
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
