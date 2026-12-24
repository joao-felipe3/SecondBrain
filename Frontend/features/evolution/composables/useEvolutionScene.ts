// Geometria da Oficina do Alquimista (/evolution), em px da arte `Evolution-expandido.webp`. A sala cobre a
// janela e só cresce mais nas janelas pequenas; o CSS de EvolutionStage divide a mesma arte em 1344 partes de largura.
import type { LibraryFlame } from '~/composables/scene/useLibraryScene';

export const EVOLUTION_IMAGE = { w: 3840, h: 2160 } as const;
export const EVOLUTION_BG_URL = '/imagens/Evolution-expandido.webp';
/** O recorte da mesa, no topo da tela do celular. */
export const EVOLUTION_DESK_URL = '/imagens/evolution/mesa.webp';

/** Tochas (base no fundo da cesta de ~112 px) e a vela da mesa. */
export const EVOLUTION_FLAMES: LibraryFlame[] = [
  { kind: 'torch', x: 838, top: 540, base: 806 },
  { kind: 'torch', x: 3004, top: 540, base: 806 },
  { kind: 'candle', x: 845, top: 1312, base: 1381 },
];
