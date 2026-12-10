// Geometria da sala do dia (/day). O palco tem a proporção da arte `Day-expandido.webp` (3840×2160): frações da
// imagem = frações do palco. Medidas aproximadas sobre a arte; refine-as na tela se a imagem for trocada.
import { rectStyle, type SceneRect } from '~/features/calendar/composables/useCalendarScene';
import { sceneFlameStyle, type LibraryFlame } from '~/composables/scene/useLibraryScene';

export const DAY_IMAGE = { w: 3840, h: 2161 } as const;
export const DAY_BG_URL = '/imagens/Day-expandido.webp';

/** Retângulo da linha do tempo ampliada: cobre o rolo e desce até a bandeja, sem tapar a placa da data. */
export const DAY_TIMELINE_EXPANDED: SceneRect = { x: 0.2, y: 0.215, w: 0.6, h: 0.52 };

/** Faixa de legenda e botão: o cilindro do rolo de cima, e o topo do painel quando ampliado. */
export const DAY_TIMELINE_CAP: SceneRect = { x: 0.36, y: 0.292, w: 0.28, h: 0.036 };
export const DAY_TIMELINE_CAP_EXPANDED: SceneRect = { x: 0.2, y: 0.222, w: 0.6, h: 0.036 };

export const DAY_RECTS = {
  /** rolo central: a linha do tempo horizontal do dia (a parte lisa do pergaminho) */
  scroll: { x: 0.352, y: 0.34, w: 0.296, h: 0.27 },
  /** folha presa à direita: o orçamento do dia */
  sheet: { x: 0.715, y: 0.41, w: 0.0651, h: 0.1643 },
  /** placa de madeira pendurada: data e setas */
  sign: { x: 0.405, y: 0.135, w: 0.19, h: 0.062 },
  /** placa de latão com os três medalhões: Sono, Alimentação e Ordem (a Durabilidade total chega na Fatia 4) */
  gems: { x: 0.2453, y: 0.5183, w: 0.0755, h: 0.0444 },
  /** placa de latão na frente da bancada: botões de ação */
  bench: { x: 0.385, y: 0.76, w: 0.23, h: 0.04 },
  /** rolo de baixo, sobre a bancada: bandeja de fichas das missões */
  tray: { x: 0.37, y: 0.6325, w: 0.26, h: 0.042 },
} as const satisfies Record<string, SceneRect>;

/** Região da esquerda onde ficarão as engrenagens 3D (Fatia 7): nada de interface nela. */
export const DAY_GEAR_REGION = { x: 0, y: 0.1, w: 0.14, h: 0.54 } as const satisfies SceneRect;

/**
 * Chamas pintadas na arte, em px da imagem de 3840: onde vão os sprites animados (centro, ponta da chama pintada e
 * base: a borda do copo da tocha, o pavio da vela, o leito de brasas). A fogueira leva três sprites lado a lado,
 * porque a chama pintada é larga.
 */
export const DAY_FLAMES: LibraryFlame[] = [
  { kind: 'torch', x: 818, top: 890, base: 1085 }, // tocha da parede esquerda
  { kind: 'candle', x: 975, top: 430, base: 490 }, // vela da lanterna da esquerda
  { kind: 'candle', x: 2868, top: 430, base: 490 }, // vela da lanterna da direita
  { kind: 'torch', x: 3015, top: 1330, base: 1600 }, // fogueira: chama do meio, a mais alta
  { kind: 'torch', x: 2952, top: 1425, base: 1600 }, // fogueira: lado esquerdo
  { kind: 'torch', x: 3080, top: 1425, base: 1600 }, // fogueira: lado direito
  { kind: 'candle', x: 3497, top: 1488, base: 1550 }, // vela da mesinha
];

/** Aumento das chamas animadas em relação à pintada; a base fica no lugar e a ponta sobe. */
const FLAME_SCALE = 1.25;

export const dayFlameStyle = (f: LibraryFlame): Record<string, string> =>
  sceneFlameStyle({ ...f, top: f.base - (f.base - f.top) * FLAME_SCALE }, DAY_IMAGE);

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;

/** Posição e tamanho (em % do palco) de uma caixa em px da arte (recortes dos objetos animados). */
export function dayBoxStyle(box: {
  x: number;
  y: number;
  w: number;
  h: number;
}): Record<string, string> {
  return {
    left: pct(box.x / DAY_IMAGE.w),
    top: pct(box.y / DAY_IMAGE.h),
    width: pct(box.w / DAY_IMAGE.w),
    height: pct(box.h / DAY_IMAGE.h),
  };
}

/** px da arte em cqw (largura do palco), para deslocamentos que acompanham o tamanho da cena. */
export const dayCqw = (px: number): string => `${+((px / DAY_IMAGE.w) * 100).toFixed(4)}cqw`;

export const daySpriteUrl = (name: string): string => `/imagens/day/${name}.webp`;

export { rectStyle };
