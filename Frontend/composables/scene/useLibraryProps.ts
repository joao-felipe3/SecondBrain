// Objetos pintados da sala da biblioteca que reagem ao passar o mouse (`projects/LibraryProps.vue`).
// Todas as medidas em px da arte `Projects-expandido.webp` (2560×1440).
// A ordem da lista é a ordem de empilhamento: quem vem depois fica na frente.
import sprites from '~/assets/data/library-sprites.json';
import { LIBRARY_IMAGE } from '~/composables/scene/useLibraryScene';

export type LibraryPoint = [number, number];

export interface LibraryBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type LibraryPropEffect =
  | 'banner'
  | 'herbs'
  | 'map'
  | 'note'
  | 'flask'
  | 'hourglass'
  | 'skull'
  | 'globe'
  | 'chest'
  | 'wheel'
  | 'page'
  | 'quill';

export interface LibraryProp {
  id: string;
  effect: LibraryPropEffect;
  /** contorno do objeto: área do mouse e recorte dos efeitos */
  shape: LibraryPoint[];
}

export const LIBRARY_SPRITES = sprites;

/** Contorno elíptico (esfera do globo, aro da roda). */
const ellipse = (cx: number, cy: number, rx: number, ry: number, steps = 24): LibraryPoint[] =>
  Array.from({ length: steps }, (_, i) => {
    const a = (2 * Math.PI * i) / steps;
    return [Math.round(cx + rx * Math.cos(a)), Math.round(cy + ry * Math.sin(a))];
  });

export const LIBRARY_PROPS: LibraryProp[] = [
  // ---------- paredes ----------
  {
    id: 'banner-lion',
    effect: 'banner',
    shape: [
      [146, 49],
      [235, 108],
      [235, 290],
      [190, 388],
      [141, 275],
    ],
  },
  {
    id: 'banner-swords',
    effect: 'banner',
    shape: [
      [266, 111],
      [324, 150],
      [322, 315],
      [298, 356],
      [260, 282],
    ],
  },
  {
    id: 'banner-star',
    effect: 'banner',
    shape: [
      [2276, 134],
      [2354, 85],
      [2361, 288],
      [2319, 368],
      [2278, 316],
    ],
  },
  {
    id: 'banner-lily',
    effect: 'banner',
    shape: [
      [2391, 74],
      [2475, 19],
      [2481, 210],
      [2440, 313],
      [2394, 250],
    ],
  },
  {
    id: 'flask',
    effect: 'flask',
    shape: [
      [245, 322],
      [263, 322],
      [264, 360],
      [278, 375],
      [278, 400],
      [270, 403],
      [235, 403],
      [229, 388],
      [231, 372],
      [244, 360],
    ],
  },
  {
    id: 'hourglass',
    effect: 'hourglass',
    shape: [
      [286, 352],
      [342, 352],
      [343, 432],
      [290, 426],
    ],
  },
  {
    id: 'skull',
    effect: 'skull',
    shape: [
      [2348, 345],
      [2353, 330],
      [2370, 315],
      [2395, 310],
      [2418, 320],
      [2428, 345],
      [2420, 358],
      [2395, 363],
      [2380, 378],
      [2350, 383],
      [2346, 360],
    ],
  },
  {
    id: 'map',
    effect: 'map',
    shape: [
      [2313, 627],
      [2373, 615],
      [2467, 603],
      [2502, 594],
      [2515, 603],
      [2522, 630],
      [2523, 803],
      [2440, 800],
      [2367, 797],
      [2313, 793],
      [2315, 730],
    ],
  },
  {
    id: 'herbs-left',
    effect: 'herbs',
    shape: [
      [240, 445],
      [310, 450],
      [325, 500],
      [345, 575],
      [335, 650],
      [290, 655],
      [240, 648],
      [213, 620],
      [222, 560],
      [245, 500],
    ],
  },
  {
    id: 'herbs-right',
    effect: 'herbs',
    shape: [
      [2283, 465],
      [2340, 432],
      [2368, 432],
      [2420, 420],
      [2440, 425],
      [2470, 530],
      [2455, 575],
      [2400, 575],
      [2385, 580],
      [2362, 628],
      [2335, 590],
      [2322, 665],
      [2268, 640],
      [2255, 565],
      [2275, 500],
    ],
  },
  {
    id: 'note-top',
    effect: 'note',
    shape: [
      [265, 660],
      [310, 666],
      [306, 728],
      [265, 726],
    ],
  },
  {
    id: 'note-bottom',
    effect: 'note',
    shape: [
      [258, 795],
      [274, 776],
      [306, 778],
      [308, 852],
      [264, 856],
    ],
  },
  {
    id: 'note-middle',
    effect: 'note',
    shape: [
      [211, 697],
      [264, 702],
      [274, 793],
      [217, 798],
    ],
  },
  {
    id: 'note-map',
    effect: 'note',
    shape: [
      [2449, 779],
      [2493, 779],
      [2485, 845],
      [2438, 837],
    ],
  },
  // ---------- chão ----------
  { id: 'globe', effect: 'globe', shape: ellipse(452, 1048, 62, 64) },
  {
    id: 'chest',
    effect: 'chest',
    shape: [
      [512, 1080],
      [523, 1065],
      [555, 1053],
      [640, 1038],
      [665, 1050],
      [673, 1080],
      [673, 1148],
      [575, 1179],
      [513, 1150],
    ],
  },
  // ---------- mesa ----------
  { id: 'wheel', effect: 'wheel', shape: ellipse(2338, 918, 52, 62) },
  {
    id: 'quill',
    effect: 'quill',
    shape: [
      [2479, 964],
      [2494, 960],
      [2495, 940],
      [2501, 920],
      [2514, 893],
      [2526, 878],
      [2540, 872],
      [2555, 866],
      [2558, 880],
      [2543, 894],
      [2533, 917],
      [2520, 937],
      [2506, 960],
      [2519, 966],
      [2527, 989],
      [2528, 1003],
      [2517, 1021],
      [2477, 1020],
      [2470, 1013],
      [2469, 990],
      [2483, 976],
    ],
  },
  {
    id: 'open-book',
    effect: 'page',
    shape: [
      [2165, 1030],
      [2185, 1010],
      [2245, 1000],
      [2330, 991],
      [2352, 1009],
      [2380, 1007],
      [2445, 1030],
      [2460, 1055],
      [2337, 1090],
      [2250, 1065],
      [2230, 1055],
    ],
  },
];

