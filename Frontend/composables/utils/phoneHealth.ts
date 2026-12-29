// Sono, passos e batimentos lidos pelo app Android (ADR-049). Ao servidor vai só o sono; o resto fica no celular.
import { ref } from 'vue';
import { readDeviceFlag, saveDeviceFlag } from '../ui/deviceFlag';
import { useApiFetch } from '../useApiFetch';
import { scheduleCharacterRefresh } from '../useCharacter';

export interface PhoneHealthStatus {
  /** O Android deste celular tem o Health Connect (14 ou mais novo). */
  available: boolean;
  on: boolean;
  /** Permissão de batimentos. Ausente num APK que ainda não os lê. */
  heart?: boolean;
}

export interface PhoneHealthReading {
  sleep: { minutes: number; endedAt: string } | null;
  steps: number | null;
  /** `[instante em ms, batimentos por minuto]`, um por minuto, em ordem. */
  heart?: [number, number][];
}

export interface PhoneHealth {
  status(): Promise<PhoneHealthStatus>;
  enable(): Promise<PhoneHealthStatus>;
  disable(): Promise<PhoneHealthStatus>;
  read(): Promise<PhoneHealthReading>;
  /** Passos e batimentos de um intervalo (`from` e `to` em ISO). Ausente num APK que ainda não os lê. */
  between?(range: {
    from: string;
    to: string;
  }): Promise<{ steps: number | null; heart: [number, number][] }>;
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
    reading.value = {
      sleep,
      steps: usesMetric('steps') ? read.steps : null,
      heart: usesMetric('heart') ? (read.heart ?? []) : [],
    };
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

/** O que de fato chegou de batimento hoje: quantas leituras, a última e de quanto em quanto tempo. */
export function heartNote(samples: [number, number][] | undefined): string {
  const last = samples?.at(-1);
  if (!samples || !last) return 'Nenhum batimento chegou hoje.';
  const time = new Date(last[0]).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const gaps = samples
    .slice(1)
    .map(([at], i) => (at - samples[i]![0]) / 60_000)
    .sort((a, b) => a - b);
  // a mediana: uma noite sem a pulseira não estraga o intervalo típico
  const gap = gaps.length ? Math.max(1, Math.round(gaps[Math.floor(gaps.length / 2)]!)) : 0;
  const every = gap ? `, em geral uma a cada ${gap} min` : '';
  const count = `${samples.length} ${samples.length === 1 ? 'leitura' : 'leituras'}`;
  return `Batimentos hoje: ${count}, a última às ${time} (${last[1]} bpm)${every}.`;
}

/** Volta ao estado inicial (usado nos testes). */
export function resetPhoneHealth() {
  reading.value = null;
  sent = '';
}
