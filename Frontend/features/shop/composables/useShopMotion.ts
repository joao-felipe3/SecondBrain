// Movimentos dos objetos do balcão da Taverna: funções puras do tempo (s desde o clique), para os componentes
// só aplicarem o resultado a cada quadro e os testes conferirem a física sem navegador.

/** Oscilação amortecida: começa em 0, vai para o lado de `amp` e volta cada vez menos até parar. */
export function dampedSwing(t: number, amp: number, freq: number, decay: number): number {
  if (t <= 0) return 0;
  return amp * Math.exp(-decay * t) * Math.sin(2 * Math.PI * freq * t);
}

/** Balança: quanto dura o vai e vem do clique e como ele é. */
export const SCALE_TIP = { seconds: 2.6, amp: 7, freq: 1.1, decay: 1.7 } as const;

export interface ScalePose {
  /** giro do braço em graus (positivo = horário: o prato direito desce) */
  beam: number;
  /** quanto cada prato desce (px da arte; negativo sobe) */
  left: number;
  right: number;
}

/**
 * Pose da balança no instante `t`. Os pratos acompanham a ponta do braço, que gira no pino: um ponto a `dx` px do
 * pino desce `dx · sen(ângulo)`. Eles não giram (ficam na vertical, pendurados).
 */
export function scalePose(t: number, leftArm: number, rightArm: number): ScalePose {
  if (t >= SCALE_TIP.seconds) return { beam: 0, left: 0, right: 0 };
  const beam = dampedSwing(t, SCALE_TIP.amp, SCALE_TIP.freq, SCALE_TIP.decay);
  const s = Math.sin((beam * Math.PI) / 180);
  return { beam, left: -leftArm * s, right: rightArm * s };
}

/** Leve balanço do braço com o mouse em cima (o objeto "respira": é clicável). */
export function scaleIdle(t: number): number {
  return 1.2 * Math.sin(2 * Math.PI * 0.9 * t);
}
