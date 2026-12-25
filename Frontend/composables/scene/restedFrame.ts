/** Descanso entre quadros de quem desenha a 30 por segundo: termina antes do quadro de tela em que ele volta. */
export const FRAME_REST_MS = 21;

/**
 * Pede o próximo quadro só depois de um descanso. `requestAnimationFrame` direto acorda a página 60 vezes por segundo
 * mesmo quando metade das vezes não há o que desenhar. Devolve a função que cancela.
 */
export function restedFrame(callback: FrameRequestCallback, restMs = FRAME_REST_MS): () => void {
  let frame = 0;
  const timer = setTimeout(() => {
    frame = requestAnimationFrame(callback);
  }, restMs);
  return () => {
    clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
  };
}
