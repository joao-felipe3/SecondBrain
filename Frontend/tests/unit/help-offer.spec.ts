// Dias ruins: uma oferta de ajuda por vez (revisão da Fase 6).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: () => ({ get: () => http.get('/mirror/load'), post: vi.fn() }),
}));

import DurabilityPanel from '~/features/durability/components/DurabilityPanel.vue';
import HeroDayNotices from '~/features/hero/components/HeroDayNotices.vue';
import HeroDurabilityDetail from '~/features/hero/components/HeroDurabilityDetail.vue';
import LoadPanel from '~/features/mirror/components/LoadPanel.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetDurabilityState } from '~/composables/useDurability';
import { useHelpOffer } from '~/composables/useHelpOffer';
import { currentLightWeek, lightWeekOffered } from '~/composables/useLightWeek';
import { useMonitoring } from '~/composables/useMonitoring';
import { useSettings } from '~/composables/useSettings';
import { todayKey } from '~/composables/utils/dayKeys';

const offeredWins = { active: false, until: null, offered: true, durations: [24, 48, 72] };
const activeWins = { active: true, until: null, offered: false, durations: [] };
const survival = { day: todayKey(), mode: 'survival', choice: null, factor: 0.6 };
const weekOffer = { reason: 'excess', days: 7, factor: 0.7 };
const vital = { _id: 'v1', origin: 'vitals', triggerType: 'vital-critical' };

const character = (over: Record<string, unknown>) => {
  useCharacter().snapshot.value = {
    status: 'active',
    level: 2,
    xp: 150,
    coins: 0,
    hp: 80,
    maxHp: 100,
    energy: 80,
    sanity: 80,
    modifiers: [],
    ...over,
  } as any;
};
const help = () => useHelpOffer().help.value;

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  useMonitoring().interventions.value = [];
  useSettings().settings.value = null as any;
  resetDurabilityState();
  currentLightWeek.value = null;
  lightWeekOffered.value = false;
  Object.values(http).forEach((fn) => fn.mockReset());
});

describe('useHelpOffer: a ajuda da vez', () => {
  it('num dia comum não há nenhuma', () => {
    expect(help()).toBeNull();
    character({});
    expect(help()).toBeNull();
  });

  it('segue a ordem: vital crítico, Survival, o que já está ligado e, por fim, as ofertas', () => {
    character({ smallWins: offeredWins, dayEnergy: survival });
    lightWeekOffered.value = true;
    useMonitoring().interventions.value = [vital] as any;
    expect(help()).toBe('vitals');

    // respondido o aviso, vem o Survival; dispensado, a semana leve; recusada, as vitórias pequenas
    useMonitoring().interventions.value = [];
    expect(help()).toBe('survival');
    character({ smallWins: offeredWins, dayEnergy: { ...survival, choice: 'dismiss', factor: 1 } });
    expect(help()).toBe('light-week');
    lightWeekOffered.value = false;
    expect(help()).toBe('small-wins');
  });

  it('com uma ajuda ligada, as outras não são oferecidas', () => {
    character({ smallWins: activeWins });
    lightWeekOffered.value = true;
    expect(help()).toBe('small-wins');

    character({ smallWins: offeredWins });
    lightWeekOffered.value = false;
    currentLightWeek.value = { from: todayKey(), to: todayKey(), factor: 0.7 };
    expect(help()).toBe('light-week');
  });

  it('a pausa do foco longo não é ajuda de dia ruim, nem o Survival de outro dia', () => {
    useMonitoring().interventions.value = [{ ...vital, triggerType: 'ultradian-break' }] as any;
    character({ dayEnergy: { ...survival, day: '2020-01-01' } });
    expect(help()).toBeNull();
  });

  it('uma sugestão desligada não segura a vez', () => {
    character({ smallWins: offeredWins });
    useSettings().settings.value = { mutedSuggestions: ['small-wins'] } as any;
    expect(help()).toBeNull();
  });
});

describe('nas telas', () => {
  const debt = {
    enabled: true,
    value: 32,
    pillars: {},
    damaged: true,
    bypassToday: false,
    sleepAnsweredToday: true,
    debt: {
      weakestPillars: ['sleep'],
      suggestions: [{ taskId: null, pillar: 'sleep', title: 'Deitar cedo' }],
    },
    holdsHeavy: false,
    noDataDays: 4,
  };
  /** A ficha oferece as vitórias pequenas na aba Hoje e mostra a dívida na aba Vitais. */
  const sheet = () =>
    mount({
      components: { HeroDayNotices, HeroDurabilityDetail },
      template: '<div><HeroDayNotices /><HeroDurabilityDetail /></div>',
    });

  it('a ficha mostra uma oferta por vez, sem esconder a dispensa da penalidade', async () => {
    character({ durability: debt, smallWins: offeredWins });
    const w = sheet();
    expect(w.find('.is-wins').exists()).toBe(true);
    expect(w.find('.is-debt').exists()).toBe(false);
    expect(w.find('.no-data-note').exists()).toBe(false);
    expect(w.find('.is-bypass').exists()).toBe(true);

    character({ durability: debt, smallWins: offeredWins, dayEnergy: survival });
    await flushPromises();
    expect(w.find('.is-wins').exists()).toBe(false);
    expect(w.find('.is-debt').exists()).toBe(false);

    character({ durability: debt });
    await flushPromises();
    expect(w.find('.is-debt').exists()).toBe(true);
  });

  it('o modo já ligado continua com o botão de encerrar', () => {
    character({ smallWins: activeWins, dayEnergy: survival });
    expect(sheet().find('.is-wins').text()).toContain('Encerrar agora');
  });

  it('quem abre o painel da Durabilidade vê a dívida mesmo com outra ajuda na vez', () => {
    character({ smallWins: offeredWins });
    const w = mount(DurabilityPanel, { props: { state: debt as any } });
    expect(w.find('.is-debt').exists()).toBe(true);
  });

  it('a semana leve espera o Survival e solta a vez ao fechar o painel', async () => {
    http.get.mockResolvedValue({
      data: {
        status: 'learning',
        days: 0,
        worked: 0,
        needDays: 28,
        needWorked: 10,
        byType: [],
        lightWeek: { active: null, offer: weekOffer },
      },
      error: null,
    });
    character({ smallWins: offeredWins });
    const w = mount(LoadPanel);
    await flushPromises();
    expect(help()).toBe('light-week');
    w.unmount();
    expect(help()).toBe('small-wins');
  });
});
