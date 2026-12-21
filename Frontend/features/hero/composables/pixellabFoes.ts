// Os monstros desenhados no PixelLab (`Project/adr/020-phase-10-pixel-art-direction.md`), usados na tela de foco e na prova.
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
const KOBOLD: Foe = {
  manifestUrl: '/sprites/monsters/kobold-pl/manifest.json',
  emoji: '🦎',
  size: 'small',
  chest: 20,
  head: 72,
  reach: { hero: 62, enemy: 58 },
  walkMs: 1140,
};
const DORN: Foe = {
  manifestUrl: '/sprites/monsters/dorn-pl/manifest.json',
  emoji: '🔨',
  size: 'large',
  chest: 30,
  head: 78,
  reach: { hero: 74, enemy: 72 },
  walkMs: 2000,
};
const regionFoe = (
  id: string,
  emoji: string,
  size: Foe['size'],
  chest: number,
  head: number,
  walkMs: number,
): Foe => ({
  manifestUrl: `/sprites/monsters/${id}-pl/manifest.json`,
  emoji,
  size,
  chest,
  head,
  reach: { hero: 66, enemy: 64 },
  walkMs,
});
export const FOES: Record<MonsterType, Foe> = {
  armadura: regionFoe('armadura', '🛡️', 'large', 44, 100, 2000),
  livro: regionFoe('livro', '📕', 'small', 24, 68, 1140),
  escriba: regionFoe('escriba', '🖋️', 'large', 54, 120, 2000),
  sapo: regionFoe('sapo', '🐸', 'small', 26, 74, 1140),
  fogo: regionFoe('fogo', '🔥', 'small', 30, 72, 1600),
  morga: regionFoe('morga', '🧙', 'large', 40, 90, 2000),
  kobold: KOBOLD,
  dorn: DORN,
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
