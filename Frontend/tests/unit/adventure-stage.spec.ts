import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import CombatStage from '~/features/hero/components/CombatStage.vue';
import SceneFamiliar from '~/features/hero/components/SceneFamiliar.vue';
import { echoAt, familiarFor } from '~/features/adventure/composables/useForestStage';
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
  localStorage.clear();
});

describe('Floresta no palco do foco, na arte antiga', () => {
  beforeEach(() => localStorage.setItem('secondbrain:stage:art', 'antiga'));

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

describe('Arte nova na tela de foco', () => {
  it('é a que aparece: herói e monstro novos, na trilha, fora e dentro da floresta', async () => {
    for (const task of ['t1', 't2']) {
      resetAdventureState();
      http.get.mockResolvedValue(campaign('hunt', 2));
      const stage = await open(task);
      expect(sheets(stage)[0]).toContain('hero/aprendiz-pl');
      expect(sheets(stage)[1]).toContain('monsters/goblin-pl');
      expect(scenery(stage)).toContain('trilha-px.webp');
      stage.unmount();
    }
  });

  it('o chefe é o Grolm, na arena dele', async () => {
    http.get.mockResolvedValue(campaign('hunt', 6));
    const stage = await open('t1');
    expect(sheets(stage)[1]).toContain('monsters/grolm-px');
    expect(scenery(stage)).toContain('floresta-chefe-px.webp');
    stage.unmount();
  });

  it('o familiar da história acompanha o foco com quest, e só ele', async () => {
    http.get.mockResolvedValue({
      ...campaign('hunt'),
      region: 'swamp',
      marks: ['chama-seguida'],
    });
    const quest = await open('t1');
    expect(quest.findComponent(SceneFamiliar).props('familiar')).toBe('foguinho');
    quest.unmount();

    const other = await open('t2');
    expect(other.findComponent(SceneFamiliar).exists()).toBe(false);
    other.unmount();
  });

  it('cada região tem o seu familiar', () => {
    expect(familiarFor('forest')).toBe('gato');
    expect(familiarFor('mines')).toBe('gato');
    expect(familiarFor('swamp')).toBe('sapinho');
    expect(familiarFor('swamp', ['chama-seguida'])).toBe('foguinho');
    expect(familiarFor('ruins')).toBe('livrinho');
    expect(familiarFor('salao')).toBe('gato');
  });

  it('os Ecos pedem nível, menos no Salão', () => {
    expect(echoAt('forest', 3, 4)).toBe(false);
    expect(echoAt('forest', 3, 5)).toBe(true);
    expect(echoAt('forest', 4, 5)).toBe(false);
    expect(echoAt('salao', 4, 1)).toBe(true);
  });

  it('a coleta continua sem monstro', async () => {
    http.get.mockResolvedValue(campaign('gather'));
    const stage = await open('t1');
    expect(actions(stage)).toEqual(['run', 'run']);
    expect(stage.findAll('.gh-spot')).toHaveLength(4);
    stage.unmount();
  });

  it('o botão volta à arte antiga e a escolha fica guardada', async () => {
    http.get.mockResolvedValue(campaign('gather'));
    const stage = await open('t2');
    const toggle = () => stage.findAll('button').find((b) => b.text().startsWith('Arte'))!;
    await toggle().trigger('click');
    await flushPromises();
    expect(scenery(stage)).toContain('masmorra-focus.webp');
    expect(toggle().text()).toBe('Arte nova');
    expect(localStorage.getItem('secondbrain:stage:art')).toBe('antiga');
    stage.unmount();
  });
});
