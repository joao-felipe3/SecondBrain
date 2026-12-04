import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { deltaLabel, hpPercent, levelPercent, STATUS_LABELS } from '~/composables/utils/character';
import { DEFAULT_SETTINGS } from '~/composables/useSettings';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const snap = (over: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  rulesVersion: 1,
  userId: 'default-user',
  status: 'active',
  level: 2,
  xp: 130,
  xpIntoLevel: 30,
  xpForNextLevel: 200,
  xpToNext: 170,
  coins: 26,
  hp: 90,
  maxHp: 100,
  mood: null,
  streak: null,
  achievements: [],
  modifiers: [],
  energy: null,
  mana: null,
  sanity: null,
  updatedAt: null,
  ...over,
});

beforeEach(() => {
  resetCharacterState();
  window.localStorage.clear();
  http.get.mockReset();
  http.post.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useCharacter', () => {
  it('busca o snapshot do usuário mandando o fuso do navegador', async () => {
    http.get.mockResolvedValue(snap());
    const { fetchCharacter, snapshot, isActive } = useCharacter();
    await fetchCharacter('ana');
    const tz = new Date().getTimezoneOffset();
    expect(http.get).toHaveBeenCalledWith(`/character/ana?tzOffsetMinutes=${tz}`);
    expect(snapshot.value?.level).toBe(2);
    expect(isActive.value).toBe(true);
  });

  it('usa o userId do navegador quando não recebe um', async () => {
    window.localStorage.setItem('userId', 'bia');
    http.get.mockResolvedValue(snap());
    await useCharacter().fetchCharacter();
    expect(http.get.mock.calls[0][0]).toMatch(/^\/character\/bia\?/);
  });

  it('é um estado único: duas chamadas de ensure dividem a mesma requisição', async () => {
    http.get.mockResolvedValue(snap());
    const a = useCharacter();
    const b = useCharacter();
    await Promise.all([a.ensureCharacter('u'), b.ensureCharacter('u')]);
    await a.ensureCharacter('u');
    expect(http.get).toHaveBeenCalledTimes(1);
    expect(b.snapshot.value?.xp).toBe(130);
  });

  it('uma falha não apaga o último snapshot e marca o erro', async () => {
    http.get.mockResolvedValueOnce(snap()).mockRejectedValueOnce(new Error('offline'));
    const { fetchCharacter, snapshot, failed } = useCharacter();
    await fetchCharacter('u');
    await fetchCharacter('u');
    expect(snapshot.value?.xp).toBe(130);
    expect(failed.value).toBe(true);
  });

  it('expõe o estado pausado', async () => {
    http.get.mockResolvedValue(snap({ status: 'paused' }));
    const { fetchCharacter, status, isActive } = useCharacter();
    await fetchCharacter('u');
    expect(status.value).toBe('paused');
    expect(isActive.value).toBe(false);
  });

  it('lê os últimos lançamentos e devolve lista vazia se falhar', async () => {
    http.get.mockResolvedValueOnce([{ kind: 'task-completed' }]).mockRejectedValueOnce(new Error('x'));
    const { fetchLedger } = useCharacter();
    expect(await fetchLedger(5, 'u')).toEqual([{ kind: 'task-completed' }]);
    expect(http.get).toHaveBeenCalledWith('/character/u/ledger?limit=5');
    expect(await fetchLedger(5, 'u')).toEqual([]);
  });

  it('refaz a projeção e recarrega o snapshot', async () => {
    http.post.mockResolvedValue({});
    http.get.mockResolvedValue(snap({ xp: 7 }));
    const { rebuildCharacter, snapshot } = useCharacter();
    await rebuildCharacter('u');
    expect(http.post).toHaveBeenCalledWith('/character/u/rebuild');
    expect(snapshot.value?.xp).toBe(7);
  });
});

describe('leituras do snapshot', () => {
  it('levelPercent: a barra do nível, de 0 a 100', () => {
    expect(levelPercent({ xpIntoLevel: 30, xpForNextLevel: 200 })).toBe(15);
    expect(levelPercent({ xpIntoLevel: 500, xpForNextLevel: 200 })).toBe(100);
    expect(levelPercent({ xpIntoLevel: 5, xpForNextLevel: 0 })).toBe(0);
    expect(levelPercent(null)).toBe(0);
  });

  it('hpPercent: a barra de vida, de 0 a 100', () => {
    expect(hpPercent({ hp: 45, maxHp: 90 })).toBe(50);
    expect(hpPercent({ hp: 1, maxHp: 0 })).toBe(0);
    expect(hpPercent(null)).toBe(0);
  });

  it('deltaLabel: só o que mudou, com sinal', () => {
    expect(deltaLabel({ xp: 12, coins: 2, hp: 0 })).toBe('+12 XP · +2 moedas');
    expect(deltaLabel({ coins: 1 })).toBe('+1 moeda');
    expect(deltaLabel({ hp: -5 })).toBe('−5 HP');
    expect(deltaLabel(null)).toBe('');
  });

  it('tem rótulo para cada estado do jogo', () => {
    expect(STATUS_LABELS).toEqual({
      active: 'Em jornada',
      paused: 'Jogo pausado',
      disabled: 'Jogo desligado',
    });
  });
});

describe('configurações do jogo (padrões espelhados do Backend)', () => {
  it('nasce ligado, sem pausa, com penalidades leves e sem sorte', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      gamificationEnabled: true,
      gamificationPaused: false,
      penaltiesEnabled: true,
      gentleMode: false,
      hpGraceHours: 48,
      hpLossPerDay: 5,
      variableRewardsTier: 'off',
      streakFreezesPerMonth: 2,
      rewardWeightEffort: 100,
      rewardWeightFocus: 100,
    });
  });
});
