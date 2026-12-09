// Geometria da sala do dia (/day). O palco tem a proporção da arte `Day-expandido.webp` (3840×2160): frações da
// imagem = frações do palco. Medidas aproximadas sobre a arte; refine-as na tela se a imagem for trocada.
import { rectStyle, type SceneRect } from '~/features/calendar/composables/useCalendarScene';

export const DAY_IMAGE = { w: 3840, h: 2160 } as const;
export const DAY_BG_URL = '/imagens/Day-expandido.webp';

export const DAY_RECTS = {
  /** rolo central: a linha do tempo horizontal do dia (a parte lisa do pergaminho) */
  scroll: { x: 0.352, y: 0.34, w: 0.296, h: 0.27 },
  /** folha presa à direita: o orçamento do dia */
  sheet: { x: 0.709, y: 0.4, w: 0.066, h: 0.17 },
  /** placa de madeira pendurada: data e setas */
  sign: { x: 0.405, y: 0.135, w: 0.19, h: 0.062 },
  /** placa de latão com os três medalhões: Sono, Alimentação e Ordem (a Durabilidade total chega na Fatia 4) */
  gems: { x: 0.201, y: 0.442, w: 0.119, h: 0.078 },
  /** placa de latão na frente da bancada: botões de ação */
  bench: { x: 0.385, y: 0.76, w: 0.23, h: 0.04 },
  /** rolo de baixo, sobre a bancada: bandeja de fichas das missões */
  tray: { x: 0.34, y: 0.636, w: 0.33, h: 0.05 },
} as const satisfies Record<string, SceneRect>;

/** Região da esquerda onde ficarão as engrenagens 3D (Fatia 7): nada de interface nela. */
export const DAY_GEAR_REGION = { x: 0, y: 0.1, w: 0.14, h: 0.54 } as const satisfies SceneRect;

export { rectStyle };
