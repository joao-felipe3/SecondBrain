// O endereço da Academia: o projeto abre o estudo do módulo; a nota, o roteiro nele (Fase 18, itens 16 e 30).
import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { nextTick, reactive } from 'vue';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';
import AcademyPage from '~/pages/academy/index.vue';

const route = reactive<{ query: Record<string, string> }>({ query: {} });
const replace = vi.fn();
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ replace }) }));

const open = async (query: Record<string, string>) => {
  route.query = query;
  const page = mount(AcademyPage, { global: { stubs: { AcademyHall: true } } });
  await flushPromises();
  return page.getComponent(AcademyHall);
};

it('o módulo do projeto abre o estudo uma vez só; o da nota abre o roteiro, sempre que for pedido', async () => {
  const study = await open({ trilha: 't1', modulo: 'm1' });
  expect(study.props()).toMatchObject({
    firstModuleId: 'm1',
    target: { trackId: 't1', moduleId: '' },
  });
  expect(replace).toHaveBeenCalledWith({ query: { trilha: 't1' } });

  replace.mockClear();
  const road = await open({ trilha: 't1', roteiro: 'm2' });
  expect(road.props()).toMatchObject({
    firstModuleId: '',
    target: { trackId: 't1', moduleId: 'm2' },
  });
  expect(replace).not.toHaveBeenCalled();
  const asked = road.props('target');
  route.query = { trilha: 't1', roteiro: 'm2' };
  await nextTick();
  expect(road.props('target')).toEqual(asked);
  expect(road.props('target')).not.toBe(asked);
});
