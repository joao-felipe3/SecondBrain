import { defineStore } from 'pinia';
import {
  baselineKg,
  energiaNow,
  energyWeek,
  latestEnergy,
  exerciseMinutes7d,
  heroBodyParams,
  massaFrom,
  weightAvg7d,
  type EnergyDay,
  type EnergySource,
  type HeroBodyParams,
  type WellbeingEntry,
  type WellbeingKind,
  type WellbeingSettings,
} from '~/features/hero/composables/useWellbeing';

/**
 * Registros de bem-estar (peso, exercício, energia) que mexem no corpo do herói.
 *
 * PRIVACIDADE: ficam só no localStorage deste navegador. O backend não tem login (`:userId` na rota), então
 * dados de saúde não são enviados ao servidor. `clearAll()` apaga tudo.
 */
export const WELLBEING_ENTRIES_KEY = 'secondbrain:wellbeing:entries';
export const WELLBEING_SETTINGS_KEY = 'secondbrain:wellbeing:settings';

/** registros mais velhos que isso saem (a conta só olha 7 dias; a primeira pesagem fica como base) */
const KEEP_DAYS = 120;

const readJson = <T>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, value: unknown) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sem localStorage: só não sobrevive ao recarregar
  }
};

const KINDS: readonly WellbeingKind[] = ['weight', 'exercise', 'energy'];
const isEntry = (e: unknown): e is WellbeingEntry =>
  !!e &&
  typeof e === 'object' &&
  typeof (e as WellbeingEntry).id === 'string' &&
  Number.isFinite((e as WellbeingEntry).at) &&
  KINDS.includes((e as WellbeingEntry).kind) &&
  Number.isFinite((e as WellbeingEntry).value);

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export interface WellbeingInput {
  /** kg (opcional) */
  weightKg?: number | null;
  exerciseMinutes?: number | null;
  activity?: string | null;
  /** 0..100 (opcional) */
  energy?: number | null;
  /** de onde veio a energia; sem isso vale `manual` */
  energySource?: EnergySource;
}

export const useWellbeingStore = defineStore('wellbeing', {
  state: () => ({
    entries: [] as WellbeingEntry[],
    settings: { bodyFollowsLogs: false } as WellbeingSettings,
    loaded: false,
    /** relógio das contas (energia volta ao neutro com o tempo); `touch()` atualiza */
    now: Date.now(),
  }),

  getters: {
    baseline: (s): number | null => baselineKg(s.entries, s.settings),
    weightAvg: (s): number | null => weightAvg7d(s.entries, s.now),
    latestWeight: (s): number | null =>
      [...s.entries]
        .filter((e) => e.kind === 'weight')
        .sort((a, b) => a.at - b.at)
        .pop()?.value ?? null,
    exercise7d: (s): number => exerciseMinutes7d(s.entries, s.now),
    energia: (s): number => energiaNow(s.entries, s.now),
    /** o último registro de energia (valor, hora e origem) */
    lastEnergy: (s): WellbeingEntry | null => latestEnergy(s.entries, s.now),
    /** a energia dos últimos 7 dias, um ponto por dia */
    energyWeek: (s): EnergyDay[] => energyWeek(s.entries, s.now),
    /** corpo pesado (0..1); 0 enquanto o jogador não ligar "corpo segue meus registros" */
    massa(): number {
      return this.settings.bodyFollowsLogs ? massaFrom(this.weightAvg, this.baseline) : 0;
    },
    bodyParams(): HeroBodyParams {
      return heroBodyParams(this.massa, this.energia);
    },
  },

  actions: {
    load() {
      if (this.loaded) return;
      const raw = readJson<unknown[]>(WELLBEING_ENTRIES_KEY, []);
      this.entries = Array.isArray(raw) ? raw.filter(isEntry) : [];
      const st = readJson<Partial<WellbeingSettings>>(WELLBEING_SETTINGS_KEY, {});
      this.settings = {
        bodyFollowsLogs: st.bodyFollowsLogs === true,
        ...(typeof st.baselineKg === 'number' && st.baselineKg > 0 ? { baselineKg: st.baselineKg } : {}),
      };
      this.loaded = true;
      this.touch();
    },

    touch(now = Date.now()) {
      this.now = now;
    },

    /** Um registro do dia: cada campo preenchido vira uma entrada. Devolve quantas entraram. */
    log(input: WellbeingInput, at = Date.now()): number {
      this.load();
      const add: WellbeingEntry[] = [];
      const w = Number(input.weightKg);
      if (input.weightKg != null && Number.isFinite(w) && w >= 20 && w <= 400)
        add.push({ id: newId(), at, kind: 'weight', value: Math.round(w * 10) / 10 });
      const min = Number(input.exerciseMinutes);
      if (input.exerciseMinutes != null && Number.isFinite(min) && min > 0 && min <= 1440)
        add.push({
          id: newId(),
          at,
          kind: 'exercise',
          value: Math.round(min),
          ...(input.activity?.trim() ? { activity: input.activity.trim().slice(0, 60) } : {}),
        });
      const en = Number(input.energy);
      if (input.energy != null && Number.isFinite(en))
        add.push({
          id: newId(),
          at,
          kind: 'energy',
          value: Math.min(100, Math.max(0, Math.round(en))),
          source: input.energySource ?? 'manual',
        });
      if (!add.length) return 0;
      this.entries = this.prune([...this.entries, ...add], at);
      this.persist();
      this.touch(at);
      return add.length;
    },

    remove(id: string) {
      this.entries = this.entries.filter((e) => e.id !== id);
      this.persist();
    },

    setBodyFollowsLogs(on: boolean) {
      this.load();
      this.settings = { ...this.settings, bodyFollowsLogs: on };
      this.persist();
    },

    setBaselineKg(kg: number | null) {
      this.load();
      const { baselineKg: _drop, ...rest } = this.settings;
      this.settings = kg && kg > 0 ? { ...rest, baselineKg: Math.round(kg * 10) / 10 } : rest;
      this.persist();
    },

    /** Apaga todos os registros e preferências deste navegador. */
    clearAll() {
      this.entries = [];
      this.settings = { bodyFollowsLogs: false };
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(WELLBEING_ENTRIES_KEY);
          window.localStorage.removeItem(WELLBEING_SETTINGS_KEY);
        } catch {
          /* nada a apagar */
        }
      }
    },

    persist() {
      writeJson(WELLBEING_ENTRIES_KEY, this.entries);
      writeJson(WELLBEING_SETTINGS_KEY, this.settings);
    },

    /** tira o que é velho demais, mas mantém a primeira pesagem (é a base quando não há base configurada) */
    prune(entries: WellbeingEntry[], now: number): WellbeingEntry[] {
      const sorted = [...entries].sort((a, b) => a.at - b.at);
      const firstWeight = sorted.find((e) => e.kind === 'weight');
      const cutoff = now - KEEP_DAYS * 24 * 60 * 60 * 1000;
      return sorted.filter((e) => e.at >= cutoff || e === firstWeight);
    },
  },
});
