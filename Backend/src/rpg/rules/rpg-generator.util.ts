// Regras puras do Gerador de Masmorras (Fase 10, Fatia 2): cálculo determinístico de HP/gates e geração procedural
// local (sem IA). Quem é Chefe de Fase está em `entity-kind.util.ts`.
import { classifyEntityKind } from './entity-kind.util';

export const RPG_GENERATION_VERSION = 1;

export const RPG_ENTITY_KINDS = ['encounter', 'boss', 'dungeon'] as const;
export type RpgEntityKind = (typeof RPG_ENTITY_KINDS)[number];

export const MONSTER_TYPES = ['goblin', 'slime', 'golem', 'boss'] as const;
export type MonsterType = (typeof MONSTER_TYPES)[number];

export interface BossGates {
  minSessions: number;
  minDrills: number;
  minDurability: number;
}

export interface RpgTaskInput {
  taskId: string;
  name: string;
  description?: string;
  difficulty?: number | null;
  pomodorosPlanned?: number | null;
  milestoneId?: string | null;
  kind?: string;
  projectId?: string | null;
  waveId?: string | null;
}

export interface ProceduralRpgEntity {
  kind: RpgEntityKind;
  narrativeTitle: string;
  monsterName: string;
  monsterType: MonsterType;
  flavorText: string;
  maxHp: number;
  gates: BossGates;
  realmName?: string;
  realmFaction?: string;
  realmTone?: string;
}

const PREFIXES_BOSS = ['O Despertar de', 'O Cerco ao', 'A Prova de', 'O Julgamento de'] as const;

const PREFIXES_ENCOUNTER = ['Patrulha:', 'Emboscada:', 'Trilha de', 'Desafio:'] as const;

const ENCOUNTER_MONSTERS: ReadonlyArray<{ type: MonsterType; names: readonly string[] }> = [
  { type: 'goblin', names: ['Goblin Sabotador', 'Goblin Saqueador', 'Goblin Escaramuçador'] },
  { type: 'slime', names: ['Slime da Dispersão', 'Slime Viscoso', 'Slime da Procrastinação'] },
  { type: 'golem', names: ['Golem de Pedra Bruta', 'Golem da Inércia', 'Golem Sentinel'] },
];

const BOSS_NAMES = [
  'Dragão do Marco Final',
  'Titã da Entrega Crítica',
  'Senhor do Labirinto',
  'Guardião do Portão',
] as const;

const REALM_FACTIONS = [
  'Ordem dos Estrategistas',
  'Guilda dos Artesãos',
  'Círculo dos Arcanistas',
  'Vanguarda da Aurora',
] as const;

/** Hash FNV-1a 32 bits determinístico para replay reproduzível (item 5). */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * O dano de um pomodoro de 25 min sem interrupção, na classe e na energia neutras: 16 min aquecendo (1 por segundo) e
 * 9 min em fluxo (5 por segundo).
 */
export const POMODORO_DAMAGE = 16 * 60 + 9 * 60 * 5;

/** A vida dura os pomodoros planejados, com uma folga pela dificuldade: quem derrota é a tarefa concluída. */
export function computeMaxHp(
  task: Pick<RpgTaskInput, 'difficulty' | 'pomodorosPlanned'>,
  kind: RpgEntityKind,
): number {
  const diff = Math.min(5, Math.max(0, Number(task.difficulty ?? 1) || 1));
  const pomos = Math.min(20, Math.max(1, Number(task.pomodorosPlanned ?? 1) || 1));
  return Math.round(pomos * POMODORO_DAMAGE * (1 + diff * 0.1) * (kind === 'boss' ? 1.5 : 1));
}

/** O foco e os críticos deixam o inimigo por um fio, mas em pé: só a tarefa concluída derrota (ADR-017). */
export const hpAfterDamage = (currentHp: number, damage: number): number =>
  Math.max(1, currentHp - damage);

export function buildBossGates(
  task: Pick<RpgTaskInput, 'difficulty' | 'pomodorosPlanned'>,
  kind: RpgEntityKind,
): BossGates {
  if (kind !== 'boss') return { minSessions: 0, minDrills: 0, minDurability: 0 };
  const diff = Number(task.difficulty ?? 0);
  const pomos = Number(task.pomodorosPlanned ?? 1);
  return {
    minSessions: Math.max(1, Math.min(3, Math.floor(pomos / 2))),
    minDrills: diff >= 4 ? 1 : 0,
    minDurability: diff >= 4 ? 40 : 0,
  };
}

/** Geração procedural determinística local: mesma entrada + versão -> sempre o mesmo resultado. */
export function generateProceduralEntity(
  task: RpgTaskInput,
  version: number = RPG_GENERATION_VERSION,
): ProceduralRpgEntity {
  const kind = classifyEntityKind(task);
  const maxHp = computeMaxHp(task, kind);
  const gates = buildBossGates(task, kind);
  const seed = hashSeed(`${task.taskId}|${task.name.trim()}|v${version}`);
  const cleanName = task.name.trim().slice(0, 80) || 'Missão sem nome';

  if (kind === 'boss') {
    const prefix = PREFIXES_BOSS[seed % PREFIXES_BOSS.length];
    const monsterName = BOSS_NAMES[(seed >>> 4) % BOSS_NAMES.length];
    return {
      kind,
      narrativeTitle: `${prefix} ${cleanName}`.slice(0, 120),
      monsterName,
      monsterType: 'boss',
      flavorText: 'Um Chefe de Fase guarda esta etapa. Prepare sua base e avance com foco.',
      maxHp,
      gates,
      realmFaction: REALM_FACTIONS[(seed >>> 8) % REALM_FACTIONS.length],
      realmTone: 'épico',
    };
  }

  const bucket = ENCOUNTER_MONSTERS[seed % ENCOUNTER_MONSTERS.length];
  const monsterName = bucket.names[(seed >>> 4) % bucket.names.length];
  const prefix = PREFIXES_ENCOUNTER[(seed >>> 8) % PREFIXES_ENCOUNTER.length];

  return {
    kind,
    narrativeTitle: `${prefix} ${cleanName}`.slice(0, 120),
    monsterName,
    monsterType: bucket.type,
    flavorText: 'Um desafio aguarda na trilha. Cada bloco de foco reduz suas defesas.',
    maxHp,
    gates,
    realmFaction: REALM_FACTIONS[(seed >>> 12) % REALM_FACTIONS.length],
    realmTone: 'aventura',
  };
}
