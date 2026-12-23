import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { xpToNextLevel } from '~/features/hero/composables/useHeroAvatar';
import type { PlayerView } from '~/composables/api/usePlayerApi';

const api = {
  view: vi.fn(),
  checkin: vi.fn(),
  setEquipped: vi.fn(),
};
vi.mock('~/composables/api/usePlayerApi', () => ({ usePlayerApi: () => api }));

const notify = vi.fn();
vi.mock('~/composables/ui/useNotice', () => ({ notify: (...a: unknown[]) => notify(...a) }));

import { REFRESH_DELAYS_MS, gainNotice, resetPlayerModuleState, usePlayerStore } from '~/stores/player';

const view = (over: Partial<PlayerView> = {}): PlayerView => ({
  level: 1,
  xp: 0,
  xpForNext: 100,
  totalXp: 0,
  mood: 'neutro',
  moodAt: null,
  equipped: {},
  recent: [],
  ...over,
});

beforeEach(() => {
  setActivePinia(createPinia());
  resetPlayerModuleState();
  for (const fn of Object.values(api)) fn.mockReset();
  notify.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('curva de nível', () => {
  it('bate com a tabela do servidor (Backend/tests/unit/player/player.spec.ts)', () => {
    expect([1, 2, 3, 5, 10, 20].map(xpToNextLevel)).toEqual([100, 255, 441, 878, 2239, 5707]);
  });
});

describe('gainNotice', () => {
  it('mostra o nome de um ganho e soma vários', () => {
    expect(gainNotice([])).toBeNull();
    expect(gainNotice([{ amount: 24, label: 'Escrever relatório' }])).toBe(
      '+24 XP · Escrever relatório',
    );
    expect(gainNotice([{ amount: 10, label: '' }])).toBe('+10 XP');
    expect(
      gainNotice([
        { amount: 10, label: 'A' },
        { amount: 5, label: 'B' },
      ]),
    ).toBe('+15 XP · 2 conquistas');
  });
});

describe('player store com o servidor', () => {
  it('carrega o herói do servidor sem tocar a animação nem avisar', async () => {
    api.view.mockResolvedValue(
      view({
        level: 4,
        xp: 30,
        xpForNext: 650,
        totalXp: 826,
        mood: 'produtivo',
        equipped: { arma: 'espada-curta' },
      }),
    );
    const p = usePlayerStore();
    await expect(p.load()).resolves.toBe(true);
    expect(p).toMatchObject({
      level: 4,
      xp: 30,
      xpForNext: 650,
      totalXp: 826,
      mood: 'produtivo',
      synced: true,
    });
    expect(p.equipped).toEqual({ arma: 'espada-curta' });
    expect(p.leveledUpTo).toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });

  it('sem servidor fica com o que tinha', async () => {
    api.view.mockRejectedValue(new Error('offline'));
    const p = usePlayerStore();
    await expect(p.load()).resolves.toBe(false);
    expect(p).toMatchObject({ level: 1, totalXp: 0, synced: false });
  });

  it('depois de concluir algo, lê de novo até o XP chegar, avisa o ganho e o level up', async () => {
    vi.useFakeTimers();
    const p = usePlayerStore();
    api.view.mockResolvedValueOnce(view({ totalXp: 90, xp: 90 }));
    await p.load();

    const gain = {
      source: 'task' as const,
      sourceId: 't1',
      amount: 24,
      label: 'Relatório',
      at: '2026-12-04T10:00:00.000Z',
    };
    api.view
      .mockResolvedValueOnce(view({ totalXp: 90, xp: 90 })) // o ouvinte do servidor ainda não gravou
      .mockResolvedValueOnce(view({ level: 2, xp: 14, xpForNext: 255, totalXp: 114, recent: [gain] }));

    const done = p.refreshSoon();
    const again = p.refreshSoon(); // chamadas juntas esperam a mesma leitura (uma chamada ao servidor por vez)
    await vi.advanceTimersByTimeAsync(REFRESH_DELAYS_MS[0]!);
    expect(api.view).toHaveBeenCalledTimes(2);
    expect(p.totalXp).toBe(90);
    await vi.advanceTimersByTimeAsync(REFRESH_DELAYS_MS[1]!);
    await Promise.all([done, again]);

    expect(api.view).toHaveBeenCalledTimes(3);
    expect(p).toMatchObject({ level: 2, xp: 14, totalXp: 114, leveledUpTo: 2 });
    expect(notify).toHaveBeenCalledWith('+24 XP · Relatório', 'success');
    expect(notify).toHaveBeenCalledWith('Seu herói subiu para o nível 2!', 'success');
  });

  it('não avisa de novo um ganho que já estava na lista', async () => {
    vi.useFakeTimers();
    const gain = {
      source: 'pomodoro' as const,
      sourceId: 'focus:x',
      amount: 10,
      label: 'Pomodoro de foco',
      at: 'x',
    };
    api.view.mockResolvedValue(view({ totalXp: 10, xp: 10, recent: [gain] }));
    const p = usePlayerStore();
    await p.load();
    const done = p.refreshSoon();
    await vi.runAllTimersAsync();
    await done;
    expect(notify).not.toHaveBeenCalled();
    expect(api.view).toHaveBeenCalledTimes(1 + REFRESH_DELAYS_MS.length);
  });

  it('a URL de inspeção continua valendo por cima do servidor', async () => {
    const p = usePlayerStore();
    p.applyDebugQuery({ heroLevel: '12', heroSheet: '1' });
    p.closeSheet();
    api.view.mockResolvedValue(view({ level: 3, totalXp: 400 }));
    await p.load();
    expect(p.level).toBe(12);
    expect(p.totalXp).toBe(400);
    expect(p.isSheetOpen).toBe(false); // a ficha não reabre a cada leitura
  });
});

describe('check-in de humor', () => {
  it('muda o humor na hora e marca o check-in de hoje', async () => {
    api.view.mockResolvedValue(view());
    const p = usePlayerStore();
    await p.load();
    expect(p.checkedInToday).toBe(false);
    api.checkin.mockImplementation(async (mood: string) =>
      view({ mood: mood as PlayerView['mood'], moodAt: new Date().toISOString() }),
    );
    const pending = p.checkin('distracao');
    expect(p.mood).toBe('distracao');
    await expect(pending).resolves.toBe(true);
    expect(api.checkin).toHaveBeenCalledWith('distracao');
    expect(p.checkedInToday).toBe(true);
  });

  it('volta ao humor anterior se o servidor recusar', async () => {
    api.view.mockResolvedValue(view({ mood: 'produtivo', moodAt: '2026-12-01T10:00:00.000Z' }));
    const p = usePlayerStore();
    await p.load();
    api.checkin.mockRejectedValue({ status: 500 });
    await expect(p.checkin('distracao')).resolves.toBe(false);
    expect(p.mood).toBe('produtivo');
    expect(p.moodAt).toBe('2026-12-01T10:00:00.000Z');
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('check-in'), 'error');
  });

  it('sem conexão, o humor vale na hora e fica guardado para enviar', async () => {
    api.view.mockResolvedValue(view({ mood: 'produtivo', moodAt: '2026-12-01T10:00:00.000Z' }));
    const p = usePlayerStore();
    await p.load();
    api.checkin.mockRejectedValue({ status: 0 });
    await expect(p.checkin('distracao')).resolves.toBe(true);
    expect(p.mood).toBe('distracao');
    expect(p.checkedInToday).toBe(true);
    const [kept] = JSON.parse(window.localStorage.getItem('secondbrain:offline:outbox')!);
    expect(kept).toMatchObject({ path: '/player/default-user/checkin', body: { mood: 'distracao' } });
    window.localStorage.removeItem('secondbrain:offline:outbox');
  });

  it('sem servidor o check-in vale só neste navegador', async () => {
    const p = usePlayerStore();
    await expect(p.checkin('produtivo')).resolves.toBe(true);
    expect(p.mood).toBe('produtivo');
    expect(api.checkin).not.toHaveBeenCalled();
  });

  it('um check-in de ontem não conta como de hoje', () => {
    const p = usePlayerStore();
    p.moodAt = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
    expect(p.checkedInToday).toBe(false);
  });
});

describe('equipamento', () => {
  it('salva no servidor o que mudou', async () => {
    api.view.mockResolvedValue(view());
    const p = usePlayerStore();
    await p.load();
    api.setEquipped.mockResolvedValue(view({ equipped: { arma: 'espada-curta' } }));
    await p.equip('espada-curta');
    expect(api.setEquipped).toHaveBeenCalledWith({ arma: 'espada-curta' });
    api.setEquipped.mockResolvedValue(view());
    await p.unequip('arma');
    expect(api.setEquipped).toHaveBeenLastCalledWith({ arma: null });
  });

  it('desfaz a troca se o servidor recusar', async () => {
    api.view.mockResolvedValue(view({ equipped: { capa: 'manto-azul' } }));
    const p = usePlayerStore();
    await p.load();
    api.setEquipped.mockRejectedValue(new Error('400'));
    const pending = p.equip('espada-curta');
    expect(p.equipped).toEqual({ capa: 'manto-azul', arma: 'espada-curta' });
    await pending;
    expect(p.equipped).toEqual({ capa: 'manto-azul' });
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('equipamento'), 'error');
  });
});
