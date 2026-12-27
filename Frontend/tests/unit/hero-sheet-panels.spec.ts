// A ficha do herói por dentro: o cartão da esquerda, as abas e o que cada uma mostra do jogo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import HeroAchievements from '~/features/hero/components/HeroAchievements.vue';
import HeroDayNotices from '~/features/hero/components/HeroDayNotices.vue';
import HeroDurabilityDetail from '~/features/hero/components/HeroDurabilityDetail.vue';
import HeroLedger from '~/features/hero/components/HeroLedger.vue';
import HeroMissions from '~/features/hero/components/HeroMissions.vue';
import HeroSheetCard from '~/features/hero/components/HeroSheetCard.vue';
import HeroSheetTabs from '~/features/hero/components/HeroSheetTabs.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetDurabilityState } from '~/composables/useDurability';
import { useSettings } from '~/composables/useSettings';
import { todayKey } from '~/composables/utils/dayKeys';
import { usePlayerStore } from '~/stores/player';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const play = vi.hoisted(() => ({ playTask: vi.fn(() => 'started') }));
vi.mock('~/composables/usePlayTask', () => play);
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));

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
const character = (over: Record<string, unknown> = {}) => {
  useCharacter().snapshot.value = { ...base, ...over } as any;
};
const simpleMode = () => {
  useSettings().settings.value = { gamificationEnabled: false } as any;
};

let wrapper: VueWrapper | null = null;

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  resetDurabilityState();
  useSettings().settings.value = null as any;
  http.get.mockReset().mockResolvedValue(null);
  http.post.mockReset();
  play.playTask.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe('o cartão do herói, à vista em qualquer aba', () => {
  const card = () => mount(HeroSheetCard, { global: { stubs } });

  it('sem o snapshot, mostra só quem ele é', () => {
    const w = card();
    expect(w.find('#hero-sheet-title').text()).toBe('Aprendiz');
    expect(w.find('.bars').exists()).toBe(false);
    expect(w.find('.purse').exists()).toBe(false);
  });

  it('mostra a vida, o modo Gentil, as moedas e o atalho da Loja', async () => {
    character();
    const player = usePlayerStore();
    player.openSheet();
    const w = card();
    expect(w.text()).toContain('modo Gentil');
    expect(w.find('.coins-value').text()).toBe('37');
    expect(w.findAll('.bar')).toHaveLength(1);
    expect(w.find('.bar').text()).toContain('30');
    expect(w.find('.bar [role="progressbar"]').attributes('aria-valuenow')).toBe('30');
    expect(w.find<HTMLElement>('.fill').element.style.width).toBe('30%');

    const shop = w.find('.shop-link');
    expect(shop.attributes('href')).toBe('/shop');
    await shop.trigger('click');
    expect(player.isSheetOpen).toBe(false);
  });

  it('mostra a sequência de dias, com a melhor marca e os congelamentos', () => {
    character({ streak: { current: 6, best: 9, today: false, freezesPerMonth: 2, freezesLeft: 1 } });
    const streak = card().find('.streak').text().replace(/\s+/g, ' ');
    expect(streak).toContain('6 dias seguidos de ação');
    expect(streak).toContain('melhor 9 · 1 congelamento no mês');
  });

  it('clicar numa barra pede o detalhe daquele vital', async () => {
    character({ energy: 70, sanity: 90 });
    const w = card();
    await w.findAll('.bar')[1]!.trigger('click');
    expect(w.emitted('vital')).toEqual([['energy']]);
  });
});

