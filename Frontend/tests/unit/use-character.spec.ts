import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REFRESH_DELAY_MS,
  resetCharacterState,
  scheduleCharacterRefresh,
  useCharacter,
} from '~/composables/useCharacter';
import {
  characterState,
  newlyDoneMissions,
  newlyUnlocked,
  untilLabel,
  deltaLabel,
  hpPercent,
  levelPercent,
  npcLines,
  STATUS_LABELS,
} from '~/composables/utils/character';
import { DEFAULT_SETTINGS } from '~/composables/useSettings';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const notice = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('~/composables/ui/useNotice', () => notice);
vi.mock('~/composables/audio/focusSounds', () => ({ playFocusEndSound: vi.fn() }));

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
  notice.notify.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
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
    expect(http.get.mock.calls[0]![0]).toMatch(/^\/character\/bia\?/);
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

describe('useCharacter: check-in, nível e atualização', () => {
  it('marca o check-in e guarda o snapshot que volta', async () => {
    http.post.mockResolvedValue(snap({ mood: { value: 'productive', today: true, nextInMinutes: 60 } }));
    const { checkIn, snapshot } = useCharacter();
    expect(await checkIn('productive', 'u')).toBe(true);
    expect(http.post).toHaveBeenCalledWith('/character/u/check-in', { mood: 'productive' });
    expect(snapshot.value?.mood?.value).toBe('productive');
  });

  it('no limite de um por hora, mostra a mensagem do servidor', async () => {
    http.post.mockRejectedValue({ data: { message: 'Dá para marcar de novo em 20 min.' } });
    const { checkIn } = useCharacter();
    expect(await checkIn('neutral', 'u')).toBe(false);
    expect(notice.notify).toHaveBeenCalledWith('Dá para marcar de novo em 20 min.', 'info');
    http.post.mockRejectedValue(new Error('offline'));
    await checkIn('neutral', 'u');
    expect(notice.notify).toHaveBeenLastCalledWith('Não foi possível marcar o check-in agora.', 'info');
  });

  it('avisa a subida de nível só quando o nível sobe entre dois snapshots', async () => {
    http.get
      .mockResolvedValueOnce(snap({ level: 2 }))
      .mockResolvedValueOnce(snap({ level: 2 }))
      .mockResolvedValueOnce(snap({ level: 3 }))
      .mockResolvedValueOnce(snap({ level: 5, status: 'paused' }));
    const { fetchCharacter } = useCharacter();
    await fetchCharacter('u'); // primeiro: sem comparação
    await fetchCharacter('u'); // igual
    expect(notice.notify).not.toHaveBeenCalled();
    await fetchCharacter('u');
    expect(notice.notify).toHaveBeenCalledWith('✦ Subiu para o nível 3! ✦', 'success');
    await fetchCharacter('u'); // pausado: não comemora
    expect(notice.notify).toHaveBeenCalledTimes(1);
  });

  it('comemora o bônus surpresa uma vez por ganho novo', async () => {
    const bonus = {
      key: 'task.completed:1',
      kind: 'task-completed',
      deltas: { xp: 80, coins: 16, hp: 3 },
      explanation: ['Tarefa concluída', 'Bônus surpresa (faixa alta): +40 XP'],
      modifiers: ['variable-reward:high'],
      at: '',
    };
    http.get
      .mockResolvedValueOnce(snap({ lastReward: null }))
      .mockResolvedValueOnce(snap({ lastReward: bonus }))
      .mockResolvedValueOnce(snap({ lastReward: bonus }))
      .mockResolvedValueOnce(snap({ lastReward: { ...bonus, key: 'x', modifiers: [] } }));
    const { fetchCharacter } = useCharacter();
    for (let i = 0; i < 4; i += 1) await fetchCharacter('u');
    expect(notice.notify).toHaveBeenCalledTimes(1);
    expect(notice.notify).toHaveBeenCalledWith('✦ Bônus surpresa (faixa alta): +40 XP ✦', 'success');
  });

  it('avisa o ruído quando ele aparece, com a sugestão', async () => {
    const noisy = { trivialsToday: 5, warning: true, suggestion: { id: 't', name: 'Escrever' } };
    http.get
      .mockResolvedValueOnce(snap({ noise: { trivialsToday: 3, warning: false, suggestion: null } }))
      .mockResolvedValueOnce(snap({ noise: noisy }))
      .mockResolvedValueOnce(snap({ noise: noisy }));
    const { fetchCharacter } = useCharacter();
    for (let i = 0; i < 3; i += 1) await fetchCharacter('u');
    expect(notice.notify).toHaveBeenCalledTimes(1);
    expect(notice.notify).toHaveBeenCalledWith(
      'Isso está virando ruído. Que tal uma missão profunda: "Escrever"?',
      'info',
    );
  });

  it('agenda um snapshot novo logo depois de concluir algo, juntando pedidos seguidos', async () => {
    vi.useFakeTimers();
    scheduleCharacterRefresh(); // sem personagem carregado: não faz nada
    await vi.advanceTimersByTimeAsync(REFRESH_DELAY_MS * 2);
    expect(http.get).not.toHaveBeenCalled();

    http.get.mockResolvedValue(snap());
    await useCharacter().fetchCharacter('u');
    http.get.mockClear();
    scheduleCharacterRefresh();
    scheduleCharacterRefresh();
    await vi.advanceTimersByTimeAsync(REFRESH_DELAY_MS - 10);
    expect(http.get).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    expect(http.get).toHaveBeenCalledTimes(1);
  });
});