/** Parte do objeto onde o reflexo passa, quando não é o contorno inteiro. */
export const LIBRARY_GLOSS: Record<string, LibraryPoint[]> = {
  globe: ellipse(452, 1045, 55, 55),
  quill: [
    [2497, 960],
    [2496, 940],
    [2502, 920],
    [2515, 894],
    [2527, 879],
    [2541, 873],
    [2555, 867],
    [2556, 880],
    [2542, 894],
    [2532, 916],
    [2519, 936],
    [2504, 958],
  ],
};

/** Pontos de destaque dentro de alguns objetos (brilhos, olhos, rosa dos ventos...). */
export const LIBRARY_SPARKS: Record<string, LibraryPoint[]> = {
  'banner-lion': [
    [174, 128],
    [196, 190],
    [182, 240],
  ],
  'banner-swords': [
    [296, 178],
    [281, 240],
    [312, 208],
  ],
  'banner-star': [
    [2316, 211],
    [2306, 165],
    [2332, 195],
  ],
  'banner-lily': [
    [2433, 100],
    [2420, 160],
    [2452, 140],
  ],
  chest: [
    [628, 1108],
    [606, 1096],
    [651, 1100],
    [634, 1126],
  ],
  quill: [
    [2486, 990],
    [2530, 890],
    [2548, 874],
  ],
  'open-book': [
    [2262, 985],
    [2310, 962],
    [2356, 978],
    [2398, 996],
  ],
};

