import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudyTaskButton from '~/features/academy/components/StudyTaskButton.vue';
import { resetStudyLinks } from '~/features/academy/composables/useStudyLinks';

const asked: string[] = [];
let answer: unknown = null;
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => ({
    get: async () => {
      asked.push(url);
      return { data: answer, error: answer ? null : new Error('fora do ar') };
    },
  }),
}));

const NuxtLink = { template: '<a :href="to"><slot /></a>', props: ['to'] };
async function button(task: Record<string, unknown>) {
  const shown = mount(StudyTaskButton, {
    props: { task: task as never },
    global: { stubs: { NuxtLink } },
  });
  await flushPromises();
  return shown;
}
const link = (moduleId: string, taskId: string | null, packageId: string | null) => ({
  trackId: 't1',
  moduleId,
  taskId,
  packageId,
});

beforeEach(() => {
  asked.length = 0;
  answer = [link('m1', 'a', null), link('m2', null, 'pacote')];
  resetStudyLinks();
});

describe('o botão de estudar na tarefa', () => {
  it('abre o módulo da própria tarefa ou o do pacote dela', async () => {
    const own = await button({ _id: 'a', status: 'todo', parentWbsNodeId: 'pacote' });
    expect(own.get('a').attributes('href')).toBe('/academy?trilha=t1&modulo=m1');
    expect(own.text()).toBe('Estudar este módulo');

    const inPackage = await button({ _id: 'b', status: 'doing', parentWbsNodeId: 'pacote' });
    expect(inPackage.get('a').attributes('href')).toBe('/academy?trilha=t1&modulo=m2');
    expect(asked).toEqual(['/academy/task-links']); // uma lista inteira faz um pedido só
  });

  it('não aparece em tarefa comum, na concluída nem sem resposta do servidor', async () => {
    expect((await button({ _id: 'c', status: 'todo' })).find('a').exists()).toBe(false);
    expect((await button({ _id: 'a', status: 'done' })).find('a').exists()).toBe(false);

    resetStudyLinks();
    answer = null;
    expect((await button({ _id: 'a', status: 'todo' })).find('a').exists()).toBe(false);
  });
});
