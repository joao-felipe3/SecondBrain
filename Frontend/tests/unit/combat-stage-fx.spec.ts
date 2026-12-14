import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ActionSpritePlayer, {
  type SpriteManifest,
} from '../../features/hero/components/ActionSpritePlayer.vue';
import CombatStage from '../../features/hero/components/CombatStage.vue';
import { useCombatStore } from '../../stores/combat';

const ANCHORED: SpriteManifest = {
  version: 1,
  actorId: 'monsters-goblin',
  frameSize: 256,
  anchor: { x: 75, y: 150, width: 76, height: 86 },
  actions: {
    idle: { sheet: '/sprites/monsters/goblin/idle.webp', frames: 4, fps: 8, loop: true },
    defeat: { sheet: '/sprites/monsters/goblin/defeat.webp', frames: 4, fps: 8, loop: false },
  },
};

function snapshot(currentHp: number, status = 'active') {
  return {
    userId: 'default-user',
    taskId: 't-1',
    projectId: 'p-1',
    entityId: 'e-1',
    state: 'FLOW_STATE' as const,
    dps: 5,
    flowThresholdMinutes: 16,
    energyLevel: 60,
    energyRisk: 'normal',
    focusedSeconds: 1000,
    damageDealt: 0,
    interruptionCount: 0,
    focusKind: 'focus' as const,
    startedAt: null,
    interruptedAt: null,
    entity: {
      id: 'e-1',
      taskId: 't-1',
      narrativeTitle: 'Goblin do Inbox',
      kind: 'minion',
      monsterType: 'goblin',
      maxHp: 100,
      currentHp,
      status,
    },
  };
}

describe('palco do combate: escala, direção e golpes', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({}) })),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('com `height`, escala pelo corpo parado e apoia os pés na base da caixa', () => {
    const player = mount(ActionSpritePlayer, { props: { manifest: ANCHORED, height: 86, flip: true } });
    const root = player.find('.action-sprite-player');
    // corpo de 86 px no quadro mostrado com 86 px: escala 1, a caixa tem o tamanho do corpo
    expect(root.attributes('style')).toContain('width: 76px');
    expect(root.attributes('style')).toContain('height: 86px');
    expect(root.classes()).toContain('is-flipped');
    const stack = player.find('.sprite-stack').attributes('style');
    expect(stack).toContain('left: -37px'); // 76/2 - 75
    expect(stack).toContain('top: -64px'); // 86 - 150
    expect(player.find('.sprite-viewport').attributes('style')).toContain(
      'background-size: 1024px 256px',
    );
  });

  it('sem movimento, a ação que toca uma vez mostra o último quadro', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const player = mount(ActionSpritePlayer, {
      props: { manifest: ANCHORED, action: 'defeat', height: 86 },
    });
    await flushPromises();
    // 4 quadros de 256 px: o último começa em −768
    expect(player.find('.sprite-viewport').attributes('style')).toContain(
      'background-position: -768px 0px',
    );
    await player.setProps({ action: 'idle' });
    expect(player.find('.sprite-viewport').attributes('style')).toContain(
      'background-position: 0px 0px',
    );
  });

  it('pixel art: `zoom` amplia por inteiro, pés na base, sem suavizar', () => {
    const player = mount(ActionSpritePlayer, {
      props: { manifest: { ...ANCHORED, pixel: true }, zoom: 3 },
    });
    const root = player.find('.action-sprite-player');
    expect(root.classes()).toContain('is-pixel');
    expect(root.attributes('style')).toContain('width: 228px'); // 76 × 3
    expect(root.attributes('style')).toContain('height: 258px'); // 86 × 3
    const stack = player.find('.sprite-stack').attributes('style');
    expect(stack).toContain('left: -111px'); // (38 − 75) × 3
    expect(stack).toContain('top: -192px'); // (86 − 150) × 3
    expect(player.find('.sprite-viewport').attributes('style')).toContain(
      'background-size: 3072px 768px',
    );
  });

  it('sem `height`, o quadro inteiro cabe em `size` como antes', () => {
    const player = mount(ActionSpritePlayer, { props: { manifest: ANCHORED, size: 128 } });
    expect(player.find('.action-sprite-player').attributes('style')).toContain('width: 128px');
    expect(player.find('.sprite-viewport').attributes('style')).toContain(
      'background-size: 512px 128px',
    );
  });

  it('a queda de HP mostra o dano e faz o monstro piscar; o crítico aparece uma vez só', async () => {
    vi.useFakeTimers();
    const combat = useCombatStore();
    combat.applySnapshot(snapshot(100));
    const stage = mount(CombatStage);
    await flushPromises();

    combat.applyDamage({ damage: 7, dps: 5, state: 'FLOW_STATE', currentHp: 93, maxHp: 100 });
    await vi.advanceTimersByTimeAsync(20);
    expect(stage.find('.pixel-number').attributes('data-text')).toBe('−7');
    expect(stage.find('.enemy-side').classes()).toContain('is-struck');

    combat.applyCriticalStrike({
      userId: 'default-user',
      entityId: 'e-1',
      taskId: 't-1',
      source: 'checklist-step',
      damage: 25,
      currentHp: 68,
      maxHp: 100,
      defeated: false,
    });
    await vi.advanceTimersByTimeAsync(20);
    const pops = stage.findAll('.pixel-number').map((p) => p.attributes('data-text'));
    expect(pops).toEqual(['−7', 'CRÍTICO −25']);
    expect(stage.find('.pixel-arena').classes()).toContain('is-shaking');

    await vi.advanceTimersByTimeAsync(1500);
    expect(stage.findAll('.pixel-number')).toHaveLength(0);
    expect(stage.find('.enemy-side').classes()).not.toContain('is-struck');
    stage.unmount();
  });

  it('inimigo vencido: o monstro cai e o herói comemora', async () => {
    const combat = useCombatStore();
    combat.applySnapshot(snapshot(0, 'defeated'));
    const stage = mount(CombatStage);
    await flushPromises();
    const players = stage.findAllComponents(ActionSpritePlayer);
    expect(players[0]!.props('action')).toBe('victory');
    expect(players[1]!.props('action')).toBe('defeat');
    // a folha do goblin já sai virada para o herói: espelhar de novo faria o ataque ir para trás
    expect(players[1]!.props('flip')).toBeFalsy();
  });
});
