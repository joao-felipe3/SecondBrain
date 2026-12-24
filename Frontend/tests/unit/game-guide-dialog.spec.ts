import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import GameGuideDialog from '~/features/settings/components/GameGuideDialog.vue';
import SettingsDialog from '~/features/settings/components/SettingsDialog.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const MAP = {
  version: 1,
  coreDrives: { 2: 'Desenvolvimento e realização', 8: 'Perda e evitação' },
  balance: { white: 1, black: 1 },
  mechanics: [
    {
      id: 'xp',
      name: 'XP por impacto',
      description: 'Difícil vale mais.',
      drives: [2],
      hat: 'white',
      intensity: 'medium',
      howToTurnOff: 'Pausar o jogo.',
      brain: 'left',
    },
    {
      id: 'hp',
      name: 'Vida',
      description: 'Cai devagar.',
      drives: [8],
      hat: 'black',
      intensity: 'low',
      howToTurnOff: 'Modo Gentil.',
    },
  ],
};
const RULES = { version: 3, tuning: { taskBaseXp: 10, keyTaskBonus: 0.2, maxHp: 100 } };

// o v-dialog vira uma div simples: o conteúdo aparece direto
const stubs = {
  'v-dialog': { template: '<div><slot /></div>' },
  ScrollPanel: {
    template: '<section><slot /><slot name="footer" /></section>',
    props: ['title', 'subtitle'],
  },
};

beforeEach(() => {
  http.get.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('GameGuideDialog', () => {
  it('não busca nada enquanto fechado', () => {
    mount(GameGuideDialog, { props: { modelValue: false }, global: { stubs } });
    expect(http.get).not.toHaveBeenCalled();
  });

  it('mostra cada mecânica com o chapéu, a motivação e como desligar, e a tabela das regras', async () => {
    http.get.mockImplementation(async (url: string) => (url === '/game/rules' ? RULES : MAP));
    const w = mount(GameGuideDialog, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();

    expect(http.get).toHaveBeenCalledWith('/game/motivation-map');
    expect(http.get).toHaveBeenCalledWith('/game/rules');
    const items = w.findAll('.gg-mechanic');
    expect(items).toHaveLength(2);
    expect(items[0]!.text()).toContain('White Hat');
    expect(items[0]!.text()).toContain('Desenvolvimento e realização');
    expect(items[0]!.text()).toContain('Left Brain (extrínseca)');
    expect(items[1]!.text()).toContain('Black Hat');
    expect(items[1]!.text()).toContain('Modo Gentil.');
    expect(w.text()).toContain('versão 3');
    expect(w.text()).toContain('+20%');
    expect(w.text()).toContain('100 HP');
  });

  it('avisa quando não consegue carregar', async () => {
    http.get.mockRejectedValue(new Error('offline'));
    const w = mount(GameGuideDialog, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    expect(w.text()).toContain('Não foi possível carregar as regras');
  });

  it('o botão Fechar pede para fechar', async () => {
    http.get.mockImplementation(async (url: string) => (url === '/game/rules' ? RULES : MAP));
    const w = mount(GameGuideDialog, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    await w.find('.gg-close').trigger('click');
    expect(w.emitted('update:modelValue')).toEqual([[false]]);
  });
});

describe('SettingsDialog: seção Jogo', () => {
  it('começa com o jogo ligado e sem pausa, e o guia fechado', () => {
    http.get.mockResolvedValue({});
    const w = mount(SettingsDialog, {
      props: { userId: 'u' },
      global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
    });
    const vm = w.vm as any;
    expect(vm.localSettings).toMatchObject({ gamificationEnabled: true, gamificationPaused: false });
    expect(vm.guideOpen).toBe(false);
  });

  it('mostra os controles do HP só quando a perda pode acontecer', () => {
    http.get.mockResolvedValue({});
    const vm = mount(SettingsDialog, {
      props: { userId: 'u' },
      global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
    }).vm as any;
    expect(vm.localSettings).toMatchObject({
      penaltiesEnabled: false,
      gentleMode: false,
      hpGraceHours: 48,
      hpLossPerDay: 5,
    });
    expect(vm.penaltiesActive).toBe(false);
    vm.localSettings.penaltiesEnabled = true;
    expect(vm.penaltiesActive).toBe(true);
    vm.localSettings.gentleMode = true;
    expect(vm.penaltiesActive).toBe(false);
    vm.localSettings.gentleMode = false;
    vm.localSettings.penaltiesEnabled = false;
    expect(vm.penaltiesActive).toBe(false);
    vm.localSettings.penaltiesEnabled = true;
    vm.localSettings.gamificationEnabled = false;
    expect(vm.penaltiesActive).toBe(false);
  });

  it('explica cada faixa da sorte e o bônus do foco profundo', () => {
    http.get.mockResolvedValue({});
    const vm = mount(SettingsDialog, {
      props: { userId: 'u' },
      global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
    }).vm as any;
    expect(vm.localSettings).toMatchObject({
      variableRewardsTier: 'off',
      lootDropsEnabled: true,
      deepFocusBonus: 50,
      rewardWeightEffort: 100,
      rewardWeightFocus: 100,
      noiseWarnings: false,
    });
    expect(vm.tierNote('off')).toContain('Sem sorteio');
    expect(vm.tierNote('high')).toContain('o dobro');
    expect(vm.tierNote('???')).toBe('');
    expect([vm.bonusText(0), vm.bonusText(50)]).toEqual(['desligado', '+50%']);
    expect(vm.rewardsOpen).toBe(false);
  });

  it('escreve o período de graça em horas e dias', () => {
    http.get.mockResolvedValue({});
    const vm = mount(SettingsDialog, {
      props: { userId: 'u' },
      global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
    }).vm as any;
    expect([vm.graceText(48), vm.graceText(24), vm.graceText(36)]).toEqual([
      '48 h (2 dias)',
      '24 h (1 dia)',
      '36 h',
    ]);
  });
});

describe('GameGuideDialog: mapa dos impulsos', () => {
  const open = async () => {
    http.get.mockImplementation(async (url: string) => (url === '/game/rules' ? RULES : MAP));
    const w = mount(GameGuideDialog, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    return w;
  };

  it('mostra os 8 impulsos com quantas mecânicas usam cada um', async () => {
    const w = await open();
    expect(w.findAll('.gg-drive')).toHaveLength(8);
    const accomplishment = w.findAll('.gg-drive')[1]!;
    expect(accomplishment.text()).toContain('Desenvolvimento e realização');
    expect(accomplishment.findAll('.is-white')).toHaveLength(1);
    expect(w.findAll('.gg-drive')[7]!.findAll('.is-black')).toHaveLength(1);
  });

  it('tocar num impulso filtra as mecânicas; tocar de novo ou "ver todas" volta', async () => {
    const w = await open();
    await w.findAll('.gg-drive')[7]!.trigger('click');
    expect(w.findAll('.gg-mechanic')).toHaveLength(1);
    expect(w.find('.gg-mechanic').text()).toContain('Vida');
    await w.find('.gg-clear').trigger('click');
    expect(w.findAll('.gg-mechanic')).toHaveLength(2);
  });

  it('a barra de equilíbrio divide White Hat e Black Hat', async () => {
    const w = await open();
    expect(w.find('.gg-balance-bar .is-white').text()).toBe('1');
    expect(w.find('.gg-balance-bar .is-black').text()).toBe('1');
  });
});
