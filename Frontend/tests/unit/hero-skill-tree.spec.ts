import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HeroSkillTree, { type SkillTreeSnapshot } from '../../features/hero/components/HeroSkillTree.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const initialTree: SkillTreeSnapshot = {
  version: 1,
  level: 3,
  totalPoints: 3,
  availablePoints: 2,
  unlockedSkillIds: ['focus_quick_flow'],
  evidence: { deepQuests: 4, makerBlocks: 1, activeDays: 5 },
  nodes: [
    {
      id: 'focus_quick_flow',
      branch: 'focus',
      branchLabel: 'Foco',
      name: 'Fluxo Acelerado',
      description: 'No foco, o Fluxo começa 2 minutos antes.',
      evidence: { minDeepQuests: 3 },
      unlocked: true,
      prereqMet: true,
      evidenceMet: true,
      canUnlock: false,
    },
    {
      id: 'focus_interruption_shield',
      branch: 'focus',
      branchLabel: 'Foco',
      name: 'Escudo de Concentração',
      description: 'A primeira interrupção do dia não para o combate.',
      requires: 'focus_quick_flow',
      evidence: { minMakerBlocks: 2 },
      unlocked: false,
      prereqMet: true,
      evidenceMet: false,
      canUnlock: false,
    },
    {
      id: 'exec_anchor_extend',
      branch: 'execution',
      branchLabel: 'Execução',
      name: 'Eco da Âncora',
      description: 'Tarefas feitas no Combo rendem 10% a mais de XP.',
      evidence: { minDeepQuests: 2 },
      unlocked: false,
      prereqMet: true,
      evidenceMet: true,
      canUnlock: true,
    },
  ],
};

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
});

describe('HeroSkillTree (Fase 10, Fatia 5)', () => {
  const show = () => mount(HeroSkillTree, { props: { initialTree } });
  const nodes = (w: ReturnType<typeof show>) => w.findAll('.skill-node');
  const button = (w: ReturnType<typeof show>) => w.find<HTMLButtonElement>('button.node-btn');

  it('renders active, unlockable and evidence-locked nodes across 3 branches', () => {
    const w = show();
    expect(w.text()).toContain('Pontos disponíveis: 2');
    expect(w.findAll('.branch-name').map((b) => b.text())).toEqual(['Foco', 'Execução', 'Consistência']);
    expect(nodes(w).map((n) => n.attributes('aria-label'))).toEqual([
      'Fluxo Acelerado, ativa',
      'Escudo de Concentração, bloqueada',
      'Eco da Âncora, desbloqueável',
    ]);
  });

  it('opens on the skill that can be unlocked and explains the chosen one', async () => {
    const w = show();
    const detail = () => w.find('#hero-skill-detail').text();
    expect(detail()).toContain('Eco da Âncora');
    expect(detail()).toContain('Tarefas difíceis ou longas: 2/2');
    expect(button(w).text()).toBe('Desbloquear (1 pt)');
    expect(button(w).element.disabled).toBe(false);

    await nodes(w)[1]!.trigger('click');
    expect(detail()).toContain('A primeira interrupção do dia não para o combate.');
    expect(detail()).toContain('Blocos Maker: 1/2');
    expect(button(w).element.disabled).toBe(true);

    await nodes(w)[0]!.trigger('click');
    expect(detail()).toContain('Ativa');
    expect(button(w).exists()).toBe(false);
  });

  it('unlocks with the button and stays on the same skill', async () => {
    http.post.mockResolvedValue({
      ...initialTree,
      availablePoints: 1,
      nodes: initialTree.nodes.map((n) =>
        n.id === 'exec_anchor_extend' ? { ...n, unlocked: true, canUnlock: false } : n,
      ),
    });
    const w = show();
    await button(w).trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/skills\/unlock$/), {
      skillId: 'exec_anchor_extend',
    });
    expect(w.find('#hero-skill-detail').text()).toContain('Eco da Âncora');
    expect(w.find('.node-status').text()).toBe('Ativa');
    expect(w.text()).toContain('Pontos disponíveis: 1');
  });
});
