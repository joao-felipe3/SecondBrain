import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  animoFrom,
  baselineKg,
  cansacoFrom,
  dayPart,
  ENERGY_LEVELS,
  energiaNow,
  energyLevelOf,
  energyWeek,
  latestEnergy,
  exerciseMinutes7d,
  heroBodyParams,
  massaFrom,
  NEUTRAL_ENERGY,
  weightAvg7d,
  type WellbeingEntry,
} from '~/features/hero/composables/useWellbeing';
import { useWellbeingStore, WELLBEING_ENTRIES_KEY, WELLBEING_SETTINGS_KEY } from '~/stores/wellbeing';
import type { Puppet } from '~/features/hall/composables/puppet';

const H = 60 * 60 * 1000;
const D = 24 * H;
const NOW = Date.UTC(2026, 11, 4, 12);
let n = 0;
const e = (kind: WellbeingEntry['kind'], value: number, ago: number): WellbeingEntry => ({
  id: `e${n++}`,
  at: NOW - ago,
  kind,
  value,
});

describe('bem-estar -> corpo do herói (contas puras)', () => {
  it('base: a configurada, senão a primeira pesagem', () => {
    const entries = [e('weight', 82, 1 * D), e('weight', 80, 30 * D), e('energy', 50, 0)];
    expect(baselineKg(entries, {})).toBe(80);
    expect(baselineKg(entries, { baselineKg: 78 })).toBe(78);
    expect(baselineKg([e('energy', 50, 0)], {})).toBeNull();
  });

  it('média de 7 dias; sem pesagem na semana vale a última', () => {
    expect(
      weightAvg7d([e('weight', 80, 1 * D), e('weight', 84, 3 * D), e('weight', 99, 9 * D)], NOW),
    ).toBe(82);
    expect(weightAvg7d([e('weight', 90, 20 * D), e('weight', 85, 10 * D)], NOW)).toBe(85);
    expect(weightAvg7d([], NOW)).toBeNull();
    expect(weightAvg7d([e('weight', 70, -1 * D)], NOW)).toBeNull(); // futuro não conta
  });

  it('massa: 0 na base ou abaixo, 1 em +10%, metade em +5%', () => {
    expect(massaFrom(80, 80)).toBe(0);
    expect(massaFrom(76, 80)).toBe(0);
    expect(massaFrom(84, 80)).toBeCloseTo(0.5);
    expect(massaFrom(88, 80)).toBe(1);
    expect(massaFrom(120, 80)).toBe(1);
    expect(massaFrom(null, 80)).toBe(0);
    expect(massaFrom(84, null)).toBe(0);
  });

  it('energia: último registro, voltando ao neutro em 12 horas', () => {
    expect(energiaNow([], NOW)).toBe(NEUTRAL_ENERGY);
    expect(energiaNow([e('energy', 20, 0)], NOW)).toBeCloseTo(0.2);
    expect(energiaNow([e('energy', 20, 6 * H)], NOW)).toBeCloseTo(0.4);
    expect(energiaNow([e('energy', 20, 13 * H)], NOW)).toBeCloseTo(NEUTRAL_ENERGY);
    expect(energiaNow([e('energy', 90, 3 * H), e('energy', 20, 1 * H)], NOW)).toBeCloseTo(
      0.2 + 0.4 / 12,
    );
  });

  it('exercício: minutos dos últimos 7 dias', () => {
    expect(
      exerciseMinutes7d(
        [e('exercise', 30, 1 * D), e('exercise', 45, 6 * D), e('exercise', 60, 8 * D)],
        NOW,
      ),
    ).toBe(75);
  });

  it('cansaço e ânimo saem da energia, sem se sobrepor', () => {
    expect(cansacoFrom(0.1)).toBe(1);
    expect(cansacoFrom(0.45)).toBe(0);
    expect(cansacoFrom(0.275)).toBeCloseTo(0.5);
    expect(animoFrom(0.65)).toBe(0);
    expect(animoFrom(0.95)).toBeCloseTo(1);
    expect(animoFrom(1)).toBe(1);
    for (const en of [0, 0.3, 0.5, 0.6, 0.8, 1]) {
      const p = heroBodyParams(0, en);
      expect(p.cansaco > 0 && p.animo > 0).toBe(false);
    }
    expect(heroBodyParams(NEUTRAL_ENERGY, NEUTRAL_ENERGY)).toEqual({
      massa: NEUTRAL_ENERGY,
      cansaco: 0,
      animo: 0,
    });
  });
});

