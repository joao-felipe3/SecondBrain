// O que muda na tela de uma região para outra: nomes, cenários e monstros.
import type { RegionId } from '~/features/adventure/composables/useAdventure';
import type { MonsterType } from '~/features/hero/composables/monsterActors';

export interface Region {
  name: string;
  /** "Seguir para ..." */
  to: string;
  /** "Acampamento ..." e "Caçando ..." */
  at: string;
  /** o recurso próprio, onde há um */
  stock: string | null;
  gather: { option: string; pill: string };
  /** o fundo do foco e o da pausa; a Floresta tem a arte dela em outro lugar */
  scene: { walk: string; boss: string } | null;
  /** quantos focos antes do fim vem o chefe */
  bossBefore: number;
  /** o monstro de antes e o de depois do foco `turn`, e o chefe */
  foes: { early: MonsterType; late: MonsterType; turn: number; boss: MonsterType };
}

export const REGIONS: Record<RegionId, Region> = {
  forest: {
    name: 'Floresta',
    to: 'a Floresta',
    at: 'na floresta',
    stock: null,
    gather: { option: 'Colher ervas', pill: '🌿 Colhendo' },
    scene: null,
    bossBefore: 1,
    foes: { early: 'slime', late: 'goblin', turn: 3, boss: 'chief' },
  },
  mines: {
    name: 'Minas',
    to: 'as Minas',
    at: 'nas minas',
    stock: 'minério',
    gather: { option: 'Minerar', pill: '⛏️ Minerando' },
    scene: { walk: 'minas-px', boss: 'forja-px' },
    bossBefore: 2,
    foes: { early: 'kobold', late: 'golem', turn: 7, boss: 'dorn' },
  },
  swamp: {
    name: 'Pântano',
    to: 'o Pântano',
    at: 'no pântano',
    stock: 'junco',
    gather: { option: 'Colher junco', pill: '🌾 Colhendo' },
    scene: { walk: 'pantano-px', boss: 'bruxa-px' },
    bossBefore: 1,
    foes: { early: 'sapo', late: 'fogo', turn: 9, boss: 'morga' },
  },
  ruins: {
    name: 'Ruínas',
    to: 'as Ruínas',
    at: 'nas ruínas',
    stock: 'páginas',
    gather: { option: 'Recolher páginas', pill: '📜 Recolhendo' },
    scene: { walk: 'patio-px', boss: 'biblioteca-px' },
    bossBefore: 1,
    foes: { early: 'armadura', late: 'livro', turn: 9, boss: 'escriba' },
  },
  salao: {
    name: 'Salão Vazio',
    to: 'o Salão Vazio',
    at: 'no Salão Vazio',
    stock: null,
    gather: { option: 'Colher ervas', pill: '🌿 Colhendo' },
    scene: { walk: 'salao-px', boss: 'salao-px' },
    // o Cavaleiro é o foco 18; depois dele vêm o elmo e a mesa
    bossBefore: 2,
    foes: { early: 'slime', late: 'armadura', turn: 9, boss: 'boss' },
  },
};

export const regionOf = (id: RegionId | undefined) => REGIONS[id ?? 'forest'];
