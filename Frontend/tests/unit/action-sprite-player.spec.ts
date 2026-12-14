import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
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
import { MONSTER_ACTORS, monsterActionForCombat } from '../../features/hero/composables/monsterActors';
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
    expect(COMBAT_STATE_MAP.INTERRUPTED.pendingArt).toBe(false);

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

  it('empilha tier, arma e capa do equipamento, cada um com a sua folha e na ordem certa', async () => {
    const sheet = (name: string): SpriteManifest => ({
      version: 1,
      actorId: name,
      frameSize: 96,
      actions: { idle: { sheet: `/s/${name}.webp`, frames: 4, fps: 4, loop: true } },
    });
    const gearManifests: Record<string, SpriteManifest> = {
      '/g/tier-veterano.json': sheet('tier-veterano'),
      '/g/arma-treino.json': sheet('arma-treino'),
      '/g/arma-espada-curta.json': sheet('arma-espada-curta'),
      '/g/capa-manto-azul.json': sheet('capa-manto-azul'),
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({ ok: url in gearManifests, json: async () => gearManifests[url] })),
    );
    const manifest: SpriteManifest = {
      ...SAMPLE_MANIFEST,
      gear: {
        'tier-veterano': '/g/tier-veterano.json',
        'arma-treino': '/g/arma-treino.json',
        'arma-espada-curta': '/g/arma-espada-curta.json',
        'capa-manto-azul': '/g/capa-manto-azul.json',
      },
    };
    const layerIds = (w: ReturnType<typeof mount>) =>
      w.findAll('.gear-layer').map((l) => l.attributes('data-layer'));

    // sem nada equipado: o tier do nível e a espada de treino
    const bare = mount(ActionSpritePlayer, { props: { manifest, level: 20 } });
    await flushPromises();
    expect(layerIds(bare)).toEqual(['tier-veterano', 'arma-treino']);

    // equipado: a capa vem antes do corpo, a arma escolhida no lugar da de treino
    const dressed = mount(ActionSpritePlayer, {
      props: {
        manifest,
        level: 20,
        equipped: { arma: 'espada-curta', capa: 'manto-azul', familiar: 'gato-preto' },
      },
    });
    await flushPromises();
    expect(layerIds(dressed)).toEqual(['capa-manto-azul', 'tier-veterano', 'arma-espada-curta']);
    const order = dressed.find('.sprite-stack').element.children;
    expect(order[0]!.getAttribute('data-layer')).toBe('capa-manto-azul');
    expect(order[1]!.classList.contains('sprite-viewport')).toBe(true);

    // tier sem folha (nível 1 = aprendiz) fica só com o corpo
    const novice = mount(ActionSpritePlayer, { props: { manifest, level: 1 } });
    await flushPromises();
    expect(layerIds(novice)).toEqual(['arma-treino']);
    bare.unmount();
    dressed.unmount();
    novice.unmount();
    vi.unstubAllGlobals();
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

  it('recarrega o desenho quando o endereço do manifesto muda', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({
        ...SAMPLE_MANIFEST,
        actions: { idle: { ...SAMPLE_MANIFEST.actions.idle, sheet: `${url}.png` } },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(ActionSpritePlayer, { props: { manifestUrl: '/goblin' } });
    await flushPromises();
    expect(wrapper.find('.sprite-viewport').attributes('style')).toContain('/goblin.png');

    await wrapper.setProps({ manifestUrl: '/boss' });
    await flushPromises();
    expect(wrapper.find('.sprite-viewport').attributes('style')).toContain('/boss.png');
    wrapper.unmount();
    vi.unstubAllGlobals();
  });

  it('com redução de movimento fica parado, a não ser na bancada (forceMotion)', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const frameOf = (wrapper: ReturnType<typeof mount>) =>
      wrapper.find('.sprite-viewport').attributes('style') ?? '';

    const still = mount(ActionSpritePlayer, { props: { manifest: SAMPLE_MANIFEST, size: 96 } });
    const moving = mount(ActionSpritePlayer, {
      props: { manifest: SAMPLE_MANIFEST, size: 96, forceMotion: true },
    });
    await flushPromises();
    await vi.advanceTimersByTimeAsync(260);
    expect(frameOf(still)).toContain('background-position: 0px 0px');
    expect(frameOf(moving)).toContain('background-position: -96px 0px');
    still.unmount();
    moving.unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('no combate, sem a arte final, o herói aparece como o retrato', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({}) })),
    );
    const stage = mount(CombatStage);
    await flushPromises();
    expect(stage.find('.hero-side .hero-avatar').exists()).toBe(true);
    expect(stage.find('.hero-side .sprite-viewport').exists()).toBe(false);
    stage.unmount();
    vi.unstubAllGlobals();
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
