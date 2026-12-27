// O que este navegador e o servidor sabem um do outro sobre o cronômetro (Fase 17, itens 16 e 30). Com os avisos
// ligados, o servidor avisa o fim do foco e da pausa quando a página está fechada ou parada, e a tela não o repete.
import { shallowRef } from 'vue';
import { newLocalId } from '~/composables/offline/outbox';
import type { PomodoroKind } from '~/composables/utils/pomodoroMachine';

export const DEVICE_KEY = 'secondbrain:pomodoro:device';

/** Com a página acordada o fim é percebido em um ou dois segundos. Passou disto, ela estava parada ou fechada. */
const LATE_MS = 20_000;
const JUST_SHOWN_MS = 10_000;

export interface DeviceNote {
  /** Chave sorteada deste navegador. As abas dele dividem o mesmo cronômetro. */
  key: string;
  /** O servidor sabe do cronômetro que está correndo aqui. */
  announced: boolean;
  /** Os avisos do servidor chegam neste aparelho. */
  receives: boolean;
}

/** O tempo acabou com a página acordada. `seen`: a pessoa já viu o aviso neste aparelho. */
export interface Ending {
  kind: PomodoroKind;
  at: number;
  seen: boolean;
}

export const ending = shallowRef<Ending | null>(null);
let pushShownAt = 0;

export function readDevice(): DeviceNote {
  const fresh = { key: newLocalId(), announced: false, receives: false };
  try {
    return { ...fresh, ...JSON.parse(window.localStorage.getItem(DEVICE_KEY) ?? '{}') };
  } catch {
    return fresh;
  }
}

export function saveDevice(note: DeviceNote): void {
  try {
    window.localStorage.setItem(DEVICE_KEY, JSON.stringify(note));
  } catch {
    // sem localStorage: vale enquanto a página estiver aberta
  }
}

/** O service worker acabou de mostrar, neste aparelho, o aviso do servidor. */
export function pushWasShown(): void {
  pushShownAt = Date.now();
}

/** Quem já contou este fim neste aparelho: ninguém, o servidor agora mesmo, ou o servidor há mais tempo. */
export function toldByServer(endsAt: number, now: number): 'no' | 'now' | 'before' {
  const justShown = now - pushShownAt < JUST_SHOWN_MS;
  if (now - endsAt < LATE_MS) return justShown ? 'now' : 'no';
  // numa página que estava parada, o recado do service worker só chega quando ela acorda
  const { announced, receives } = readDevice();
  return justShown || (announced && receives) ? 'before' : 'no';
}

/** Volta ao começo (usado nos testes). */
export function resetRunningSession(): void {
  ending.value = null;
  pushShownAt = 0;
}
