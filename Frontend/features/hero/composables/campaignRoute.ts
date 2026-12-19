/** As regiões da campanha e a trilha entre elas, em px de arte de `sprites/map/campanha.webp` (480 × 272). */
type Point = [number, number];

export interface CampaignRegion {
  id: string;
  label: string;
  /** onde a base do marco toca o chão */
  mark: Point;
  /** o caminho desde a região anterior; o último ponto é onde o herói para, ao lado do marco */
  path: Point[];
}

/** os cruzamentos das estradas que já vêm desenhadas no mapa */
const FORK: Point = [160, 163];
const RIVERSIDE: Point = [258, 150];
const CROSSROADS: Point = [317, 167];

/** na ordem da campanha, que é a ordem das colunas em `marcos.webp` */
export const REGIONS: CampaignRegion[] = [
  { id: 'floresta', label: 'Floresta', mark: [100, 206], path: [[134, 183]] },
  { id: 'minas', label: 'Minas', mark: [112, 112], path: [FORK, [146, 138]] },
  {
    id: 'pantano',
    label: 'Pântano',
    mark: [288, 240],
    path: [FORK, [200, 158], [236, 153], RIVERSIDE, [290, 166], CROSSROADS, [310, 192], [316, 212]],
  },
  {
    id: 'ruinas',
    label: 'Ruínas',
    mark: [300, 114],
    path: [[310, 192], CROSSROADS, [290, 166], RIVERSIDE, [258, 126]],
  },
  {
    id: 'salao',
    label: 'Salão Vazio',
    mark: [424, 108],
    path: [RIVERSIDE, [290, 166], CROSSROADS, [348, 155], [372, 144], [390, 134]],
  },
];

const STEP = 2;
/** um ponto da trilha a cada tantos passos */
const DOT_EVERY = 4;

function buildRoute() {
  const steps: { x: number; y: number }[] = [];
  /** o passo em que o herói para em cada região */
  const stops: number[] = [];
  let [x, y] = REGIONS[0]!.path[0]!;
  steps.push({ x, y });
  for (const region of REGIONS) {
    for (const [nextX, nextY] of region.path) {
      const count = Math.round(Math.hypot(nextX - x, nextY - y) / STEP);
      for (let i = 1; i <= count; i++)
        steps.push({
          x: Math.round(x + ((nextX - x) * i) / count),
          y: Math.round(y + ((nextY - y) * i) / count),
        });
      [x, y] = [nextX, nextY];
    }
    stops.push(steps.length - 1);
  }
  // quem volta pela mesma estrada não pinta outra fila de pontos por cima da primeira
  const dots: { x: number; y: number; step: number }[] = [];
  steps.forEach((point, step) => {
    if (step % DOT_EVERY === 0 && dots.every((d) => Math.hypot(d.x - point.x, d.y - point.y) > 6))
      dots.push({ ...point, step });
  });
  return { steps, stops, dots };
}

export const ROUTE = buildRoute();
