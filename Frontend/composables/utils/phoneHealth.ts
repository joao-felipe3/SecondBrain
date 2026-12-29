// Sono e passos lidos pelo app Android (ADR-049). Ao servidor vai só o sono; os passos ficam no celular.
import { ref } from 'vue';
import { readDeviceFlag, saveDeviceFlag } from '../ui/deviceFlag';
import { useApiFetch } from '../useApiFetch';
import { scheduleCharacterRefresh } from '../useCharacter';

export interface PhoneHealthStatus {
  /** O Android deste celular tem o Health Connect (14 ou mais novo). */
  available: boolean;
  on: boolean;
}

export interface PhoneHealthReading {
  sleep: { minutes: number; endedAt: string } | null;
  steps: number | null;
}

export interface PhoneHealth {
  status(): Promise<PhoneHealthStatus>;
  enable(): Promise<PhoneHealthStatus>;
  disable(): Promise<PhoneHealthStatus>;
  read(): Promise<PhoneHealthReading>;
}

/** `undefined` fora do app Android. */
export const phoneHealth = (): PhoneHealth | undefined =>
  (globalThis as { Capacitor?: { Plugins?: { Health?: PhoneHealth } } }).Capacitor?.Plugins?.Health;

export type PhoneMetric = keyof PhoneHealthReading;

const flag = (metric: PhoneMetric) => `sb-health-${metric}`;

/** Quais medidas o app usa neste celular. A que fica de fora não é mostrada nem enviada. */
export const usesMetric = (metric: PhoneMetric): boolean => readDeviceFlag(flag(metric), true);

export const chooseMetric = (metric: PhoneMetric, on: boolean) => saveDeviceFlag(flag(metric), on);

const reading = ref<PhoneHealthReading | null>(null);
let sent = '';

/** Lê o celular e conta ao servidor o sono de hoje, uma vez por medida. */
async function sync(): Promise<void> {
  const health = phoneHealth();
  if (!health) return;
  try {
    const read = await health.read();
    const sleep = usesMetric('sleep') ? read.sleep : null;
    reading.value = { sleep, steps: usesMetric('steps') ? read.steps : null };
    const key = sleep ? `${sleep.endedAt}:${sleep.minutes}` : '';
    if (!sleep || key === sent) return;
    await useApiFetch().post('/durability/measured-sleep', sleep);
    sent = key;
    scheduleCharacterRefresh();
  } catch {
    // sem rede ou sem leitura, o check-in continua à mão
  }
}

/** Depois de apagar no servidor, a medida de hoje volta a contar como não enviada. */
export function forgetSent() {
  sent = '';
}

export const usePhoneHealth = () => ({ reading, sync });

/** "Pela pulseira: 6 h 40 de sono e 2.989 passos hoje." Vazio sem nada medido. */
export function measuredNote(value: PhoneHealthReading | null): string {
  const parts: string[] = [];
  if (value?.sleep) {
    const minutes = String(value.sleep.minutes % 60).padStart(2, '0');
    parts.push(`${Math.floor(value.sleep.minutes / 60)} h ${minutes} de sono`);
  }
  if (value?.steps) parts.push(`${value.steps.toLocaleString('pt-BR')} passos hoje`);
  return parts.length ? `Pela pulseira: ${parts.join(' e ')}.` : '';
}

/** Volta ao estado inicial (usado nos testes). */
export function resetPhoneHealth() {
  reading.value = null;
  sent = '';
}