describe('as abas', () => {
  const panels = {
    HeroAchievements: true,
    HeroAlertsPanel: true,
    HeroClassSelector: true,
    HeroInventory: true,
    HeroLedger: true,
    HeroSkillTree: true,
    HeroVitalsPanel: true,
  };
  const tabs = () => {
    wrapper = mount(HeroSheetTabs, {
      global: { stubs: { ...stubs, ...panels } },
      attachTo: document.body,
    });
    return wrapper;
  };
  const names = (w: VueWrapper) => w.findAll('[role="tab"]').map((t) => t.text());
  const active = (w: VueWrapper) => w.find('[role="tab"][aria-selected="true"]').text();

  it('são cinco, e só a aberta aparece', async () => {
    character();
    const w = tabs();
    expect(names(w)).toEqual(['Hoje', 'Vitais', 'Jornada', 'Herói', 'Alertas']);
    expect(active(w)).toBe('Hoje');
    await w.find('#hero-tab-heroi').trigger('click');
    expect(usePlayerStore().sheetTab).toBe('heroi');
    expect(w.find('#hero-panel-hoje').isVisible()).toBe(false);
    expect(w.findComponent(HeroAchievements).exists()).toBe(false);
    for (const part of ['class-selector', 'inventory', 'skill-tree'])
      expect(w.find(`#hero-panel-heroi hero-${part}-stub`).exists()).toBe(true);
  });

  it('as setas trocam de aba e levam o foco junto', async () => {
    character();
    const w = tabs();
    await w.find('#hero-tab-hoje').trigger('keydown', { key: 'ArrowLeft' });
    expect(active(w)).toBe('Alertas');
    expect(document.activeElement?.id).toBe('hero-tab-alertas');
    await w.find('#hero-tab-alertas').trigger('keydown', { key: 'ArrowRight' });
    expect(active(w)).toBe('Hoje');
  });

  it('uma pergunta respondida pela metade continua lá depois de trocar de aba', async () => {
    const dayEnergy = { day: todayKey(), checkedIn: false, sleep: null, level: null, mode: 'normal' };
    character({ dayEnergy });
    const w = tabs();
    await w.find('.day-energy .option').trigger('click');
    await w.find('#hero-tab-jornada').trigger('click');
    await w.find('#hero-tab-hoje').trigger('click');
    expect(w.find('.day-energy [aria-pressed="true"]').text()).toBe('Bem');
  });

  it('no modo simples ficam só as três que não são do jogo', async () => {
    simpleMode();
    const player = usePlayerStore();
    player.openSheet('heroi');
    const w = tabs();
    expect(names(w)).toEqual(['Hoje', 'Corpo', 'Alertas']);
    expect(active(w)).toBe('Hoje');
    expect(w.text()).toContain('Como você está agora?');
    expect(w.text()).toContain('Fazer uma pausa guiada');
    expect(w.text()).not.toContain('Missões');
    await w.find('#hero-tab-corpo').trigger('click');
    expect(w.text()).toContain('Energia nos últimos 7 dias');
    expect(w.text()).toContain('Registrar peso e exercício');
    expect(w.text()).not.toContain('O corpo do herói segue');
  });
});

describe('Hoje: o que só aparece em alguns dias', () => {
  it('num dia comum não há aviso nenhum', () => {
    character();
    expect(mount(HeroDayNotices).find('.notices').exists()).toBe(false);
  });

  it('o aviso de ruído sugere uma missão profunda, e encará-la fecha a ficha', async () => {
    useTaskStore().tasks = [{ _id: 'deep1', name: 'Escrever o capítulo', status: 'todo' }] as any;
    character({
      noise: {
        trivialsToday: 6,
        warning: true,
        suggestion: { id: 'deep1', name: 'Escrever o capítulo' },
      },
    });
    const player = usePlayerStore();
    player.openSheet();
    const w = mount(HeroDayNotices);
    expect(w.find('.callout.is-noise').text()).toContain('6 tarefas triviais hoje');
    await w.find('.callout.is-noise .btn').trigger('click');
    expect(play.playTask).toHaveBeenCalledWith(expect.objectContaining({ _id: 'deep1' }));
    expect(player.isSheetOpen).toBe(false);
  });

  it('oferece as vitórias pequenas pelo tempo escolhido', async () => {
    http.post.mockResolvedValue({
      ...base,
      smallWins: { active: true, until: null, offered: false, durations: [] },
    });
    character({ smallWins: { active: false, until: null, offered: true, durations: [24, 48, 72] } });
    const w = mount(HeroDayNotices);
    const buttons = w.findAll('.callout.is-wins .btn');
    expect(buttons.map((b) => b.text())).toEqual(['24 h', '48 h', '72 h', 'Agora não']);
    await buttons[1]!.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/small-wins$/), { hours: 48 });
    expect(w.find('.callout.is-wins').text()).toContain('Encerrar agora');
  });
});

