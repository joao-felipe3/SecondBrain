import { defineStore } from 'pinia';
import { useApi } from '~/composables/api/useApi';
import { deliver, isWaiting, type OutboxItem } from '~/composables/offline/outbox';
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
 * Ficam no servidor (Fase 17, item 42), iguais em todo aparelho; o navegador guarda uma cópia para abrir na hora e
 * registrar sem internet. São dados de saúde: nenhuma IA os recebe, e `clearAll()` apaga tudo nos dois lugares.
 */
export const WELLBEING_ENTRIES_KEY = 'secondbrain:wellbeing:entries';
export const WELLBEING_SETTINGS_KEY = 'secondbrain:wellbeing:settings';
/** Este navegador já mandou o que tinha de antes de os registros irem para o servidor. */
export const WELLBEING_SYNCED_KEY = 'secondbrain:wellbeing:synced';
/** Quantos registros vão por pedido. */
const BATCH = 200;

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

const dropCopy = () => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(WELLBEING_ENTRIES_KEY);
    window.localStorage.removeItem(WELLBEING_SETTINGS_KEY);
  } catch {
    // nada a apagar
  }
};

/** O menor e o maior valor de cada registro; fora disso, o servidor recusa. */
const LIMITS: Record<WellbeingKind, [number, number]> = {
  weight: [20, 400],
  exercise: [1, 1440],
  energy: [0, 100],
};
const inLimits = (kind: WellbeingKind, value: number) =>
  !!LIMITS[kind] && value >= LIMITS[kind][0] && value <= LIMITS[kind][1];
const isEntry = (e: unknown): e is WellbeingEntry =>
  !!e &&
  typeof e === 'object' &&
  typeof (e as WellbeingEntry).id === 'string' &&
  Number.isFinite((e as WellbeingEntry).at) &&
  inLimits((e as WellbeingEntry).kind, (e as WellbeingEntry).value);

const readSettings = (raw: unknown): WellbeingSettings => {
  const saved = (raw ?? {}) as Partial<WellbeingSettings>;
  const kg = saved.baselineKg;
  return {
    bodyFollowsLogs: saved.bodyFollowsLogs === true,
    ...(typeof kg === 'number' && kg > 0 ? { baselineKg: kg } : {}),
  };
};

const isOurs = (item: OutboxItem) => item.kind === 'wellbeing';
const isSettings = (item: OutboxItem) => isOurs(item) && item.path.endsWith('/settings');
/** Cresce a cada mudança feita aqui: a resposta de uma leitura mais antiga não pode desfazê-la. */
let edits = 0;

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
      this.settings = readSettings(readJson(WELLBEING_SETTINGS_KEY, {}));
      this.loaded = true;
      this.touch();
      void this.sync();
    },

    /** Aviso de outro aparelho: só interessa se os registros já estão na tela. */
    async syncIfLoaded() {
      if (this.loaded) await this.sync();
    },

    /** Troca a cópia daqui pelo que está no servidor. Sem servidor, ou com algo ainda por enviar, nada muda. */
    async sync() {
      if (await isWaiting(isOurs)) return;
      const before = edits;
      const { data, error } = await useApi('/wellbeing').get<{
        entries: unknown[];
        settings?: unknown;
      }>();
      if (error || !Array.isArray(data?.entries) || edits !== before) return;

      const entries = data.entries.filter(isEntry);
      // na primeira vez sobe o que foi registrado antes de haver servidor; depois, o que não está lá foi apagado
      const firstTime = !readJson(WELLBEING_SYNCED_KEY, false);
      writeJson(WELLBEING_SYNCED_KEY, true);
      const known = new Set(entries.map((entry) => entry.id));
      const onlyHere = firstTime ? this.entries.filter((entry) => !known.has(entry.id)) : [];
      this.entries = this.prune([...entries, ...onlyHere], Date.now());
      const { bodyFollowsLogs, baselineKg: ownBase } = this.settings;
      const keepsOwnSettings = firstTime && !data.settings && (bodyFollowsLogs || !!ownBase);
      if (!keepsOwnSettings) this.settings = readSettings(data.settings);
      this.persist();
      this.touch();
      if (onlyHere.length) this.sendEntries(onlyHere);
      if (keepsOwnSettings) this.sendSettings();
    },

    sendEntries(entries: WellbeingEntry[]) {
      edits += 1;
      for (let i = 0; i < entries.length; i += BATCH) {
        void deliver({
          kind: 'wellbeing',
          method: 'POST',
          path: '/wellbeing/entries',
          body: { entries: entries.slice(i, i + BATCH) },
        });
      }
    },

    sendSettings() {
      edits += 1;
      const { bodyFollowsLogs, baselineKg = null } = this.settings;
      void deliver(
        {
          kind: 'wellbeing',
          method: 'POST',
          path: '/wellbeing/settings',
          body: { bodyFollowsLogs, baselineKg },
        },
        isSettings,
      );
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
      this.sendEntries(add);
      this.touch(at);
      return add.length;
    },

    setBodyFollowsLogs(on: boolean) {
      this.load();
      this.settings = { ...this.settings, bodyFollowsLogs: on };
      this.persist();
      this.sendSettings();
    },

    setBaselineKg(kg: number | null) {
      this.load();
      const { baselineKg: _drop, ...rest } = this.settings;
      this.settings = kg && kg > 0 ? { ...rest, baselineKg: Math.round(kg * 10) / 10 } : rest;
      this.persist();
      this.sendSettings();
    },

    /** Apaga todos os registros e preferências, aqui e no servidor. O que esperava envio nem chega a sair. */
    clearAll() {
      edits += 1;
      this.entries = [];
      this.settings = { bodyFollowsLogs: false };
      dropCopy();
      writeJson(WELLBEING_SYNCED_KEY, true);
      void deliver({ kind: 'wellbeing', method: 'DELETE', path: '/wellbeing', body: {} }, isOurs);
    },

    /** Ao sair do app: tira do navegador a cópia, se o servidor já tem tudo. */
    async forgetCopy() {
      if (readJson(WELLBEING_SYNCED_KEY, false) && !(await isWaiting(isOurs))) dropCopy();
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
