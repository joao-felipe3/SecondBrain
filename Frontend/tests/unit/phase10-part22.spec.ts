import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import GuildTopBanner from '../../features/hall/components/GuildTopBanner.vue';
import CombatStage from '../../features/hero/components/CombatStage.vue';
import PushSettingsSection from '../../features/settings/components/PushSettingsSection.vue';
import { useCombatStore } from '../../stores/combat';

const mockCharRef = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('~/composables/useCharacter', () => ({
  currentCharacter: ref(null),
  __setMockChar: (v: unknown) => {
    mockCharRef.value = v;
  },
}));

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    apiBase: 'http://localhost:3000',
    fetch: vi.fn(),
    get: apiMocks.get,
    post: apiMocks.post,
    patch: vi.fn(),
    remove: vi.fn(),
  }),
}));

vi.mock('~/composables/useCombatSocket', () => ({
  useCombatSocket: () => ({
    connect: vi.fn(),
    refreshState: vi.fn().mockResolvedValue(undefined),
  }),
}));

describe('Regressão Fase 10 Parte 2.2 Frontend', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mostra campos manuais de horário de silêncio em PushSettingsSection', () => {
    const wrapper = mount(PushSettingsSection, {
      props: {
        accent: '#d97706',
        settings: {
          silenceNotifications: false,
          pushNotificationsEnabled: true,
          notifySessionEnd: true,
          notifyAnchors: 'all',
          notifyKitchen: true,
          notifyVigil: true,
          monitoringEnabled: true,
          quietHoursUseRoutineSleep: false,
          quietHoursStart: 1320,
          quietHoursEnd: 420,
        },
      },
      global: {
        stubs: { 'v-checkbox': true },
      },
    });
    expect(wrapper.find('.quiet-hours-manual').exists()).toBe(true);
    expect(wrapper.findAll('.quiet-time-input')).toHaveLength(2);
  });

  it('destaca habilidades desbloqueadas e alerta de energia baixa em CombatStage', async () => {
    const mod = await import('~/composables/useCharacter');
    (mod.currentCharacter as { value: unknown }).value = {
      unlockedSkillIds: ['exec_tactical_break', 'mind_flow'],
    };
    const combat = useCombatStore();
    combat.energyLevel = 20;
    combat.energyRisk = 'high';
    combat.entity = {
      id: 'ent-1',
      taskId: 'task-boss-1',
      kind: 'boss',
      monsterType: 'boss',
      narrativeTitle: 'Dragão do Prazo',
      maxHp: 100,
      currentHp: 100,
      status: 'active',
    };
    apiMocks.post.mockResolvedValue({ applied: true, steps: ['Passo 1', 'Passo 2'] });

    const wrapper = mount(CombatStage, {
      global: {
        stubs: {
          ActionSpritePlayer: true,
          HeroAvatar: true,
        },
      },
    });
    expect(wrapper.text()).toContain('2 habilidades');
    expect(wrapper.text()).toContain('Energia baixa (20%)');

    const tacticalBtn = wrapper.find('.tactical-btn');
    expect(tacticalBtn.exists()).toBe(true);
    await tacticalBtn.trigger('click');
    await flushPromises();

    expect(apiMocks.post).toHaveBeenCalledWith('/combat/tactical-break/default-user', {
      taskId: 'task-boss-1',
    });
    expect(wrapper.text()).toContain('Passo 1 → Passo 2');
  });

  it('exibe aviso de nova crônica no Saguão (GuildTopBanner)', async () => {
    apiMocks.get.mockResolvedValue({ hasRecentBardChronicle: true, entries: [{ _id: 'c1' }] });
    const wrapper = mount(GuildTopBanner, {
      props: { isMuted: false },
      global: {
        stubs: {
          HeroPortraitMedallion: true,
          NuxtLink: { template: '<a><slot /></a>' },
        },
      },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('Nova crônica!');
  });
});
