// Os monstros desenhados no PixelLab (`Project/FASE-10-PIXELLAB-PLANO.md`), usados na tela de foco e na prova.
import type { MonsterType } from './monsterActors';
import { SCRIPTS } from './useCombatChoreography';

type Side = 'hero' | 'enemy';

/** medidas em px de arte, como em `monsterActors.ts` */
export interface Foe {
  manifestUrl: string;
  emoji: string;
  size: 'small' | 'large';
  chest: number;
  head: number;
  /** a distância entre os dois quando um avança: a espada alcança de mais longe, sem pisar na arma do outro */
  reach: Record<Side, number>;
  /** a travessia, em ciclos inteiros da corrida, para os pés não deslizarem */
  walkMs: number;
}
const GROLM: Foe = {
  manifestUrl: '/sprites/monsters/grolm-px/manifest.json',
  emoji: '👑',
  size: 'large',
  chest: 26,
  head: 94,
  reach: { hero: 74, enemy: 64 },
  walkMs: 1500,
};
const GOBLIN: Foe = {
  manifestUrl: '/sprites/monsters/goblin-pl/manifest.json',
  emoji: '👺',
  size: 'small',
  chest: 15,
  head: 70,
  reach: { hero: 62, enemy: 58 },
  walkMs: 1140,
};
const GOLEM: Foe = {
  manifestUrl: '/sprites/monsters/golem-pl/manifest.json',
  emoji: '🪨',
  size: 'large',
  chest: 40,
  head: 106,
  reach: { hero: 78, enemy: 78 },
  walkMs: 2000,
};
const KNIGHT: Foe = {
  manifestUrl: '/sprites/monsters/knight-pl/manifest.json',
  emoji: '🗡️',
  size: 'large',
  chest: 46,
  head: 132,
  reach: { hero: 84, enemy: 86 },
  walkMs: 2000,
};
const SLIME: Foe = {
  manifestUrl: '/sprites/monsters/slime-pl/manifest.json',
  emoji: '🟢',
  size: 'small',
  chest: 8,
  head: 52,
  reach: { hero: 58, enemy: 60 },
  walkMs: 1600,
};
export const FOES: Record<MonsterType, Foe> = {
  goblin: GOBLIN,
  slime: SLIME,
  golem: GOLEM,
  boss: KNIGHT,
  chief: GROLM,
};

/** a luta de sempre, com mais tempo nos momentos em que o monstro avança ou recua */
export const scriptsFor = (walkMs: number) =>
  Object.fromEntries(
    Object.entries(SCRIPTS).map(([state, beats]) => [
      state,
      beats.map((b, i) => (b.enemyAt === (beats[i - 1]?.enemyAt ?? 0) ? b : { ...b, ms: walkMs })),
    ]),
  ) as typeof SCRIPTS;
