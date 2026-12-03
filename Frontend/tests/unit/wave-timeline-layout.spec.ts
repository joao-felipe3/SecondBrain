import { describe, it, expect } from 'vitest';
import {
  buildWaveTimeline,
  type LayoutBand,
  type LayoutItem,
  type LayoutWave,
} from '~/features/projects/composables/useWaveTimelineLayout';

// Ondas de 28 dias a partir de 27/11/2026, com 26h de fatias cada
const makeWaves = (count: number): LayoutWave[] =>
  Array.from({ length: count }, (_, i) => ({
    _id: `w${i + 1}`,
    waveNumber: i + 1,
    startDate: new Date(2026, 10, 27 + i * 28, 12).toISOString(),
    taskIds: [],
    slices: [{ hours: 26 }],
  }));

const bands = (items: LayoutItem<LayoutWave>[]) =>
  items.filter((item): item is LayoutBand => item.kind === 'band');
const rows = (items: LayoutItem<LayoutWave>[]) => items.filter((item) => item.kind === 'row');

describe('buildWaveTimeline', () => {
  it('83 ondas: linha ativa + próximas 5 + faixas por trimestre (em vez de 17 linhas)', () => {
    const items = buildWaveTimeline(makeWaves(83), 0);

    const visibleRows = rows(items);
    expect(visibleRows).toHaveLength(2);
    expect(visibleRows[0]).toMatchObject({ id: 'active-line', compact: false });
    expect(visibleRows[0]!.waves.map((e) => e.wave.waveNumber)).toEqual([1, 2, 3]);
    expect(visibleRows[1]!.waves.map((e) => e.wave.waveNumber)).toEqual([4, 5, 6, 7, 8]);

    const allBands = bands(items);
    // ondas 9..83 (75 ondas, de 09/07/2027 a 2033): trimestres até o fim de 2027, depois um ano por faixa
    expect(allBands.map((b) => b.title)).toEqual([
      '3º tri 2027',
      '4º tri 2027',
      '2028',
      '2029',
      '2030',
      '2031',
      '2032',
      '2033',
    ]);
    expect(allBands.reduce((sum, b) => sum + b.waveCount, 0)).toBe(75);
    expect(allBands[0]!.subtitle).toMatch(/^Ondas? 9/);
    expect(allBands[0]!.subtitle).toContain('h');
    expect(allBands.every((b) => !b.expanded)).toBe(true);
  });

  it('abre a faixa escolhida mostrando as ondas dela em linhas compactas', () => {
    const closed = buildWaveTimeline(makeWaves(30), 0);
    const target = bands(closed)[1]!;

    const opened = buildWaveTimeline(makeWaves(30), 0, new Set([target.id]));
    const bandIndex = opened.findIndex((item) => item.id === target.id);
    const following = opened[bandIndex + 1];

    expect((opened[bandIndex] as LayoutBand).expanded).toBe(true);
    expect(following).toMatchObject({ kind: 'row', compact: true, inBand: true });
    const inBandWaves = opened
      .filter((item) => item.kind === 'row' && item.inBand)
      .flatMap((item) => (item.kind === 'row' ? item.waves : []));
    expect(inBandWaves).toHaveLength(target.waveCount);
  });

  it('projetos pequenos ficam como antes: sem faixas quando sobra até 2 linhas compactas', () => {
    const items = buildWaveTimeline(makeWaves(10), 0);
    expect(bands(items)).toHaveLength(0);
    expect(rows(items).map((r) => r.waves.length)).toEqual([3, 5, 2]);
  });

  it('ondas concluídas antes da linha ativa viram uma faixa só quando passam de uma linha', () => {
    const items = buildWaveTimeline(makeWaves(20), 9);
    const [first] = items;

    expect(first).toMatchObject({ kind: 'band', id: 'band-before', title: 'Concluídas', waveCount: 9 });
    expect(rows(buildWaveTimeline(makeWaves(8), 3))[0]!.waves).toHaveLength(3);
  });

  it('sem fatias, o resumo da faixa conta tarefas', () => {
    const waves = makeWaves(20).map((w) => ({ ...w, slices: [], taskIds: ['t1', 't2'] }));
    const band = bands(buildWaveTimeline(waves, 0))[0]!;
    expect(band.subtitle).toMatch(/tarefas$/);
  });
});
