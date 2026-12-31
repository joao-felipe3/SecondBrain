// A ponte com o Guardião do app Android (ADR-045).

export interface PhoneGuardianStatus {
  usage: boolean;
  overlay: boolean;
  /** A permissão de Acessibilidade, opcional, para cobrir sites no Chrome. */
  sites?: boolean;
  on: boolean;
  /** O servidor não aceita mais a credencial deste aparelho. */
  needsLogin: boolean;
  deviceId?: string | null;
  /** Há um contrato de foco valendo. */
  contract?: boolean;
  /** O herói flutuante durante o foco. Ausente num APK antigo. */
  hero?: boolean;
}

export interface PhoneGuardian {
  status(): Promise<PhoneGuardianStatus>;
  ask(options: { permission: 'usage' | 'overlay' | 'sites' }): Promise<void>;
  start(options: { userId: string; token?: string; deviceId?: string }): Promise<void>;
  stop(): Promise<void>;
  hero(options: { on: boolean }): Promise<void>;
}

/** `undefined` fora do app Android. */
export const phoneGuardian = (): PhoneGuardian | undefined =>
  (globalThis as { Capacitor?: { Plugins?: { Guardian?: PhoneGuardian } } }).Capacitor?.Plugins
    ?.Guardian;
