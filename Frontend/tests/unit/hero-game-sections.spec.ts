import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import HeroGameSections from '~/features/hero/components/HeroGameSections.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const play = vi.hoisted(() => ({ playTask: vi.fn(() => 'started') }));
vi.mock('~/composables/usePlayTask', () => play);

const stubs = {
  NuxtLink: { template: '<a :href="to" @click.prevent><slot /></a>', props: ['to'] },
};

const base = {
  status: 'active',
  level: 2,
  xp: 150,
  coins: 37,
  hp: 30,
  maxHp: 100,
  mood: null,
  modifiers: ['gentle'],
};

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  http.get.mockReset();
  http.post.mockReset();
  play.playTask.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const mountWith = (snap: Record<string, unknown>) => {
  useCharacter().snapshot.value = { ...base, ...snap } as any;
  return mount(HeroGameSections, { global: { stubs } });
};

describe('HeroGameSections (o jogo dentro da ficha do herói)', () => {
  it('não mostra nada sem o snapshot', () => {
    expect(mount(HeroGameSections, { global: { stubs } }).find('.game-sections').exists()).toBe(false);
  });

  it('mostra a vida, o modo Gentil, as moedas e o atalho da Loja', async () => {
    const w = mountWith({});
    expect(w.text()).toContain('Vida 30/100');
    expect(w.text()).toContain('modo Gentil');
    expect(w.find('.coins-value').text()).toContain('37');
    const hp = w.find<HTMLElement>('.bar.is-hp span').element;
    expect(hp.style.width).toBe('30%');
    const shop = w.find('.shop-link');
    expect(shop.attributes('href')).toBe('/shop');
    await shop.trigger('click');
    expect(w.emitted('navigate')).toHaveLength(1);
  });

  it('mostra o streak, a sorte ligada e o aviso de ruído, e encara a missão sugerida', async () => {
    useTaskStore().tasks = [{ _id: 'deep1', name: 'Escrever o capítulo', status: 'todo' }] as any;
    const w = mountWith({
      streak: { current: 6, best: 9, today: false, freezesPerMonth: 2, freezesLeft: 1 },
      variableRewards: { tier: 'medium', label: 'média', chance: 0.15, bonus: 0.5 },
      noise: {
        trivialsToday: 6,
        warning: true,
        suggestion: { id: 'deep1', name: 'Escrever o capítulo' },
      },
    });
    expect(w.text()).toContain('6 dias seguidos de ação · melhor 9 · 1 congelamento no mês');
    expect(w.text()).toContain('faixa média');
    expect(w.text()).toContain('15%');
    expect(w.find('.callout.is-noise').text()).toContain('6 tarefas triviais hoje');
    await w.find('.callout.is-noise .mini-btn').trigger('click');
    expect(play.playTask).toHaveBeenCalledWith(expect.objectContaining({ _id: 'deep1' }));
    expect(w.emitted('navigate')).toHaveLength(1);
  });

  it('mostra as missões, as conquistas e oferece as vitórias pequenas', async () => {
    http.post.mockResolvedValue({
      ...base,
      smallWins: { active: true, until: null, offered: false, durations: [] },
    });
    const w = mountWith({
      missions: {
        daily: [
          {
            id: 'd1',
            title: 'Concluir 3 tarefas',
            period: 'day',
            current: 1,
            target: 3,
            done: false,
            xp: 15,
            coins: 4,
          },
          {
            id: 'd2',
            title: 'Marcar o check-in',
            period: 'day',
            current: 1,
            target: 1,
            done: true,
            xp: 5,
            coins: 1,
          },
        ],
        weekly: [
          {
            id: 'w1',
            title: 'Agir em 5 dias',
            period: 'week',
            current: 2,
            target: 5,
            done: false,
            xp: 60,
            coins: 15,
          },
        ],
      },
      achievements: [
        {
          id: 'a1',
          name: 'Primeiro contrato',
          description: 'x',
          unlocked: true,
          at: 'x',
          current: 1,
          target: 1,
        },
        {
          id: 'a2',
          name: 'Mente afiada',
          description: 'y',
          unlocked: false,
          at: null,
          current: 3,
          target: 10,
        },
      ],
      smallWins: { active: false, until: null, offered: true, durations: [24, 48, 72] },
    });
    const missions = w.findAll('.mission');
    expect(missions).toHaveLength(3);
    expect(missions[0]!.text()).toContain('1/3');
    expect(missions[1]!.classes()).toContain('is-done');
    expect(w.find('.achievements summary').text()).toContain('(1/2)');
    expect(w.find('.achievement.is-locked').text()).toContain('(3/10)');

    const buttons = w.findAll('.callout.is-wins .mini-btn');
    expect(buttons.map((b) => b.text())).toEqual(['24 h', '48 h', '72 h', 'Agora não']);
    await buttons[1]!.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/small-wins$/), { hours: 48 });
  });

  it('o histórico mostra ganhos e perdas ao abrir', async () => {
    http.get.mockResolvedValue([
      { kind: 'hp-change', deltas: { xp: 0, coins: 0, hp: -5 }, explanation: ['Dia sem nenhuma ação'] },
    ]);
    const w = mountWith({});
    const details = w.find<HTMLDetailsElement>('.history');
    details.element.open = true;
    await details.trigger('toggle');
    await flushPromises();
    expect(details.text()).toContain('−5 HP');
    expect(details.text()).toContain('Dia sem nenhuma ação');
  });
});
