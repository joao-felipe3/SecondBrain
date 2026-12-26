// Os cristais que sobem a escada em caracol do Saguão (GuildSpiralStairPortal): contas puras, em px da arte de 5056×3392.
// Um cristal contorna a coluna como quem sobe os degraus e, no caminho, cresce: do pequeno azul ao grande verde.

/** Colunas de `Caracol-cristais.webp`, do menor para o maior, com a cor da luz de cada um. */
export const CRYSTAL_CELL = { w: 104, h: 184 } as const;
export const CRYSTAL_LIGHTS = ['150,170,255', '255,120,170', '255,176,92', '120,232,190'] as const;

/** Altura de onde o cristal parte e aonde ele chega. */
const FROM_Y = 2470;
const TO_Y = 840;
/** Centro e raio da volta: um pouco à esquerda da coluna, porque a direita sai do quadro na maioria das janelas. */
const AXIS_X = 4244;
const RADIUS = 134;
/** A coluna, que esconde o cristal na metade de trás da volta. */
export const COLUMN = { x: 4232, w: 107 } as const;
/** O corrimão cruza a frente da coluna nesta altura, e cada volta sobe isto. */
const FRONT_Y = 2070;
const TURN_H = 1000;
/** Alturas em que o cristal passa para o tamanho seguinte. */
const GROW_AT = [2130, 1830, 1410] as const;
/** Trecho, em px de altura, em que ele "salta" de um tamanho para o outro. */
const GROW_SPAN = 90;

export const CRYSTALS_AT_ONCE = 4;
export const CLIMB_MS = 5200;
/** A subida começa com os cristais já espalhados pela escada, para o hover não abrir vazio. */
const START = 0.1;

export interface Climber {
  x: number;
  y: number;
  /** 1 na frente da coluna, -1 atrás dela */
  depth: number;
  /** tamanho na folha de cristais (0 a 3) */
  stage: number;
  scale: number;
  /** clarão da troca de tamanho, de 0 a 1 */
  flash: number;
  alpha: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Onde está o cristal quando percorreu a fração `u` da subida. */
export function climberAt(u: number): Climber {
  const y = FROM_Y + (TO_Y - FROM_Y) * u;
  const turn = ((FRONT_Y - y) / TURN_H) * Math.PI * 2;
  const depth = Math.cos(turn);
  const stage = GROW_AT.filter((at) => y < at).length;
  const sinceGrowth = Math.min(...GROW_AT.map((at) => (y < at ? at - y : Infinity)));
  const flash = clamp(1 - sinceGrowth / GROW_SPAN);
  return {
    x: AXIS_X - RADIUS * Math.sin(turn),
    y,
    depth,
    stage,
    // de longe um pouco menor; recém-crescido, um pouco maior
    scale: (1.18 + 0.12 * depth) * (1 + 0.28 * Math.sin(flash * Math.PI)),
    flash,
    alpha: clamp(u / 0.05) * clamp((1 - u) / 0.05),
  };
}

/** Fração da subida de cada cristal, `ms` depois de a luz acender. */
export function climbersProgress(ms: number): number[] {
  return Array.from(
    { length: CRYSTALS_AT_ONCE },
    (_, i) => (START + i / CRYSTALS_AT_ONCE + ms / CLIMB_MS) % 1,
  );
}

/** A luz sobe da base ao topo da caixa (`reach` de 0 a 1): o cristal só aparece depois que ela passa por ele. */
export function litAt(y: number, reach: number, box: { y: number; h: number }): number {
  const edge = box.y + box.h - reach * 1.3 * box.h;
  return clamp((y - edge) / 160);
}