/** Baú aberto: a área clicável cresce com a tampa, e os brilhos passam para o tesouro. */
export const CHEST_OPEN_SHAPE: LibraryPoint[] = [
  [484, 1028],
  [486, 1010],
  [495, 994],
  [510, 984],
  [528, 980],
  [572, 975],
  [580, 969],
  [612, 968],
  [631, 968],
  [648, 975],
  [647, 985],
  [640, 1003],
  [633, 1025],
  [621, 1057],
  [620, 1071],
  [671, 1085],
  [675, 1092],
  [674, 1102],
  [676, 1129],
  [676, 1151],
  [660, 1157],
  [576, 1182],
  [562, 1178],
  [561, 1161],
  [543, 1155],
  [510, 1146],
  [510, 1098],
  [500, 1089],
  [490, 1070],
  [485, 1049],
];
export const CHEST_TREASURE: LibraryPoint[] = [
  [562, 1090],
  [586, 1078],
  [609, 1089],
  [636, 1079],
  [574, 1100],
];

/** Rota pontilhada do mapa: sai da rosa dos ventos e passa pelos continentes. */
export const MAP_COMPASS: LibraryPoint = [2346, 758];
export const MAP_ROUTE: LibraryPoint[] = [
  [2346, 742],
  [2361, 683],
  [2392, 668],
  [2413, 718],
  [2441, 666],
  [2485, 722],
];

export const SKULL_EYES: { at: LibraryPoint; r: number }[] = [
  { at: [2361, 354], r: 7 },
  { at: [2383, 343], r: 10 },
];

/** Dobradiça da tampa do baú, onde a luz escapa. */
export const CHEST_SEAM: LibraryPoint[] = [
  [517, 1099],
  [545, 1108],
  [576, 1112],
  [624, 1103],
  [670, 1091],
];

/** Líquido do frasco e fio de areia da ampulheta. */
export const FLASK_LIQUID: LibraryBox = { x: 233, y: 378, w: 42, h: 24 };
export const SAND_STREAM: LibraryBox = { x: 312, y: 392, w: 4, h: 24 };

const round = (v: number) => +v.toFixed(4);

export function shapeBox(shape: LibraryPoint[], pad = 0): LibraryBox {
  const xs = shape.map(([x]) => x);
  const ys = shape.map(([, y]) => y);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}

/** Posição de uma caixa da arte dentro de outra (por padrão, o palco inteiro), em %. */
export function boxStyle(
  box: LibraryBox,
  parent: LibraryBox = { x: 0, y: 0, ...LIBRARY_IMAGE },
): Record<string, string> {
  return {
    left: `${round(((box.x - parent.x) / parent.w) * 100)}%`,
    top: `${round(((box.y - parent.y) / parent.h) * 100)}%`,
    width: `${round((box.w / parent.w) * 100)}%`,
    height: `${round((box.h / parent.h) * 100)}%`,
  };
}

export function pointStyle([x, y]: LibraryPoint, parent: LibraryBox): Record<string, string> {
  return {
    left: `${round(((x - parent.x) / parent.w) * 100)}%`,
    top: `${round(((y - parent.y) / parent.h) * 100)}%`,
  };
}

export function shapeClip(shape: LibraryPoint[], box: LibraryBox): string {
  const points = shape.map(
    ([x, y]) => `${round(((x - box.x) / box.w) * 100)}% ${round(((y - box.y) / box.h) * 100)}%`,
  );
  return `polygon(${points.join(', ')})`;
}

/** Cópia do trecho da arte que fica sob a caixa (para levantar um bilhete, por exemplo). */
export function artSlice(box: LibraryBox): Record<string, string> {
  const { w, h } = LIBRARY_IMAGE;
  return {
    backgroundImage: "url('/imagens/Projects-expandido.webp')",
    backgroundSize: `${round((w / box.w) * 100)}% ${round((h / box.h) * 100)}%`,
    backgroundPosition: `${round((box.x / (w - box.w)) * 100)}% ${round((box.y / (h - box.h)) * 100)}%`,
  };
}

/** Pontos igualmente espaçados ao longo de uma linha quebrada (os pingos da rota do mapa). */
export function dotsAlong(line: LibraryPoint[], spacing: number): LibraryPoint[] {
  const dots: LibraryPoint[] = [];
  let carry = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    let d = carry;
    for (; d <= length; d += spacing) {
      dots.push([ax + ((bx - ax) * d) / length, ay + ((by - ay) * d) / length]);
    }
    carry = d - length;
  }
  return dots;
}

export const spriteUrl = (name: string) => `/imagens/library/${name}.webp`;