describe('Hoje: as missões', () => {
  const mission = (over: Record<string, unknown>) => ({
    id: 'd1',
    title: 'Concluir 3 tarefas',
    period: 'day',
    current: 1,
    target: 3,
    done: false,
    xp: 15,
    coins: 4,
    ...over,
  });

  it('mostra o andamento, o prêmio, a cumprida e a sorte ligada', () => {
    character({
      missions: {
        daily: [mission({}), mission({ id: 'd2', current: 1, target: 1, done: true, xp: 5, coins: 1 })],
        weekly: [mission({ id: 'w1', title: 'Agir em 5 dias', current: 2, target: 5 })],
      },
      variableRewards: { tier: 'medium', label: 'média', chance: 0.15, bonus: 0.5 },
    });
    const w = mount(HeroMissions);
    const [first, done, weekly] = w.findAll('.mission');
    expect(first!.text()).toContain('1/3');
    expect(first!.text()).toContain('+15 XP · +4 moedas');
    expect(done!.classes()).toContain('is-done');
    expect(done!.find('[aria-label="cumprida"]').text()).toBe('✓');
    expect(done!.text()).toContain('+1 moeda');
    expect(weekly!.text()).toContain('2/5');
    expect(w.find('.luck').text()).toContain('faixa média');
    expect(w.find('.luck').text()).toContain('15%');
  });

  it('nas vitórias pequenas, as do dia são as fáceis', () => {
    const smallWins = { active: true, until: null, offered: false, durations: [] };
    character({ missions: { daily: [mission({})], weekly: [] }, smallWins });
    expect(mount(HeroMissions).find('.group-title').text()).toBe('Do dia (fáceis)');
  });
});

