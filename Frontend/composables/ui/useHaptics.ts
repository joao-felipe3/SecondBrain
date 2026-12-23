// Vibração curta no celular (Fase 17, item 4). O iPhone não oferece isso a sites e o computador não vibra: nesses casos
// nada acontece. O navegador também ignora o pedido com a tela apagada ou o app em segundo plano.
import { ref } from 'vue';
import { readDeviceFlag, saveDeviceFlag } from './deviceFlag';

const VIBRATION_KEY = 'guild-vibration';
const PATTERNS = {
  /** uma missão cumprida: um toque, como o selo batendo */
  stamp: [35],
  /** o foco chegou ao fim: dois toques, como as duas badaladas */
  bell: [70, 110, 70],
} as const;

export const vibrationOn = ref(readDeviceFlag(VIBRATION_KEY, true));

export const canVibrate = () =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function vibrate(kind: keyof typeof PATTERNS) {
  if (vibrationOn.value && canVibrate()) navigator.vibrate([...PATTERNS[kind]]);
}

export function toggleVibration() {
  vibrationOn.value = !vibrationOn.value;
  saveDeviceFlag(VIBRATION_KEY, vibrationOn.value);
  vibrate('stamp'); // ao ligar, a pessoa sente como é
}
