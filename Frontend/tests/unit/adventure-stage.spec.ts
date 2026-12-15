import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import CombatStage from '~/features/hero/components/CombatStage.vue';
import { resetAdventureState } from '~/features/adventure/composables/useAdventure';
import { useCombatStore } from '~/stores/combat';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const campaign = (kind: 'gather' | 'hunt', focusDone = 0) => ({
  focusDone,
  length: 8,
  herbs: 2,
  potions: 0,
  lampLit: false,
  quest: { kind, taskId: 't1' },
  camp: null,
  decision: null,
  ending: null,
});

async function open(questTaskId: string | null) {
  const stage = mount(CombatStage, { props: { focusPresentation: true, questTaskId } });
  await flushPromises();
  return stage;
}
const actions = (stage: Awaited<ReturnType<typeof open>>) =>
  stage.findAllComponents(ActionSpritePlayer).map((p) => p.props('action'));
const sheets = (stage: Awaited<ReturnType<typeof open>>) =>
  stage.findAllComponents(ActionSpritePlayer).map((p) => p.props('manifestUrl') as string);
const scenery = (stage: Awaited<ReturnType<typeof open>>) =>
  stage.find('.pixel-arena').attributes('style');

beforeEach(() => {
  setActivePinia(createPinia());
  resetAdventureState();
  http.get.mockReset();
  http.post.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, json: async () => ({}) })),
  );
});

describe('Floresta no palco do foco', () => {
  it('coleta: o herói colhe a erva de mana, sem monstro na frente', async () => {
    http.get.mockResolvedValue(campaign('gather'));
    const stage = await open('t1');
    // o herói sai andando até a primeira erva do chão
    expect(actions(stage)).toEqual(['run']);
    expect(stage.findAll('.gh-spot')).toHaveLength(4);
    expect(scenery(stage)).toContain('floresta-foco.webp');
    expect(stage.text()).toContain('Colhendo na floresta');
    stage.unmount();
  });

  it('coleta interrompida: o monstro da região aparece', async () => {
    http.get.mockResolvedValue(campaign('gather'));
    const stage = await open('t1');
    useCombatStore().state = 'INTERRUPTED';
    await flushPromises();
    expect(sheets(stage)).toHaveLength(2);
    expect(sheets(stage)[1]).toContain('monsters/slime-focus-px');
    expect(actions(stage)[0]).not.toBe('gather');
    stage.unmount();
  });

  it('caça: luta com o monstro da região, que muda quando os goblins entram na história', async () => {
    http.get.mockResolvedValue(campaign('hunt'));
    const early = await open('t1');
    expect(sheets(early)[1]).toContain('monsters/slime-focus-px');
    expect(early.find('.gh-spot').exists()).toBe(false);
    early.unmount();

    resetAdventureState();
    http.get.mockResolvedValue(campaign('hunt', 2));
    const later = await open('t1');
    expect(sheets(later)[1]).toContain('monsters/goblin-focus-px');
    later.unmount();
  });

  it('o sétimo foco é a luta contra o chefe', async () => {
    http.get.mockResolvedValue(campaign('hunt', 6));
    const stage = await open('t1');
    expect(sheets(stage)[1]).toContain('monsters/chief-focus-px');
    stage.unmount();
  });

  it('outra tarefa: o combate segue na masmorra, como antes', async () => {
    http.get.mockResolvedValue(campaign('gather'));
    const stage = await open('t2');
    expect(sheets(stage)).toHaveLength(2);
    expect(scenery(stage)).toContain('masmorra-focus.webp');
    expect(stage.find('.gh-spot').exists()).toBe(false);
    stage.unmount();
  });
});