describe('store de bem-estar (cópia no navegador)', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('registra o dia, ignora campos vazios ou absurdos e guarda no localStorage', () => {
    const s = useWellbeingStore();
    expect(s.log({ weightKg: 80, exerciseMinutes: 30, activity: ' corrida ', energy: 35 }, NOW)).toBe(3);
    expect(s.log({ weightKg: 5, exerciseMinutes: 0, energy: null }, NOW)).toBe(0);
    const saved = JSON.parse(localStorage.getItem(WELLBEING_ENTRIES_KEY)!);
    expect(saved).toHaveLength(3);
    expect(saved.find((x: WellbeingEntry) => x.kind === 'exercise').activity).toBe('corrida');
  });

  it('volta do localStorage e descarta lixo', () => {
    localStorage.setItem(
      WELLBEING_ENTRIES_KEY,
      JSON.stringify([{ id: 'a', at: NOW, kind: 'weight', value: 81 }, { id: 'b', kind: 'peso' }, null]),
    );
    localStorage.setItem(
      WELLBEING_SETTINGS_KEY,
      JSON.stringify({ bodyFollowsLogs: true, baselineKg: -3 }),
    );
    const s = useWellbeingStore();
    s.load();
    expect(s.entries).toHaveLength(1);
    expect(s.settings).toEqual({ bodyFollowsLogs: true });
  });

  it('o corpo só segue os registros com a opção ligada', () => {
    const s = useWellbeingStore();
    s.log({ weightKg: 80 }, NOW - 20 * D);
    s.log({ weightKg: 84 }, NOW);
    s.touch(NOW);
    expect(s.massa).toBe(0);
    s.setBodyFollowsLogs(true);
    expect(s.massa).toBeCloseTo(0.5);
    s.setBaselineKg(84);
    expect(s.massa).toBe(0);
  });

  it('energia exausta deixa o herói cansado e passa com o tempo', () => {
    const s = useWellbeingStore();
    s.log({ energy: 20 }, NOW);
    expect(s.bodyParams.cansaco).toBeCloseTo(0.25 / 0.35);
    s.touch(NOW + 12 * H);
    expect(s.bodyParams.cansaco).toBe(0);
  });

  it('apaga tudo deste navegador', () => {
    const s = useWellbeingStore();
    s.log({ weightKg: 80, energy: 50 }, NOW);
    s.setBodyFollowsLogs(true);
    s.clearAll();
    expect(s.entries).toEqual([]);
    expect(localStorage.getItem(WELLBEING_ENTRIES_KEY)).toBeNull();
    expect(localStorage.getItem(WELLBEING_SETTINGS_KEY)).toBeNull();
  });

  it('registros velhos saem, menos a primeira pesagem (a base)', () => {
    const s = useWellbeingStore();
    s.log({ weightKg: 79 }, NOW - 400 * D);
    s.log({ energy: 40 }, NOW - 300 * D);
    s.log({ energy: 60 }, NOW);
    expect(s.entries.map((x) => x.value)).toEqual([79, 60]);
  });
});

describe('boneco do aprendiz no site', () => {
  const dir = resolve(__dirname, '../../public/imagens/hero/puppet/aprendiz');
  const puppet = JSON.parse(readFileSync(resolve(dir, 'puppet.json'), 'utf-8')) as Puppet & {
    synthetic?: boolean;
  };

  it('não é o corpo sintético de teste (refaça o build sem --synthetic-heavy)', () => {
    expect(puppet.synthetic).toBeUndefined();
  });

  it('parâmetros e animações que o frontend usa existem e os loops fecham', () => {
    expect(Object.keys(puppet.params ?? {})).toEqual(expect.arrayContaining(['cansaco', 'animo']));
    expect(puppet.anims.map((a) => a.name)).toEqual(
      expect.arrayContaining(['respirar', 'gesto_bocejo', 'gesto_animado']),
    );
    for (const a of puppet.anims)
      for (const props of Object.values(a.tracks))
        for (const keys of Object.values(props))
          expect(Math.abs(keys[0]![1] - keys[keys.length - 1]![1])).toBeLessThan(1e-4);
    const fig = puppet.draw.find((d) => d.id === 'figura')!;
    expect(fig.mesh!.v.length / 2).toBeLessThan(65536); // índices Uint16
  });
});

describe('energia por níveis (base da Fase 14)', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('os níveis crescem e cada valor cai no nível mais próximo', () => {
    const values = ENERGY_LEVELS.map((l) => l.value);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
    expect(energyLevelOf(0).label).toBe('Esgotado');
    expect(energyLevelOf(32).label).toBe('Cansado');
    expect(energyLevelOf(50).label).toBe('Estável');
    expect(energyLevelOf(80).label).toBe('Disposto');
    expect(energyLevelOf(100).label).toBe('Pleno');
  });

  it('o registro guarda hora e origem; o último vence', () => {
    const s = useWellbeingStore();
    s.log({ energy: 30 }, NOW - 5 * H);
    s.log({ energy: 75, energySource: 'health' }, NOW - 1 * H);
    s.touch(NOW);
    const last = s.lastEnergy!;
    expect(last.value).toBe(75);
    expect(last.source).toBe('health');
    expect(s.entries.find((x) => x.value === 30)!.source).toBe('manual');
    expect(latestEnergy([], NOW)).toBeNull();
  });

  it('a semana tem 7 dias, hoje por último, com a média de cada dia e vazio sem registro', () => {
    const entries = [e('energy', 30, 0), e('energy', 70, 0), e('energy', 95, 2 * D)];
    const week = energyWeek(entries, NOW);
    expect(week).toHaveLength(7);
    expect(week[6]!.value).toBe(50);
    expect(week[6]!.level?.label).toBe('Estável');
    expect(week[4]!.value).toBe(95);
    expect(week[5]!.value).toBeNull();
    expect(week[5]!.level).toBeNull();
    expect(week[0]!.start).toBeLessThan(week[6]!.start);
  });

  it('a parte do dia segue a hora local', () => {
    const at = (h: number) => new Date(2026, 11, 4, h).getTime();
    expect([at(3), at(9), at(15), at(21)].map(dayPart)).toEqual([
      'madrugada',
      'manhã',
      'tarde',
      'noite',
    ]);
  });
});