describe('Onda C: missões, conquistas e vitórias pequenas', () => {
  const mission = (id: string, done: boolean, period = 'day') => ({
    id,
    title: `Missão ${id}`,
    period,
    current: done ? 1 : 0,
    target: 1,
    done,
    xp: 15,
    coins: 4,
  });
  const ach = (id: string, unlocked: boolean) => ({
    id,
    name: `Conquista ${id}`,
    description: '',
    unlocked,
    at: null,
    current: 0,
    target: 1,
  });

  it('newlyDoneMissions: só as que viraram cumpridas, por período', () => {
    const before = {
      missions: {
        daily: [mission('a', false), mission('b', true)],
        weekly: [mission('w', false, 'week')],
      },
    };
    const after = {
      missions: {
        daily: [mission('a', true), mission('b', true)],
        weekly: [mission('w', true, 'week')],
      },
    };
    expect(newlyDoneMissions(before as any, after as any).map((m) => m.id)).toEqual(['a', 'w']);
    expect(newlyDoneMissions(null, after as any)).toEqual([]);
    // missão nova (outro dia) já cumprida não é "acabou de cumprir"
    const tomorrow = { missions: { daily: [mission('z', true)], weekly: [] } };
    expect(newlyDoneMissions(before as any, tomorrow as any)).toEqual([]);
  });

  it('newlyUnlocked: só as que acabaram de ser desbloqueadas', () => {
    const before = { achievements: [ach('a', true), ach('b', false)] };
    const after = { achievements: [ach('a', true), ach('b', true)] };
    expect(newlyUnlocked(before as any, after as any).map((a) => a.id)).toEqual(['b']);
    expect(newlyUnlocked({ achievements: [] } as any, after as any)).toEqual([]);
    expect(newlyUnlocked(null, after as any)).toEqual([]);
  });

  it('untilLabel: data e hora locais, ou vazio', () => {
    const iso = new Date(2026, 11, 7, 10, 5).toISOString();
    expect(untilLabel(iso)).toBe('até 07/12, 10:05');
    expect(untilLabel(null)).toBe('');
    expect(untilLabel('x')).toBe('');
  });

  it('avisa missão cumprida e conquista nova entre dois snapshots', async () => {
    http.get
      .mockResolvedValueOnce(
        snap({
          missions: { daily: [mission('a', false)], weekly: [] },
          achievements: [ach('x', false)],
        }),
      )
      .mockResolvedValueOnce(
        snap({ missions: { daily: [mission('a', true)], weekly: [] }, achievements: [ach('x', true)] }),
      );
    const { fetchCharacter } = useCharacter();
    await fetchCharacter('u');
    await fetchCharacter('u');
    expect(notice.notify).toHaveBeenCalledWith('✦ Missão cumprida: Missão a (+15 XP) ✦', 'success');
    expect(notice.notify).toHaveBeenCalledWith('✦ Conquista: Conquista x! ✦', 'success');
  });

  it('liga e encerra o modo vitórias pequenas', async () => {
    http.post.mockResolvedValueOnce(
      snap({ smallWins: { active: true, until: 'x', offered: false, durations: [] } }),
    );
    const { startSmallWins, stopSmallWins, snapshot } = useCharacter();
    expect(await startSmallWins(48, 'u')).toBe(true);
    expect(http.post).toHaveBeenCalledWith('/character/u/small-wins', { hours: 48 });
    expect(snapshot.value?.smallWins?.active).toBe(true);
    http.post.mockResolvedValueOnce(
      snap({ smallWins: { active: false, until: null, offered: false, durations: [] } }),
    );
    expect(await stopSmallWins('u')).toBe(true);
    expect(http.post).toHaveBeenLastCalledWith('/character/u/small-wins/stop');
    http.post.mockRejectedValueOnce({ data: { message: 'Escolha 24, 48 ou 72 horas.' } });
    expect(await startSmallWins(12, 'u')).toBe(false);
    expect(notice.notify).toHaveBeenLastCalledWith('Escolha 24, 48 ou 72 horas.', 'info');
  });
});

describe('estado do personagem e falas do NPC', () => {
  const today = (value: string) => ({ value, label: '', at: '', today: true, nextInMinutes: 0 });

  it('characterState: o check-in de hoje manda; vida baixa aparece como cansado', () => {
    expect(characterState(snap({ mood: today('productive') }) as any).key).toBe('focused');
    expect(characterState(snap({ mood: today('distracted') }) as any).key).toBe('scattered');
    expect(characterState(snap({ mood: today('neutral') }) as any).key).toBe('steady');
    expect(characterState(snap({ mood: today('neutral'), hp: 20 }) as any).key).toBe('tired');
    expect(characterState(snap({ mood: { ...today('productive'), today: false } }) as any).key).toBe(
      'rested',
    );
    expect(characterState(null).key).toBe('rested');
  });

  it('npcLines: comenta o check-in, a vida baixa e o nível; pausado e desligado mudam a conversa', () => {
    const lines = npcLines(snap({ mood: today('distracted'), hp: 30, level: 4, xpToNext: 55 }) as any);
    expect(lines[0]).toContain('Dia disperso');
    expect(lines.some((l) => l.includes('cansado'))).toBe(true);
    expect(lines.at(-1)).toBe('Nível 4! Faltam 55 XP para o próximo.');
    expect(npcLines(snap() as any)[0]).toContain('Como está o seu dia?');
    expect(npcLines(snap({ status: 'paused' }) as any)).toEqual([
      'O jogo está pausado. Descanse, aventureiro: nada se perde enquanto isso.',
    ]);
    expect(npcLines(snap({ status: 'disabled' }) as any)).toEqual([]);
    expect(npcLines(null)).toEqual([]);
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
