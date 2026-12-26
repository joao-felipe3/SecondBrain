// O brasão no centro do cartão do mural: aparece em toda tarefa, com ou sem descrição.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import TaskPreview from '~/features/tasks/components/board/TaskPreview.vue';
import { isBossTask } from '~/composables/utils/bossTask';
import { classifyEntityKind } from '../../../Backend/src/rpg/rules/entity-kind.util';

vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: vi.fn().mockResolvedValue([]),
}));

let wrapper: VueWrapper | null = null;
const card = (over: Record<string, unknown> = {}) =>
  (wrapper = mount(TaskPreview, {
    props: { task: { _id: 't1', name: 'Reunir as passagens', status: 'todo', ...over } },
    global: { stubs: { TaskThreatBadge: true, SvgEffortButton: true, VImg: true } },
  }));

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe('brasão do cartão do mural', () => {
  it('aparece na tarefa com descrição, e a descrição inteira fica na dica do mouse', () => {
    const w = card({ description: 'Catalogação das passagens citadas.' });
    expect(w.get('.crest-img').attributes('alt')).toBe('Brasão de Missão');
    expect(w.get('.crest-wrapper').attributes('title')).toBe('Catalogação das passagens citadas.');
    expect(w.text()).not.toContain('Catalogação');
  });

  it('sem descrição, a dica diz o tipo da tarefa', () => {
    const w = card({ kind: 'upkeep' });
    expect(w.get('.crest-img').attributes('alt')).toBe('Brasão de Manutenção');
    expect(w.get('.crest-wrapper').attributes('title')).toBe('Manutenção');
  });

  it.each([
    ['de dificuldade 4', { difficult: 4 }, 'Brasão de Chefe de Fase'],
    ['ligada a um marco', { difficult: 1, milestoneId: 'm1' }, 'Brasão de Chefe de Fase'],
    ['comum, sem vínculo com projeto', { difficult: 3, rtmRisk: true }, 'Brasão de Missão'],
    ['de manutenção, mesmo difícil', { difficult: 4, kind: 'upkeep' }, 'Brasão de Manutenção'],
  ])('a tarefa %s já abre com o brasão certo', (_which, over, alt) => {
    expect(card(over).get('.crest-img').attributes('alt')).toBe(alt);
  });

  it('o chefe do mural é o mesmo que o Backend põe na arena', () => {
    for (const difficult of [undefined, 1, 2, 3, 4]) {
      for (const milestoneId of [undefined, 'm1']) {
        const inArena = classifyEntityKind({ difficulty: difficult, milestoneId }) === 'boss';
        expect(isBossTask({ difficult, milestoneId })).toBe(inArena);
      }
    }
  });
});
