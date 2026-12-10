import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActionSpritePlayer, {
  type SpriteManifest,
} from '../../features/hero/components/ActionSpritePlayer.vue';
import CombatStage from '../../features/hero/components/CombatStage.vue';
import {
  COMBAT_STATE_MAP,
  HERO_ACTIONS,
  actorForCombat,
} from '../../features/hero/composables/heroActor';
import {
  MONSTER_ACTORS,
  monsterActionForCombat,
} from '../../features/hero/composables/monsterActors';
import { useCombatStore } from '../../stores/combat';

const SAMPLE_MANIFEST: SpriteManifest = {
  version: 1,
  actorId: 'hero-synthetic',
  frameSize: 96,
  layers: ['base'],
  actions: {
    idle: { sheet: '/sprites/synthetic/hero/idle.svg', frames: 4, fps: 4, loop: true },
    attack: { sheet: '/sprites/synthetic/hero/attack.svg', frames: 4, fps: 10, loop: false },
  },
};

describe('ActionSpritePlayer, heroActor, monsterActors & CombatStage (Fase 10, Fatia 7)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.restoreAllMocks();
  });

  it('exposes all 9 hero actions and maps COMBAT_STATE_MAP and monsterActors', () => {
    expect(HERO_ACTIONS).toEqual([
      'idle',
      'run',
      'attack',
      'defend',
      'hit',
      'victory',
      'gather',
      'flee',
      'hide',
    ]);
    expect(actorForCombat('FLOW_STATE').action).toBe('attack');
    expect(COMBAT_STATE_MAP.INTERRUPTED.pendingArt).toBe(true);

    expect(MONSTER_ACTORS.goblin.emoji).toBe('👺');
    expect(monsterActionForCombat('slime', 'FLOW_STATE')).toBe('hit');
    expect(monsterActionForCombat('goblin', 'INTERRUPTED')).toBe('attack');
  });

  it('renders sprite viewport with manifest and falls back when pendingArt is true', () => {
    const active = mount(ActionSpritePlayer, {
      props: { manifest: SAMPLE_MANIFEST, action: 'attack', pendingArt: false },
    });
    expect(active.find('.sprite-viewport').exists()).toBe(true);

    const fallback = mount(ActionSpritePlayer, {
      props: {
        manifest: SAMPLE_MANIFEST,
        action: 'idle',
        pendingArt: true,
        fallbackMode: 'emoji',
        fallbackEmoji: '🛡️',
      },
    });
    expect(fallback.find('.sprite-viewport').exists()).toBe(false);
    expect(fallback.text()).toContain('🛡️');
  });

  it('respects prefers-reduced-motion and IntersectionObserver offscreen pause', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    let ioCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
          ioCallback = cb;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    vi.stubGlobal('matchMedia', () => ({ matches: true }));

    const wrapper = mount(ActionSpritePlayer, {
      props: { manifest: SAMPLE_MANIFEST, action: 'idle' },
    });
    expect(observe).toHaveBeenCalledTimes(1);
    (ioCallback as ((entries: Array<{ isIntersecting: boolean }>) => void) | undefined)?.([
      { isIntersecting: false },
    ]);
    expect(wrapper.find('.sprite-viewport').exists()).toBe(true);
    wrapper.unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('renders CombatStage with Boss HP, FSM state and minimalist hide toggle', async () => {
    const store = useCombatStore();
    store.applySnapshot({
      userId: 'default-user',
      taskId: 't-1',
      projectId: 'p-1',
      entityId: 'e-1',
      state: 'FLOW_STATE',
      dps: 5,
      flowThresholdMinutes: 16,
      energyLevel: 60,
      energyRisk: 'normal',
      focusedSeconds: 1000,
      damageDealt: 120,
      interruptionCount: 0,
      focusKind: 'focus',
      startedAt: null,
      interruptedAt: null,
      entity: {
        id: 'e-1',
        taskId: 't-1',
        narrativeTitle: 'Dragão da Arquitetura',
        kind: 'boss',
        monsterType: 'boss',
        maxHp: 500,
        currentHp: 380,
        status: 'active',
      },
    });

    const stage = mount(CombatStage);
    expect(stage.text()).toContain('FLOW_STATE');
    expect(stage.text()).toContain('380 / 500 HP');
    expect(stage.find('.stage-arena').exists()).toBe(true);

    await stage.find('.minimal-toggle').trigger('click');
    expect(stage.find('.stage-arena').exists()).toBe(false);
  });
});
