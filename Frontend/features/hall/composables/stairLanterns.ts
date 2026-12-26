/**
 * Contas dos lampiões da escada em caracol: quando cada um acende e como balança. Do chão para o alto, em px da arte de
 * 5056×3392: a argola em que ele gira e a chama, impressas por `scripts/hall-stair-lanterns/build_lanterns.py`.
 * - `start`: em que ponto da subida (0 a 1) ele começa a pegar fogo. O primeiro só aparece em janelas largas, por isso o
 *   segundo vem logo atrás: no resto delas o hover pareceria demorar.
 * - `sway`: quanto do balanço ele acompanha. Os que têm vizinho perto, ou a voluta do suporte, se mexem menos.
 */
export const LANTERNS = [
  { x: 4318.2, y: 2242.8, flame: { x: 4308.8, y: 2335.3 }, start: 0, sway: 0.6 },
  { x: 4182.4, y: 2137.6, flame: { x: 4193.2, y: 2227.3 }, start: 0.1, sway: 0.5 },
  { x: 4180.9, y: 1765, flame: { x: 4175.8, y: 1822.6 }, start: 0.4, sway: 0.75 },
  { x: 4152.2, y: 1417.4, flame: { x: 4144.2, y: 1505.1 }, start: 0.7, sway: 0.35 },
] as const;

/** Ferragens e lampiões: ficam à mostra mesmo apagados, então o Saguão só aparece com eles carregados. */
export const STAIR_ART = ['/imagens/Caracol-ferragens.webp', '/imagens/Caracol-lampioes.webp'] as const;

/** Quanto da subida um lampião leva para ficar aceso de vez. */
const CATCH = 0.3;

/** Chama do lampião `i` (0 apagado, 1 aceso) com a subida em `progress`: acende de baixo para cima. */
export function litAt(i: number, progress: number): number {
  const t = Math.min(Math.max((progress - LANTERNS[i]!.start) / CATCH, 0), 1);
  // o pavio pega de uma vez e a luz assenta
  return 1 - (1 - t) ** 2;
}

export interface Swing {
  /** graus, e graus por segundo */
  angle: number;
  speed: number;
}

/** Empurrão de quem passa ao lado ao acender (graus por segundo). */
export const PUSH = 50;
/** Um balanço completo leva cerca de 1,2 s e some em uns 4 s. */
const PULL = 26;
const DRAG = 1.4;

/** Um passo do pêndulo; `breeze` é a aceleração de uma brisa leve, que mantém o balanço vivo. */
export function swingStep({ angle, speed }: Swing, seconds: number, breeze = 0): Swing {
  const next = speed + (breeze - PULL * angle - DRAG * speed) * seconds;
  return { angle: angle + next * seconds, speed: next };
}

export const isResting = ({ angle, speed }: Swing) => Math.abs(angle) < 0.05 && Math.abs(speed) < 0.2;
