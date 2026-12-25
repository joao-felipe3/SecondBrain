import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import EffortPromptCard from '~/features/hero/components/EffortPromptCard.vue';
import DayBudgetSheet from '~/features/day/components/DayBudgetSheet.vue';
import { offerEffortFor, resetEffortPrompt, useEffortPrompt } from '~/composables/useEffortPrompt';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { dismissDrop, resetLootDrops, syncLootDrops } from '~/features/loot/composables/useLootDrops';
import { useSettings } from '~/composables/useSettings';
import { debtNote, energyFit, lightDayFor, type DayEffortView } from '~/composables/utils/effort';
import { heldBackIds, suggestBlocks, topForToday } from '~/composables/utils/dayPlan';
import type { TaskLike } from '~/models/Task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

enableAutoUnmount(afterEach);

const TODAY = '2026-12-21';
const snap = (over: Record<string, unknown> = {}) =>
  ({ status: 'active', hp: 100, maxHp: 100, energy: 60, sanity: 80, ...over }) as any;

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  resetEffortPrompt();
  resetLootDrops();
  useSettings().settings.value = null;
  Object.values(http).forEach((f) => f.mockReset());
  useCharacter().snapshot.value = snap();
});

describe('A pergunta do esforço', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const quest = { _id: 't1', name: 'Ler o capítulo', kind: 'quest' };
  const offer = async (task: Record<string, unknown> = quest) => {
    void offerEffortFor(task);
    await vi.advanceTimersByTimeAsync(10_000);
    await flushPromises();
  };

  it('espera o servidor registrar, pergunta e manda a resposta', async () => {
    http.post.mockResolvedValueOnce({ status: 'pending' }).mockResolvedValueOnce({ status: 'ask' });
    const w = mount(EffortPromptCard);
    await offer();
    expect(w.text()).toContain('O quanto isso drenou sua barra?');
    expect(w.text()).toContain('Ler o capítulo');
    http.post.mockResolvedValue(snap({ energy: 44 }));
    await w.findAll('.step')[7]!.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/answer$/), {
      taskId: 't1',
      rpe: 8,
    });
    expect(useCharacter().snapshot.value?.energy).toBe(44);
    expect(w.find('.effort').exists()).toBe(false);
  });

  it('fechar o painel antes de o servidor saber da conclusão também é "agora não"', async () => {
    http.post.mockResolvedValue({ status: 'ask' });
    const { openPanel, closePanel, prompt } = useEffortPrompt();
    openPanel('t1');
    closePanel('t1');
    await offer();
    expect(http.post).not.toHaveBeenCalled();
    // concluir de novo (depois de desfazer) volta a perguntar
    openPanel('t1');
    await offer();
    expect(prompt.value?.taskId).toBe('t1');
  });

  it('some sozinha e espera a tela do butim fechar', async () => {
    http.post.mockResolvedValue({ status: 'ask' });
    const w = mount(EffortPromptCard);
    syncLootDrops([]);
    syncLootDrops([{ id: 'd1' } as any]);
    await offer();
    expect(w.find('.effort').exists()).toBe(false);
    dismissDrop();
    await flushPromises();
    expect(w.find('.effort').exists()).toBe(true);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(w.find('.effort').exists()).toBe(false);
  });

  it('nem consulta o servidor em manutenção, com o jogo pausado ou com a opção desligada', async () => {
    await offer({ ...quest, kind: 'upkeep' });
    useCharacter().snapshot.value = snap({ status: 'paused' });
    await offer();
    useCharacter().snapshot.value = snap();
    useSettings().settings.value = { rpePromptEnabled: false } as any;
    await offer();
    expect(http.post).not.toHaveBeenCalled();
    expect(useEffortPrompt().prompt.value).toBeNull();
  });
});

