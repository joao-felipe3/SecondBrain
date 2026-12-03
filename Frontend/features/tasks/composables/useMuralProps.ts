// Objetos do Mural de Contratos que reagem ao mouse (`tasks/page/MuralProps.vue`).
// Medidas em px da arte `Mural-expandido.webp`; no palco valem as contas de `useTasksScene`.
import sprites from '~/features/tasks/data/mural-sprites.json';
import { shapeBox, shapeClip, type LibraryPoint } from '~/composables/scene/useLibraryProps';
import { tasksStageRect, tasksStageStyle } from '~/features/tasks/composables/useTasksScene';

/** as duas tochas grandes e a pequena da sala do fundo, que é desenhada por cima da direita */
export type TorchSide = 'left' | 'right' | 'back';
export const TORCH_SIDES: TorchSide[] = ['left', 'right', 'back'];

export interface TorchState {
  /** apagada por um clique; não é salvo */
  out: boolean;
  hover: boolean;
}
export type TorchStates = Record<TorchSide, TorchState>;

export const litTorches = (): TorchStates => ({
  left: { out: false, hover: false },
  right: { out: false, hover: false },
  back: { out: false, hover: false },
});

export const MURAL_SPRITES = sprites;

/** Área do mouse de cada tocha: chama, copo, cabo e suporte. */
export const TORCH_SHAPES: Record<TorchSide, LibraryPoint[]> = {
  left: [
    [430, 975],
    [600, 975],
    [600, 1370],
    [560, 1420],
    [500, 1600],
    [470, 1720],
    [420, 1720],
    [300, 1700],
    [300, 1430],
    [440, 1420],
    [470, 1360],
    [430, 1250],
  ],
  right: [
    [3490, 1110],
    [3630, 1110],
    [3648, 1370],
    [3640, 1480],
    [3600, 1580],
    [3560, 1830],
    [3470, 1830],
    [3465, 1600],
    [3510, 1560],
    [3495, 1360],
  ],
  back: [
    [3672, 1480],
    [3742, 1480],
    [3746, 1660],
    [3728, 1720],
    [3722, 1855],
    [3688, 1855],
    [3668, 1720],
    [3662, 1620],
  ],
};

/** Quanto a espada sobe do suporte, em px da arte. */
export const SWORD_LIFT = 170;

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;

/** Ponto da arte -> posição no palco. */
export function muralPoint(x: number, y: number): Record<string, string> {
  const r = tasksStageRect({ x, y, w: 0, h: 0 });
  return { left: pct(r.x), top: pct(r.y) };
}

/** Área de mouse no formato do objeto, posicionada no palco. */
export function muralHit(shape: LibraryPoint[]): Record<string, string> {
  const box = shapeBox(shape);
  return { ...tasksStageStyle(box), clipPath: shapeClip(shape, box) };
}

export const muralSpriteUrl = (name: string) => `/imagens/mural/${name}.webp`;
