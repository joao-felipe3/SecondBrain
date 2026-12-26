// O brasão no centro do cartão do mural: aparece em toda tarefa, com ou sem descrição.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import TaskPreview from '~/features/tasks/components/board/TaskPreview.vue';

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
});