describe('Jornada', () => {
  it('conta as conquistas e mostra quanto falta das outras', () => {
    const achievement = { description: 'x', at: null, current: 1, target: 1 };
    character({
      achievements: [
        { ...achievement, id: 'a1', name: 'Primeiro contrato', unlocked: true },
        { ...achievement, id: 'a2', name: 'Mente afiada', unlocked: false, current: 3, target: 10 },
      ],
    });
    const w = mount(HeroAchievements);
    expect(w.find('.section-head').text()).toContain('1 de 2');
    expect(w.findAll('.achievement')).toHaveLength(2);
    expect(w.find('.achievement.is-locked').text()).toContain('3/10');
    expect(w.find('.achievement:not(.is-locked)').text()).not.toContain('1/1');
  });

  const rows = async () => {
    const w = mount(HeroLedger);
    await flushPromises();
    return w.findAll('.ledger li').map((li) => ({
      what: li.find('span').text(),
      delta: li.find('strong').text(),
      loss: li.find('strong').classes('is-loss'),
      day: li.find('.day').text(),
      why: li.find('.why').exists() ? li.find('.why').text() : '',
    }));
  };
  const entry = (over: Record<string, unknown>) => ({
    kind: 'x',
    deltas: { xp: 0, coins: 0, hp: 0 },
    explanation: [],
    dayKey: todayKey(),
    ...over,
  });

  it('o extrato junta ganhos e perdas, com o nome da tarefa e os motivos embaixo', async () => {
    useTaskStore().tasks = [
      { _id: 't1', name: 'Revisar as referências' },
      { _id: 't2', name: 'Escrever o capítulo' },
    ] as any;
    http.get.mockResolvedValue([
      entry({
        deltas: { xp: 64, coins: 12, hp: 5 },
        explanation: ['Tarefa concluída', 'Tarefa difícil', '4 pomodoro(s) de esforço'],
        source: { refId: 't1' },
      }),
      entry({
        deltas: { xp: 12, coins: 0, hp: 0 },
        explanation: ['Foco completo'],
        source: { refId: 'sessao' },
        meta: { taskId: 't2' },
      }),
      entry({
        deltas: { xp: 15, coins: 4, hp: 0 },
        explanation: ['Missão cumprida: Fazer 2 focos completos'],
        source: { refId: 'd-focus-2' },
      }),
      entry({ deltas: { xp: 0, coins: 0, hp: -5 }, explanation: ['Dia sem nenhuma ação'] }),
    ]);
    expect(await rows()).toEqual([
      {
        what: 'Tarefa concluída: Revisar as referências',
        delta: '+64 XP · +12 moedas · +5 HP',
        loss: false,
        day: 'hoje',
        why: 'Tarefa difícil · 4 pomodoro(s) de esforço',
      },
      {
        what: 'Foco completo: Escrever o capítulo',
        delta: '+12 XP',
        loss: false,
        day: 'hoje',
        why: '',
      },
      {
        what: 'Missão cumprida: Fazer 2 focos completos',
        delta: '+15 XP · +4 moedas',
        loss: false,
        day: 'hoje',
        why: '',
      },
      { what: 'Dia sem nenhuma ação', delta: '−5 HP', loss: true, day: 'hoje', why: '' },
    ]);
  });

  it('sem o extrato, valem os últimos ganhos guardados no herói', async () => {
    http.get.mockRejectedValue(new Error('fora do ar'));
    usePlayerStore().recent = [
      { source: 'task-completed', sourceId: 't1', amount: 20, at: new Date().toISOString(), label: '' },
    ] as any;
    expect(await rows()).toEqual([
      { what: 'Tarefa concluída', delta: '+20 XP', loss: false, day: 'hoje', why: '' },
    ]);
  });

  it('sem nada ainda, diz como o herói ganha experiência', async () => {
    http.get.mockResolvedValue([]);
    const w = mount(HeroLedger);
    expect(w.text()).toContain('Carregando');
    await flushPromises();
    expect(w.text()).toContain('Conclua uma tarefa');
  });
});

describe('Vitais: a Durabilidade aberta', () => {
  const pillar = (value: number, calibrating = false) => ({ value, calibrating, daysWithData: 1 });
  const durability = {
    enabled: true,
    value: 32,
    pillars: { sleep: pillar(34), food: pillar(41, true), order: pillar(30) },
    damaged: true,
    bypassToday: false,
    sleepAnsweredToday: false,
    debt: null,
    holdsHeavy: false,
    noDataDays: null,
  };
  const dayEnergy = { day: todayKey(), checkedIn: false, sleep: null, level: null, mode: 'normal' };

  it('mostra os pilares e dispensa a penalidade do dia', async () => {
    http.post.mockResolvedValue({ ...durability, bypassToday: true });
    character({ durability, dayEnergy });
    const w = mount(HeroDurabilityDetail);
    expect(w.findAll('.pillar').map((p) => p.text().replace(/\s+/g, ' '))).toEqual([
      'Sono 34',
      'Alimentação calibrando 41',
      'Ordem 30',
    ]);
    expect(w.text()).toContain('Armadura avariada');
    await w.find('.is-bypass').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/bypass$/), expect.anything());
    expect(w.text()).toContain('Penalidade dispensada hoje');
  });

  it('só pergunta do sono quando a aba Hoje não pergunta', () => {
    character({ durability, dayEnergy });
    expect(mount(HeroDurabilityDetail).text()).not.toContain('Como foi seu sono?');
    character({ durability, dayEnergy, status: 'paused' });
    expect(mount(HeroDurabilityDetail).text()).toContain('Como foi seu sono?');
    character({ durability: { ...durability, sleepAnsweredToday: true }, dayEnergy, status: 'paused' });
    expect(mount(HeroDurabilityDetail).text()).not.toContain('Como foi seu sono?');
  });
});
