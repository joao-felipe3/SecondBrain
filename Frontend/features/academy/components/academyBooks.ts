/** Geometria dos tomos pintados nas estantes da Academia (coordenadas da arte, 2000 × 1125). */

export const BOOK_COLORS = [
  '#8a3a26',
  '#33566a',
  '#4a5e34',
  '#62385e',
  '#2f504a',
  '#723036',
  '#85602a',
  '#5e4c28',
] as const;

export interface BookSlot {
  x: number;
  /** altura da tábua em `x0` e em `x1`: a base do livro acompanha a perspectiva da prateleira */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
  /** fatia da capa à mostra no primeiro tomo de cada fileira */
  side: number;
  /** corte das páginas visível (prateleiras abaixo da linha dos olhos) */
  top: boolean;
}

export interface Filler {
  slot: BookSlot;
  color: string;
  lean?: number;
}

export interface Lying {
  x: number;
  y: number;
  w: number;
  color: string;
}

interface Shelf {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const RIGHT_UPPER: Shelf = { x0: 497, y0: 686, x1: 634, y1: 689 };
const RIGHT_LOWER: Shelf = { x0: 497, y0: 815, x1: 634, y1: 808 };
const LEFT_UPPER: Shelf = { x0: 210, y0: 668, x1: 364, y1: 678 };
const LEFT_LOWER: Shelf = { x0: 207, y0: 836, x1: 362, y1: 826 };
const LEFT_BOTTOM: Shelf = { x0: 205, y0: 917, x1: 361, y1: 901 };

function row(shelf: Shelf, start: number, sizes: Array<[number, number]>, side: number, top: boolean) {
  let x = start;
  return sizes.map(([w, h], index): BookSlot => {
    const slot = { ...shelf, x, w, h, side: index === 0 ? side : 0, top };
    x += w + 1;
    return slot;
  });
}

/** Onde as trilhas ficam na sala: primeiro a estante que aparece inteira, depois a da esquerda. */
export const ROOM_SLOTS: readonly BookSlot[] = [
  ...row(
    RIGHT_UPPER,
    507,
    [
      [27, 108],
      [24, 99],
      [25, 104],
    ],
    8,
    false,
  ),
  ...row(
    RIGHT_LOWER,
    507,
    [
      [23, 96],
      [22, 90],
    ],
    8,
    true,
  ),
  ...row(
    LEFT_UPPER,
    248,
    [
      [24, 104],
      [26, 112],
      [23, 98],
    ],
    7,
    false,
  ),
];

function plain(
  shelf: Shelf,
  x: number,
  w: number,
  h: number,
  color: string,
  top: boolean,
  lean = 0,
): Filler {
  return { slot: { ...shelf, x, w, h, side: 0, top }, color, lean };
}

/** Livros sem título: só habitam a estante. */
export const ROOM_FILLERS: readonly Filler[] = [
  plain(RIGHT_UPPER, 592, 15, 90, '#5c3320', false, -13),
  plain(LEFT_UPPER, 327, 14, 84, '#4a3a22', false),
  plain(LEFT_UPPER, 342, 15, 90, '#38443c', false),
  plain(LEFT_LOWER, 314, 17, 94, '#6b4a26', true),
  plain(LEFT_LOWER, 332, 18, 88, '#54262a', true),
  plain(LEFT_BOTTOM, 246, 17, 52, '#6b4a26', true),
  plain(LEFT_BOTTOM, 264, 16, 56, '#54262a', true),
  plain(LEFT_BOTTOM, 281, 18, 48, '#2f3a4a', true),
];

/** Pilhas deitadas. */
export const ROOM_STACKS: readonly Lying[][] = [
  [
    { x: 562, y: 810, w: 52, color: '#38443c' },
    { x: 565, y: 797, w: 46, color: '#5c3320' },
    { x: 568, y: 784, w: 40, color: '#54262a' },
  ],
  [
    { x: 248, y: 832, w: 56, color: '#54262a' },
    { x: 251, y: 819, w: 50, color: '#4a3a22' },
    { x: 254, y: 806, w: 44, color: '#2f3a4a' },
    { x: 257, y: 793, w: 38, color: '#5c3320' },
  ],
];

/** Prateleira única do celular: tomos lado a lado, todos na mesma tábua. */
export function phoneSlots(count: number, base: number, height: number): BookSlot[] {
  const sizes = [1, 0.9, 0.95, 0.86, 0.93];
  const widths = [38, 34, 35, 32, 34];
  let x = 18;
  return Array.from({ length: count }, (_, i) => {
    const w = widths[i % widths.length]!;
    const slot = {
      x,
      x0: 0,
      y0: base,
      x1: 1,
      y1: base,
      w,
      h: height * sizes[i % sizes.length]!,
      side: i === 0 ? 7 : 0,
      top: true,
    };
    x += w + 2;
    return slot;
  });
}

export function shelfY(slot: BookSlot, x: number): number {
  return slot.y0 + ((slot.y1 - slot.y0) * (x - slot.x0)) / (slot.x1 - slot.x0);
}

/** A cor acompanha a trilha (e não a posição), para o tomo ser reconhecido depois. */
export function trackColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return BOOK_COLORS[hash % BOOK_COLORS.length]!;
}

/** Título que cabe na lombada; o nome completo fica no rótulo do botão. */
export function spineTitle(title: string): string {
  const clean = title.trim();
  if (clean.length <= 13) return clean;
  const first = clean.split(/\s+/)[0]!;
  return first.length >= 4 && first.length <= 13 ? first : `${clean.slice(0, 12)}…`;
}
