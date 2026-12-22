// Geometria da Sala de Campanhas (/calendar). O palco tem exatamente a proporção da arte
// `Calendar-expandido.webp` (3840×2143), então frações da imagem = frações do palco.
// Medidas feitas na arte com grade de 1%; refaça-as se a imagem for trocada.
import { sceneFlameStyle, type LibraryFlame } from '~/composables/scene/useLibraryScene';

export const CALENDAR_IMAGE = { w: 3840, h: 2143 } as const;
export const CALENDAR_BG_URL = '/imagens/Calendar-expandido.webp';
export const CALENDAR_PARCHMENT_URL = '/imagens/calendar/parchment.webp';

/** Retângulo em frações do palco. */
export interface SceneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const CALENDAR_RECTS = {
  /**
   * Pergaminho do quadro, esticado sobre as tábuas (a arte tem x 30,1–66,7% e y 32,1–71,8%; as tábuas
   * vão de 28 a 68,3% e de 28 a 75,5%). Ver `calendar/parchment.webp` e `PARCHMENT_SLICE`.
   */
  parchment: { x: 0.286, y: 0.29, w: 0.392, h: 0.456 },
  /** onde ficam os dias: dentro das bordas rasgadas e dos pregos */
  grid: { x: 0.299, y: 0.303, w: 0.366, h: 0.43 },
  /** face lisa da placa pendurada, entre os ganchos das correntes e abaixo do arco */
  sign: { x: 0.378, y: 0.106, w: 0.228, h: 0.064 },
  /** couro do rolo da direita, dentro das duas linhas da borda */
  agenda: { x: 0.794, y: 0.288, w: 0.115, h: 0.406 },
  /** tábuas abaixo do quadro, entre os arcos: placas de latão dos botões */
  bar: { x: 0.355, y: 0.793, w: 0.27, h: 0.046 },
} as const satisfies Record<string, SceneRect>;

/**
 * Faixa da arte (em frações da altura) que nunca sai da tela: do topo da placa do mês até logo abaixo das placas de
 * latão. Em janelas largas e baixas o palco sobe e, se preciso, encolhe para ela caber (ver `.stage`).
 */
export const CALENDAR_SAFE_BAND = { top: 0.06, bottom: 0.86 } as const;

/** Quanto do desenho do pergaminho (em px da imagem de 3840) é canto e não estica: pregos e rasgos. */
export const PARCHMENT_SLICE = 140;

/** Chamas pintadas na arte, em px da imagem: onde vão os sprites animados. */
export const CALENDAR_FLAMES: LibraryFlame[] = [
  { kind: 'torch', x: 828, top: 520, base: 800 }, // tocha da esquerda
  { kind: 'torch', x: 2880, top: 520, base: 800 }, // tocha da direita
  { kind: 'candle', x: 3375, top: 1580, base: 1650 }, // vela da mesinha
];

export const calendarFlameStyle = (f: LibraryFlame): Record<string, string> =>
  sceneFlameStyle(f, CALENDAR_IMAGE);

/** Celular, retrato e telas estreitas não comportam a sala pintada: usam o cartão de pergaminho. */
export function isCompactCalendar(width: number, height: number): boolean {
  return width < 960 || height > width;
}

/** Posição e tamanho (em % do palco) de uma caixa em px da arte de 3840 (recortes dos objetos). */
export function artBoxStyle(box: {
  x: number;
  y: number;
  w: number;
  h: number;
}): Record<string, string> {
  return rectStyle({
    x: box.x / CALENDAR_IMAGE.w,
    y: box.y / CALENDAR_IMAGE.h,
    w: box.w / CALENDAR_IMAGE.w,
    h: box.h / CALENDAR_IMAGE.h,
  });
}

/** Mesma medida, em cqw (largura do palco), para tamanhos e deslocamentos de partículas e ondulações. */
export const artCqw = (px: number): string => `${+((px / CALENDAR_IMAGE.w) * 100).toFixed(4)}cqw`;

export const calendarSpriteUrl = (name: string): string => `/imagens/calendar/${name}.webp`;

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;

/** Posição absoluta (em % do palco) de um retângulo da arte. */
export function rectStyle(rect: SceneRect): Record<string, string> {
  return { left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) };
}
