import { Types } from 'mongoose';
import {
  SPREAD_MIN_PIECE_HOURS,
  spreadPackagesAcrossWaves,
  type SpreadSlice,
  type SpreadWave,
} from '@src/projects/services/strategy/utils/wave-spread.util';
import { WaveSpreadService } from '@src/projects/services/strategy/wave-spread.service';

let seq = 0;
const slice = (pkg: string, hours = 10, over: Partial<SpreadSlice> = {}): SpreadSlice => ({
  id: new Types.ObjectId().toHexString(),
  wbsNodeId: pkg,
  wbsPath: pkg,
  packageName: pkg,
  sliceIndex: ++seq,
  sliceCount: 1,
  goal: `objetivo ${pkg}`,
  hours,
  status: 'planned',
  taskIds: [],
  ...over,
});

/** 20 ondas; a 1 é a atual. O pacote "fala" só aparece nas ondas 15-18. */
function plan(): SpreadWave[] {
  return Array.from({ length: 20 }, (_, i) => {
    const n = i + 1;
    const slices = [slice('vocab', 10), slice('gramatica', 10)];
    if (n >= 15 && n <= 18) slices.push(slice('fala', 15));
    return { waveNumber: n, status: n === 1 ? 'active' : 'planned', slices };
  });
}

const total = (waves: SpreadWave[]) => waves.flatMap((w) => w.slices).reduce((s, x) => s + x.hours, 0);

describe('spreadPackagesAcrossWaves', () => {
  it('traz o item para a próxima onda e reduz os buracos', () => {
    const original = plan();
    const r = spreadPackagesAcrossWaves({ waves: original, packageIds: ['fala'] });

    expect(r.summary.changed).toBe(true);
    expect(r.summary.firstWaveBefore).toBe(15);
    expect(r.summary.firstWaveAfter).toBe(2);
    expect(r.summary.longestGapAfter).toBeLessThanOrEqual(4);
    expect(r.summary.newPieces).toBeGreaterThan(0);
    // nada se perde: mesmas horas no total e por pacote
    expect(total(r.waves)).toBeCloseTo(total(original), 5);
    const hours = (waves: SpreadWave[], pkg: string) =>
      waves
        .flatMap((w) => w.slices)
        .filter((s) => s.wbsNodeId === pkg)
        .reduce((a, s) => a + s.hours, 0);
    for (const pkg of ['fala', 'vocab', 'gramatica']) {
      expect(hours(r.waves, pkg)).toBeCloseTo(hours(original, pkg), 5);
    }
    // pedaços respeitam o mínimo
    for (const s of r.waves.flatMap((w) => w.slices).filter((x) => x.wbsNodeId === 'fala')) {
      expect(s.hours).toBeGreaterThanOrEqual(SPREAD_MIN_PIECE_HOURS);
    }
  });

  it('não toca a onda atual nem fatias detalhadas', () => {
    const waves = plan();
    waves[4].slices.push(slice('detalhada', 5, { status: 'detailed', taskIds: ['t1'], sliceIndex: 1 }));
    const currentBefore = JSON.stringify(waves[0]);
    const r = spreadPackagesAcrossWaves({ waves, packageIds: ['fala'] });

    expect(JSON.stringify(r.waves[0])).toBe(currentBefore);
    expect(r.affected).not.toContain(1);
    const w5 = r.waves[4].slices.find((s) => s.wbsNodeId === 'detalhada');
    expect(w5).toMatchObject({ status: 'detailed', taskIds: ['t1'] });
  });

  it('mantém a carga das ondas próxima da original', () => {
    const original = plan();
    const r = spreadPackagesAcrossWaves({ waves: original, packageIds: ['fala'] });
    const load = (w: SpreadWave) => w.slices.reduce((a, s) => a + s.hours, 0);
    // a maior diferença fica na casa de uma fatia
    for (let i = 0; i < 19; i++) {
      expect(Math.abs(load(r.waves[i]) - load(original[i]))).toBeLessThanOrEqual(16);
    }
  });

  it('preserva a ordem das outras frentes', () => {
    const r = spreadPackagesAcrossWaves({ waves: plan(), packageIds: ['fala'] });
    const order = r.waves.flatMap((w) =>
      w.slices.filter((s) => s.wbsNodeId === 'vocab').map((s) => s.sliceIndex),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('renumera as partes do pacote dividido na ordem das ondas', () => {
    const r = spreadPackagesAcrossWaves({ waves: plan(), packageIds: ['fala'] });
    const parts = r.waves.flatMap((w) => w.slices.filter((s) => s.wbsNodeId === 'fala'));
    expect(parts.map((p) => p.sliceIndex)).toEqual(parts.map((_, i) => i + 1));
    expect(parts.every((p) => p.sliceCount === parts.length)).toBe(true);
  });

  it('sem fatias móveis, explica o motivo e não muda nada', () => {
    const waves = plan();
    const r = spreadPackagesAcrossWaves({ waves, packageIds: ['inexistente'] });
    expect(r.summary).toMatchObject({ changed: false, wavesAffected: 0 });
    expect(r.summary.reason).toContain('não há o que mover');
  });
});

describe('WaveSpreadService', () => {
  const projectId = new Types.ObjectId().toHexString();

  function setup() {
    const docs = plan().map((w) => ({
      waveNumber: w.waveNumber,
      status: w.status,
      slices: w.slices.map(({ id, ...s }) => ({ _id: new Types.ObjectId(id), ...s })),
      description: '',
      markModified: jest.fn(),
      save: jest.fn().mockResolvedValue(undefined),
    }));
    const waveModel = { find: () => ({ sort: () => ({ exec: () => Promise.resolve(docs) }) }) };
    return { service: new WaveSpreadService(waveModel as any), docs };
  }

  it('prévia não grava nada', async () => {
    const { service, docs } = setup();
    const summary = await service.spread(projectId, ['fala'], false);
    expect(summary.changed).toBe(true);
    expect(docs.every((d) => d.save.mock.calls.length === 0)).toBe(true);
  });

  it('aplicar salva só as ondas afetadas, mantendo os _id e criando ids para pedaços novos', async () => {
    const { service, docs } = setup();
    const originalIds = new Set(docs.flatMap((d) => d.slices.map((s) => String(s._id))));
    const summary = await service.spread(projectId, ['fala'], true);

    const saved = docs.filter((d) => d.save.mock.calls.length > 0);
    expect(saved.length).toBe(summary.wavesAffected);
    expect(docs[0].save).not.toHaveBeenCalled(); // onda atual
    const ids = docs.flatMap((d) => d.slices.map((s) => String(s._id)));
    expect(new Set(ids).size).toBe(ids.length); // sem duplicar
    expect(ids.length).toBe(originalIds.size + summary.newPieces);
    for (const id of originalIds) expect(ids).toContain(id);
    expect(saved[0].description).toContain('h ·');
  });
});
