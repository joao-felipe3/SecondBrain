// Geometria da Taverna da Guilda (/shop). O palco tem exatamente a proporção da arte `Shop-expandido.webp`
// (3840×2143), então frações da imagem = frações do palco. Medidas por cor a partir do centro do pergaminho
// (scripts/shop-scene/build_shop.py); refaça-as se a imagem for trocada.
import type { SceneRect } from '~/features/calendar/composables/useCalendarScene';

export const SHOP_IMAGE = { w: 3840, h: 2143 } as const;
export const SHOP_BG_URL = '/imagens/Shop-expandido.webp';

export const SHOP_RECTS = {
  /** pergaminho em branco do quadro de preços (a arte tem x 38,4–60,3% e y 29,4–52,1%) */
  board: { x: 0.384, y: 0.294, w: 0.219, h: 0.227 },
  /** onde fica a lista: dentro das bordas rasgadas e dos pregos */
  list: { x: 0.394, y: 0.306, w: 0.199, h: 0.205 },
} as const satisfies Record<string, SceneRect>;

/** Celular, retrato e telas estreitas não comportam a sala pintada: usam o cartão de pergaminho. */
export function isCompactShop(width: number, height: number): boolean {
  return width < 960 || height > width;
}
