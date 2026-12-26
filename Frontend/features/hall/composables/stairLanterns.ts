/**
 * Contas dos lampiões pendurados no corrimão da escada em caracol: quando cada um acende e como balança.
 * Posições em px da arte de 5056×3392; o ponto é o gancho, no meio do corrimão (o quinto fica preso na coluna).
 */
export const LANTERNS = [
  { x: 4480, y: 2222 },
  { x: 4320, y: 2118 },
  { x: 4165, y: 2003 },
  { x: 4178, y: 1684 },
  { x: 4284, y: 1392 },
  { x: 4550, y: 1057 },
  { x: 4410, y: 947 },
  { x: 4260, y: 855 },
  { x: 4100, y: 734 },
] as const;

/** Quanto da subida cada lampião leva para pegar fogo, em "lampiões": acima de 1, o seguinte começa antes do fim. */
const OVERLAP = 1.4;

/** Chama do lampião `i` (0 apagado, 1 aceso) com a subida em `progress`: acende de baixo para cima. */
export function litAt(i: number, progress: number): number {
  const lit = (progress * (LANTERNS.length - 1 + OVERLAP) - i) / OVERLAP;
  return Math.min(Math.max(lit, 0), 1);
}

export interface Swing {
  /** graus, e graus por segundo */
  angle: number;
  speed: number;
}

/** Empurrão de quem passa ao lado ao acender (graus por segundo). */
export const PUSH = 62;
/** Um balanço completo leva cerca de 1,1 s e some em uns 3 s. */
const PULL = 33;
const DRAG = 1.5;

/** Um passo do pêndulo; `breeze` é a aceleração de uma brisa leve, que mantém o balanço vivo. */
export function swingStep({ angle, speed }: Swing, seconds: number, breeze = 0): Swing {
  const next = speed + (breeze - PULL * angle - DRAG * speed) * seconds;
  return { angle: angle + next * seconds, speed: next };
}

export const isResting = ({ angle, speed }: Swing) => Math.abs(angle) < 0.05 && Math.abs(speed) < 0.2;
