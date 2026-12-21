/**
 * Mapa de Destinos da Floresta (só no /hero-lab por enquanto). Decisões, marcas e pistas vêm de
 * `Project/roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-FLORESTA.md`.
 */

/** a ordem das colunas de `selos.webp`, a mesma de `SEALS` em `scripts/action-sprites/destiny_seals.py` */
export const SEAL_ORDER = [
  'tome',
  'luz-guardada',
  'fiapo',
  'goblin-fugiu',
  'segredo-grolm',
  'frieza',
  'verdade-bram',
  'bram-poupado',
  'nara',
  'sino',
  'badalo-levado',
  'grolm-livre',
  'grolm-preso',
  'nome-lio',
] as const;
export type ForestMark = (typeof SEAL_ORDER)[number];

export interface DestinyPath {
  mark: string;
  /** o que aconteceu, quando você passou por aqui */
  label: string;
  /** a pista sem spoiler, quando não passou; sem pista no roteiro, fica só a silhueta */
  hint?: string;
  /** a pista só vale se outro caminho da mesma decisão foi tomado */
  hintNeedsRival?: boolean;
}
export interface DestinyStep {
  title: string;
  paths: DestinyPath[];
  /** o que houve quando a decisão não deixou marca */
  unmarked?: string;
}

export const FOREST_DESTINY: DestinyStep[] = [
  {
    title: 'O batedor ferido',
    paths: [
      {
        mark: 'tome',
        label: 'Você tratou a perna de Tomé',
        hint: 'Um caminho em que Tomé mostrava a vala.',
      },
      { mark: 'luz-guardada', label: 'Você guardou as ervas para a luz' },
    ],
    unmarked: 'Brasa seguiu em frente',
  },
  {
    title: 'O goblin na armadilha',
    paths: [
      { mark: 'fiapo', label: 'Você soltou o goblin' },
      { mark: 'goblin-fugiu', label: 'O goblin fugiu com uma erva' },
      {
        mark: 'segredo-grolm',
        label: 'O goblin falou do pano vermelho',
        hint: 'Um caminho em que o goblin falava do pano vermelho.',
      },
      { mark: 'frieza', label: 'Você deixou o goblin preso' },
    ],
    unmarked: 'Brasa roeu a corda',
  },
  {
    title: 'Bram e a ponte',
    paths: [
      {
        mark: 'verdade-bram',
        label: 'Você contou a verdade, e Bram soltou a ponte',
        hint: 'Um caminho em que Bram soltava a ponte.',
        // quando Brasa decide, Bram também solta a ponte
        hintNeedsRival: true,
      },
      { mark: 'bram-poupado', label: 'Você poupou Bram' },
    ],
    unmarked: 'Bram entendeu sozinho e soltou a ponte',
  },
  {
    title: 'A Árvore dos Nomes',
    paths: [
      {
        mark: 'nome-lio',
        label: 'Você achou o nome riscado',
        hint: 'Algo que só a luz encontrava, perto da ponte.',
      },
    ],
  },
  {
    title: 'A voz ou o sino',
    paths: [
      { mark: 'nara', label: 'Você encontrou Nara', hint: 'Um caminho com duas cadeiras acesas.' },
      {
        mark: 'sino',
        label: 'Você foi direto ao sino',
        hint: 'Um caminho em que Orvalho acordava com o sino.',
      },
    ],
    unmarked: 'A voz se perdeu no escuro',
  },
  {
    title: 'Grolm',
    paths: [
      { mark: 'grolm-livre', label: 'Você libertou Grolm' },
      { mark: 'grolm-preso', label: 'Grolm foi entregue à vila' },
      { mark: 'badalo-levado', label: 'Grolm fugiu com o badalo' },
    ],
    unmarked: 'Grolm não se rendeu',
  },
];

/** os cinco degraus do laço, sem número na tela (AV27) */
export const BOND_NAMES = ['Distante', 'Cauteloso', 'Próximo', 'Leal', 'Inseparável'] as const;

export interface DestinyRun {
  marks: ForestMark[];
  bonds: { bram: number; nara?: number };
}

/** campanhas de mentira da bancada; as combinações seguem as regras do chefe no roteiro */
export const SAMPLE_RUNS: Record<string, DestinyRun> = {
  'Duas cadeiras': {
    marks: ['tome', 'segredo-grolm', 'verdade-bram', 'nome-lio', 'nara', 'grolm-livre'],
    bonds: { bram: 4, nara: 2 },
  },
  'Orvalho acorda': {
    marks: ['luz-guardada', 'fiapo', 'bram-poupado', 'sino', 'grolm-preso'],
    bonds: { bram: 1 },
  },
  'O sino mudo': {
    marks: ['luz-guardada', 'frieza', 'bram-poupado', 'badalo-levado'],
    bonds: { bram: 0 },
  },
  'Só pulou': { marks: ['badalo-levado'], bonds: { bram: 3 } },
};
