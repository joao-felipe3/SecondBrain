import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import HeroSkillTree, { type SkillTreeSnapshot } from '../../features/hero/components/HeroSkillTree.vue';

describe('HeroSkillTree (Fase 10, Fatia 5)', () => {
  it('renders active, unlockable and evidence-locked nodes across 3 branches', () => {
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
          description: 'Reduz em 2 min o limiar para FLOW_STATE.',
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
          description: 'Absorve a 1ª interrupção do dia.',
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
          description: '+10% XP em Combo de Âncora.',
          evidence: { minDeepQuests: 2 },
          unlocked: false,
          prereqMet: true,
          evidenceMet: true,
          canUnlock: true,
        },
      ],
    };

    const wrapper = mount(HeroSkillTree, { props: { initialTree } });
    const text = wrapper.text();
    expect(text).toContain('Pontos disponíveis: 2');
    expect(text).toContain('Fluxo Acelerado');
    expect(text).toContain('Ativa');
    expect(text).toContain('Escudo de Concentração');
    expect(text).toContain('Bloqueada');
    expect(text).toContain('Eco da Âncora');
    expect(text).toContain('Desbloquear (1 pt)');

    const buttons = wrapper.findAll('button.node-btn');
    expect(buttons).toHaveLength(2);
    expect((buttons[0]!.element as HTMLButtonElement).disabled).toBe(true);
    expect((buttons[1]!.element as HTMLButtonElement).disabled).toBe(false);
  });
});
