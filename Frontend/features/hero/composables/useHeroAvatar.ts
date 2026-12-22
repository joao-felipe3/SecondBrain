// Herói do jogador (fase 6, #9 "Avatar que evolui com XP").
// A arte sai de `scripts/hero-avatar/` (build.py grava o manifesto abaixo): uma pintura opaca por tier, todas na
// MESMA pose e no mesmo pixel, e itens como recortes com alfa que servem em qualquer tier. Medidas em frações da
// tela do herói (1024×1536), para o componente escalar sem conta de pixel.
import manifest from '~/assets/data/hero-avatar.json';
import type { HeroWound } from '~/composables/utils/character';

export type HeroSlot = 'capa' | 'familiar' | 'arma';
export type HeroMood = 'produtivo' | 'neutro' | 'distracao';
/** [x0, y0, x1, y1] em frações da tela do herói */
export type HeroBox = [number, number, number, number];

export interface HeroTier {
  id: string;
  name: string;
  minLevel: number;
  src: string;
}

export interface HeroItemArt {
  src: string;
  box: HeroBox;
}

export interface HeroItem extends HeroItemArt {
  id: string;
  name: string;
  slot: HeroSlot;
  /** versão própria do item para um tier em que a comum não encaixa */
  overrides?: Record<string, HeroItemArt>;
}

export type HeroEquipped = Partial<Record<HeroSlot, string | null>>;

export interface HeroLayer {
  key: string;
  src: string;
  box: HeroBox;
  z: number;
}

export const HERO_SIZE = manifest.size as [number, number];
export const HERO_FACE_BOX = manifest.faceBox as HeroBox;
export const HERO_TIERS = manifest.tiers as HeroTier[];
export const HERO_ITEMS = manifest.items as HeroItem[];
export const HERO_SLOTS = Object.keys(manifest.slots) as HeroSlot[];
const SLOT_Z = manifest.slots as Record<HeroSlot, { z: number }>;

export const HERO_MOODS: readonly HeroMood[] = ['produtivo', 'neutro', 'distracao'];

const FULL: HeroBox = [0, 0, 1, 1];

/** Caixa dos ferimentos: a `BOX` de `scripts/hero-avatar/wounds.py`. O rosto é o mesmo pixel em todos os tiers. */
export const HERO_WOUND_BOX: HeroBox = [330 / 1024, 150 / 1536, 700 / 1024, 520 / 1536];
const WOUND_ART: Record<HeroWound, string[]> = {
  none: [],
  bruised: ['machucado'],
  wounded: ['abatido', 'ferido'],
};
/** O rosto abatido é só da pintura: o boneco animado já tem os próprios olhos cansados. */
export const WORN_FACE_KEY = 'ferimento-abatido';

/** Os recortes do ferimento, por cima de tudo (inclusive da coroa do lendário). O cansaço usa só o rosto abatido, e aí a coroa volta por cima. */
export const woundLayers = (wound: HeroWound, tired = false, level = 1): HeroLayer[] => {
  const crowned = tierForLevel(level).id === 'lendario';
  const face = tired && wound !== 'wounded' ? ['abatido', ...(crowned ? ['coroa'] : [])] : [];
  return [...face, ...WOUND_ART[wound]].map((art) => ({
    key: `ferimento-${art}`,
    src: `/imagens/hero/wounds/${art}.webp`,
    box: HERO_WOUND_BOX,
    z: 9,
  }));
};

/** Tier do nível: o de maior `minLevel` que o nível já alcançou (nível abaixo de 1 fica no primeiro). */
export function tierForLevel(level: number): HeroTier {
  let tier = HERO_TIERS[0]!;
  for (const t of HERO_TIERS) if (level >= t.minLevel) tier = t;
  return tier;
}

/** Próximo tier, ou null no último (para a ficha mostrar "Escudeiro no nível 5"). */
export function nextTier(level: number): HeroTier | null {
  return HERO_TIERS.find((t) => t.minLevel > level) ?? null;
}

export function itemById(id: string | null | undefined): HeroItem | undefined {
  return id ? HERO_ITEMS.find((i) => i.id === id) : undefined;
}

/**
 * Camadas a empilhar, de trás para a frente: o tier (opaco, inclui o nicho) e os itens equipados pela ordem z do
 * slot. Item desconhecido ou num slot que não é o dele é ignorado (o inventário pode chegar antes da arte).
 */
export function layersFor(level: number, equipped: HeroEquipped = {}): HeroLayer[] {
  const tier = tierForLevel(level);
  const layers: HeroLayer[] = [{ key: `tier-${tier.id}`, src: tier.src, box: FULL, z: 0 }];
  for (const slot of HERO_SLOTS) {
    const item = itemById(equipped[slot]);
    if (!item || item.slot !== slot) continue;
    const art = item.overrides?.[tier.id] ?? item;
    layers.push({ key: `${slot}-${item.id}`, src: art.src, box: art.box, z: SLOT_Z[slot].z });
  }
  return layers.sort((a, b) => a.z - b.z);
}

const pct = (n: number) => `${+(n * 100).toFixed(4)}%`;

/** Posição de uma camada dentro do quadro do herói. */
export function layerStyle(box: HeroBox): Record<string, string> {
  return {
    left: pct(box[0]),
    top: pct(box[1]),
    width: pct(box[2] - box[0]),
    height: pct(box[3] - box[1]),
  };
}

/**
 * Enquadramento do retrato: o quadro inteiro do herói é ampliado e deslocado para a caixa do rosto preencher o
 * medalhão. Aplicado ao "palco" (mesmas camadas), então itens perto do rosto (gola da capa) aparecem também.
 */
export function portraitStageStyle(face: HeroBox = HERO_FACE_BOX): Record<string, string> {
  const [x0, y0, x1, y1] = face;
  const w = x1 - x0;
  const h = (y1 - y0) * (HERO_SIZE[1] / HERO_SIZE[0]); // altura do rosto em larguras do herói
  const side = Math.max(w, h);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const scale = 1 / side;
  return {
    width: pct(scale),
    // o palco guarda a proporção 2:3; a altura vem do aspect-ratio
    left: pct(-(cx - side / 2) * scale),
    top: pct(-(cy * (HERO_SIZE[1] / HERO_SIZE[0]) - side / 2) * scale),
  };
}

/**
 * XP para sair do nível (provisório até o backend da fase 6 definir a curva: #23 pede XP por impacto, não por
 * contagem). Cresce devagar para os primeiros tiers chegarem em semanas, não em meses.
 */
export function xpToNextLevel(level: number): number {
  return Math.round(100 * Math.pow(Math.max(1, level), 1.35));
}

/** Fração 0..1 da barra de XP do nível atual. */
export function levelProgress(xpIntoLevel: number, xpForNext: number): number {
  if (!(xpForNext > 0)) return 0;
  return Math.min(1, Math.max(0, xpIntoLevel / xpForNext));
}
