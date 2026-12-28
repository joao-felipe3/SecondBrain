import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import DayBudgetSheet from '~/features/day/components/DayBudgetSheet.vue';
import DayEnergyCard from '~/features/hero/components/DayEnergyCard.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetDurabilityState } from '~/composables/useDurability';
import { capacityFactorFor, capacityNote, type DayEnergyView } from '~/composables/utils/dayEnergy';
import { useWellbeingStore } from '~/stores/wellbeing';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const snap = (over: Partial<DayEnergyView> = {}, status = 'active') =>
  ({
    status,
    dayEnergy: {
      day: '2026-12-21',
      checkedIn: true,
      source: 'checkin',
      sleep: 'ok',
      disposition: 'normal',
      level: 60,
      durabilityBonus: 0,
      average: 60,
      mode: 'normal',
      choice: null,
      factor: 1,
      rested: false,
      ...over,
    },
  }) as any;
const fresh = { checkedIn: false, source: null, sleep: null, disposition: null, level: null } as const;

const show = (over: Partial<DayEnergyView> = {}, status = 'active') => {
  useCharacter().snapshot.value = snap(over, status);
  return mount(DayEnergyCard);
};
const press = (w: ReturnType<typeof show>, label: string) =>
  w
    .findAll('button')
    .find((b) => b.text() === label)!
    .trigger('click');

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
  resetCharacterState();
  resetDurabilityState();
  http.get.mockReset();
  http.post.mockReset();
});

describe('Cartão da Energia do dia', () => {
  it('manda o check-in quando as duas respostas estão dadas e guarda no histórico local', async () => {
    const w = show(fresh);
    http.post.mockResolvedValue(snap({ level: 88, mode: 'berserk', rested: true }));
    await press(w, 'Alta');
    expect(http.post).not.toHaveBeenCalled();
    await press(w, 'Bem');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/day-checkin$/), {
      sleep: 'good',
      disposition: 'high',
    });
    expect(w.text()).toContain('88/100');
    expect(w.text()).toContain('+50% de XP');
    expect(useWellbeingStore().lastEnergy?.value).toBe(88);
  });

  it('quem só responde o sono já o deixa anotado na Durabilidade', async () => {
    const w = show(fresh);
    (useCharacter().snapshot.value as any).durability = { enabled: true, value: 70, pillars: {} };
    http.post.mockResolvedValue({ enabled: true, value: 72, pillars: {} });
    await press(w, 'Bem');
    await flushPromises();
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/signals$/), {
      pillar: 'sleep',
      answer: 'good',
    });
    expect(w.text()).toContain('E a disposição?');
  });

  it('ao corrigir o dia, o sono espera a outra resposta', async () => {
    const w = show({ checkedIn: true });
    (useCharacter().snapshot.value as any).durability = { enabled: true, value: 70, pillars: {} };
    await press(w, 'Corrigir');
    await press(w, 'Mal');
    await flushPromises();
    expect(http.post).not.toHaveBeenCalled();
  });

  it('com o sono já respondido, falta só um toque; se falhar, dá para tentar de novo', async () => {
    const w = show({ ...fresh, sleep: 'bad' });
    http.post.mockRejectedValueOnce({ status: 500 });
    await press(w, 'Baixa');
    await flushPromises();
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(w.text()).toContain('E a disposição?');
    expect(w.findAll('[aria-pressed="true"]').map((b) => b.text())).toEqual(['Mal']);
  });

  it('sem conexão, a resposta fica guardada e o cartão não inventa a Energia', async () => {
    const w = show({ ...fresh, sleep: 'bad' });
    http.post.mockRejectedValueOnce({ status: 0 });
    await press(w, 'Baixa');
    await flushPromises();
    expect(w.text()).toContain('Respostas guardadas neste aparelho');
    expect(w.text()).not.toContain('/100');
    expect(w.findAll('button')).toHaveLength(0);
    const [kept] = JSON.parse(window.localStorage.getItem('secondbrain:offline:outbox')!);
    expect(kept.body).toMatchObject({ sleep: 'bad', disposition: 'low', at: expect.any(String) });
    window.localStorage.removeItem('secondbrain:offline:outbox');
  });

  it('o Survival se dispensa e o Berserk se aceita', async () => {
    http.post.mockResolvedValue(snap({ mode: 'survival', choice: 'dismiss' }));
    const w = show({ mode: 'survival', factor: 0.6 });
    expect(w.text()).toContain('60% da');
    await press(w, 'Dispensar hoje');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/day-mode$/), { choice: 'dismiss' });
    expect(w.text()).toContain('Survival dispensado');

    const b = show({ mode: 'berserk' });
    await press(b, 'Usar');
    expect(http.post).toHaveBeenLastCalledWith(expect.any(String), { choice: 'accept' });
  });

  it('some com o jogo pausado', () => {
    expect(show({}, 'paused').find('section').exists()).toBe(false);
  });
});

describe('Capacidade pelo modo do dia', () => {
  it('vale só no dia da leitura e 1 sem personagem', () => {
    const s = snap({ factor: 0.6 });
    expect(capacityFactorFor(s, '2026-12-21')).toBe(0.6);
    expect(capacityFactorFor(s, '2026-12-22')).toBe(1);
    expect(capacityFactorFor(null, '2026-12-21')).toBe(1);
  });

  it('o orçamento diz quando a capacidade mudou', () => {
    expect(capacityNote(1)).toBe('');
    const props = {
      budget: null,
      planned: 0,
      overcommit: { state: 'comfortable', ratio: 0, overflowMinutes: 0 },
    };
    const w = mount(DayBudgetSheet, { props: { ...props, dayFactor: 0.6 } as any });
    expect(w.text()).toContain('Survival: cabe 60%');
    const light = mount(DayBudgetSheet, {
      props: { ...props, dayFactor: 0.7, lightWeek: true } as any,
    });
    expect(light.text()).toContain('Semana leve: 70%');
    const recovery = mount(DayBudgetSheet, {
      props: { ...props, dayFactor: 0.5, recoveryDay: true } as any,
    });
    expect(recovery.text()).toContain('Recuperação: 50%');
    expect(capacityNote(0.5, false, false, true)).toBe('Dia de recuperação: 50% da capacidade hoje');
  });
});