describe('Energia reservada no dia', () => {
  const windows = [
    { start: 540, end: 720, minutes: 180, fit: 'maker' as const },
    { start: 1140, end: 1260, minutes: 120, fit: 'maker' as const },
  ];
  const chips = [
    { id: 'a', name: 'A', minutes: 120 },
    { id: 'b', name: 'B', minutes: 60 },
  ];
  const effort: DayEffortView = {
    energy: { level: 40, estimated: false },
    routineCost: 6,
    tasks: {
      a: { rpe: [5, 6, 6, 8], cost: [20, 24, 24, 32] },
      b: { rpe: [5, 5, 5, 5], cost: [10, 10, 10, 10] },
    },
  };

  it('soma a rotina e só o que tem janela, no período da janela', () => {
    expect(energyFit(effort, { a: 0 }, chips, windows)).toMatchObject({ reserved: 30, fits: true });
    expect(energyFit(effort, { a: 1, b: 0 }, chips, windows)).toMatchObject({
      reserved: 48,
      available: 40,
      fits: false,
    });
    expect(energyFit({ ...effort, energy: null }, { a: 0 }, chips, windows)).toBeNull();
    expect(energyFit(null, {}, chips, windows)).toBeNull();
  });

  it('a folha do orçamento diz se cabe', () => {
    const show = (assigned: Record<string, number>) =>
      mount(DayBudgetSheet, {
        props: {
          budget: { awakeMinutes: 960, routineMinutes: 0, freeMinutes: 300, reserveMinutes: 60 },
          planned: 0,
          overcommit: { state: 'comfortable', ratio: 0, overflowMinutes: 0 },
          energy: energyFit(effort, assigned, chips, windows),
        } as any,
      }).text();
    expect(show({ a: 0 })).toContain('30 de 40');
    expect(show({ a: 0 })).toContain('Folgado');
    expect(show({ a: 1, b: 0 })).toContain('48 de 40');
    expect(show({ a: 1, b: 0 })).toContain('Falta Energia');
  });
});

describe('Dia leve', () => {
  const day = (over = {}) => ({ day: TODAY, mode: 'normal', choice: null, factor: 1, ...over });

  it('Survival ou Sanidade crítica, só hoje e com o jogo ativo', () => {
    const survival = snap({ dayEnergy: day({ mode: 'survival', factor: 0.6 }) });
    expect(lightDayFor(survival, TODAY)).toBe('survival');
    expect(lightDayFor(survival, '2026-12-22')).toBeNull();
    const dismissed = day({ mode: 'survival', choice: 'dismiss' });
    expect(lightDayFor(snap({ dayEnergy: dismissed }), TODAY)).toBeNull();
    expect(lightDayFor(snap({ sanity: 20, dayEnergy: day() }), TODAY)).toBe('sanity');
    expect(lightDayFor(snap({ status: 'paused', sanity: 20, dayEnergy: day() }), TODAY)).toBeNull();
    const inDebt = { durability: { holdsHeavy: true }, dayEnergy: day() };
    expect(lightDayFor(snap(inDebt), TODAY)).toBe('debt');
    expect(lightDayFor(snap(inDebt), '2026-12-22')).toBeNull();
    expect(lightDayFor(snap({ ...inDebt, sanity: 20 }), TODAY)).toBe('sanity');
  });

  it('o plano local troca a difícil por manutenção, menos a que vence hoje', () => {
    const at = (d: string) => `${d}T15:00:00.000Z`;
    const tasks: TaskLike[] = [
      { _id: 'hoje', name: 'Hoje', difficult: 3, deadline: at(TODAY) },
      { _id: 'depois', name: 'Depois', difficult: 3, deadline: at('2026-12-24') },
      { _id: 'casa', name: 'Casa', kind: 'upkeep', difficult: 1 },
    ];
    const ids = (list: { task: any }[]) => list.map((item) => item.task._id);
    expect(ids(topForToday(tasks, TODAY))).toEqual(['hoje', 'depois']);
    expect(ids(topForToday(tasks, TODAY, 5, true))).toEqual(['hoje', 'casa']);
    expect(ids(suggestBlocks(tasks, TODAY, 240, 3, true))).toEqual(['hoje', 'casa']);
    expect(heldBackIds(tasks, TODAY)).toEqual(['depois']);
  });

  it('explica o que a dívida tirou das sugestões', () => {
    expect(debtNote(null)).toBe('');
    expect(debtNote({ reason: 'debt', heldBack: 0, heldIds: [] })).toBe('');
    expect(debtNote({ reason: 'survival', heldBack: 1, heldIds: ['a'] })).toBe('');
    expect(debtNote({ reason: 'debt', heldBack: 2, heldIds: ['a', 'b'] })).toContain('2 pesadas');
    expect(debtNote({ reason: 'debt', heldBack: 1, heldIds: ['a'] }, true)).toBe('1 pesada fora hoje.');
  });
});
