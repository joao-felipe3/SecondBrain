// Geometria da Taverna da Guilda (/shop). O palco tem exatamente a proporção da arte `Shop-expandido.webp`
// (3840×2143), então frações da imagem = frações do palco. Medidas por cor a partir do centro do pergaminho
// (scripts/shop-scene/build_shop.py) e, para os objetos animados, em scripts/shop-scene/build_props.py;
// refaça-as se a imagem for trocada.
import { rectStyle, type SceneRect } from '~/features/calendar/composables/useCalendarScene';
import { sceneFlameStyle, type LibraryFlame } from '~/composables/scene/useLibraryScene';

export const SHOP_IMAGE = { w: 3840, h: 2143 } as const;
export const SHOP_BG_URL = '/imagens/Shop-expandido.webp';
/** O cavalete de descanso, recortado com a sombra (scripts/shop-scene/extract_easel.py). */
export const SHOP_EASEL_URL = '/imagens/Shop-cavalete.webp';

export const SHOP_RECTS = {
  /** pergaminho em branco do quadro de preços (a arte tem x 38,4–60,3% e y 29,4–52,1%) */
  board: { x: 0.384, y: 0.294, w: 0.219, h: 0.227 },
  /** onde fica a lista: dentro das bordas rasgadas e dos pregos */
  list: { x: 0.394, y: 0.306, w: 0.199, h: 0.205 },
  /** o arco do meio, no pé do quadro: os botões de virar a página */
  foot: { x: 0.4135, y: 0.574, w: 0.167, h: 0.045 },
} as const satisfies Record<string, SceneRect>;

export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Posição e tamanho (em % do palco) de uma caixa em px da arte de 3840. */
export function shopBoxStyle(box: ArtBox): Record<string, string> {
  return rectStyle({
    x: box.x / SHOP_IMAGE.w,
    y: box.y / SHOP_IMAGE.h,
    w: box.w / SHOP_IMAGE.w,
    h: box.h / SHOP_IMAGE.h,
  });
}

/** Uma medida em px da arte, em cqw (largura do palco): tamanhos de partículas, amplitudes, sombras. */
export const shopCqw = (px: number): string => `${+((px / SHOP_IMAGE.w) * 100).toFixed(4)}cqw`;

export const shopSpriteUrl = (name: string): string => `/imagens/shop/${name}.webp`;

/** Ponto da caixa em % dela (para `transform-origin`). */
export const originIn = (box: { w: number; h: number }, x: number, y: number): string =>
  `${+((x / box.w) * 100).toFixed(3)}% ${+((y / box.h) * 100).toFixed(3)}%`;

/**
 * Tochas e velas pintadas. As tochas seguem a proporção das do Calendário: a base no fundo da cesta (a chama sai de
 * dentro e esmaece embaixo) e altura de ~2,75 larguras da cesta, bem acima da língua pintada.
 */
export const SHOP_FLAMES: LibraryFlame[] = [
  { kind: 'torch', x: 367, top: 574, base: 808 }, // tocha da coluna da esquerda (cesta de ~85 px)
  { kind: 'torch', x: 1278, top: 525, base: 698 }, // tocha ao lado das garrafas (cesta de ~63 px)
  { kind: 'torch', x: 2505, top: 527, base: 700 }, // tocha ao lado dos pergaminhos (cesta de ~63 px)
  { kind: 'candle', x: 3085, top: 866, base: 945 }, // vela da esquerda do consolo
  { kind: 'candle', x: 3500, top: 836, base: 919 }, // vela da direita do consolo
];

export const shopFlameStyle = (f: LibraryFlame): Record<string, string> =>
  sceneFlameStyle(f, SHOP_IMAGE);

/** Boca da lareira: onde o fogo pintado arde (as línguas sobem até ~1475, as toras ficam em ~1745). */
export const SHOP_HEARTH = { x: 3340, y: 1440, w: 250, h: 320, base: 1748 } as const;

/** Por onde as fagulhas passam: das toras até o ponto mais alto a que sobem. */
export const SHOP_EMBERS = { x: 3330, y: 1370, w: 270, h: 360 } as const;

/** Monte de moedas do balcão (área de clique; as moedas que saltam ficam em `useCounterFx`). */
export const SHOP_COINS = { box: { x: 900, y: 1425, w: 210, h: 105 } } as const;

/** Cordas do alaúde: do cavalete à pestana (px da arte). */
export const SHOP_LUTE = {
  box: { x: 2560, y: 960, w: 230, h: 360 },
  strings: Array.from({ length: 4 }, (_, i) => ({
    from: [2643 + i * 7, 1252 + i] as const,
    to: [2732 + i * 5, 999 + i * 2] as const,
  })),
} as const;
