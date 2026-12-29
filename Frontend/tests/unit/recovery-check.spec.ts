import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkQuests, readAge, rememberDone, saveAge } from '~/composables/utils/recoveryCheck';

const MINUTE = 60_000;
const start = Date.parse('2026-12-29T17:00:00Z');
const plugin = { status: vi.fn(), between: vi.fn() };
const beats = (...samples: [number, number][]) =>
  samples.map(([minute, bpm]): [number, number] => [start + minute * MINUTE, bpm]);

beforeEach(() => {
  localStorage.clear();
  plugin.status.mockReset().mockResolvedValue({ available: true, on: true });
  plugin.between.mockReset();
  vi.stubGlobal('Capacitor', { Plugins: { Health: plugin } });
});
afterEach(() => vi.unstubAllGlobals());

const walk = async (steps: number, heart: [number, number][], after = 20) => {
  rememberDone('walk', start);
  plugin.between.mockResolvedValue({ steps, heart });
  return (await checkQuests(start + after * MINUTE)).walk;
};
const sigh = async (heart: [number, number][]) => {
  rememberDone('sigh', start);
  plugin.between.mockResolvedValue({ steps: null, heart });
  return (await checkQuests(start + 20 * MINUTE)).sigh;
};

describe('A pulseira confere as quests', () => {
  it('confirma a caminhada pelos passos e diz a zona quando há idade', async () => {
    expect(await walk(1050, beats([1, 100], [9, 104]))).toContain(
      'confirmada, com 1.050 passos e 102 bpm em média.',
    );
    saveAge('30');
    expect(await walk(1050, beats([1, 100], [9, 104]))).toContain('na zona 1');
    expect(plugin.between).toHaveBeenLastCalledWith({
      from: new Date(start).toISOString(),
      to: new Date(start + 10 * MINUTE).toISOString(),
    });
  });

  it('só diz que faltou passo depois que o fim da caminhada chegou', async () => {
    expect(await walk(40, beats([1, 90]), 12)).toContain('ainda não chegaram');
    expect(await walk(40, beats([9.5, 90]), 12)).toContain('contou 40 passos');
    expect(await walk(40, [], 50)).toContain('contou 40 passos');
  });

  it('confirma o suspiro pela queda do batimento', async () => {
    expect(await sigh(beats([-1, 95], [2, 82]))).toContain('foi de 95 para 82 bpm');
    expect(await sigh(beats([-1, 84], [2, 82]))).toContain('sem queda clara');
    expect(await sigh(beats([-1, 84]))).toContain('ainda não chegaram');
    expect(await sigh(beats([2, 82]))).toContain('sem batimento de antes');
  });

  it('não lê nada fora do app, com a pulseira desligada ou um dia depois', async () => {
    rememberDone('walk', start);
    expect(await checkQuests(start + 25 * 60 * MINUTE)).toEqual({});
    plugin.status.mockResolvedValue({ available: true, on: false });
    expect(await checkQuests(start + 20 * MINUTE)).toEqual({});
    vi.unstubAllGlobals();
    expect(await checkQuests(start + 20 * MINUTE)).toEqual({});
    expect(plugin.between).not.toHaveBeenCalled();
  });

  it('a idade fora do razoável é ignorada', () => {
    saveAge('3');
    expect(readAge()).toBeNull();
    saveAge('');
    expect(readAge()).toBeNull();
  });
});
