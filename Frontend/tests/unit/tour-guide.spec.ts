import { mount, flushPromises } from '@vue/test-utils';
import { nextTick, reactive, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TourGuide from '~/features/tour/components/TourGuide.vue';
import { TOUR_KEY } from '~/features/tour/composables/useTour';

const world = vi.hoisted(() => ({}) as Record<string, any>);
vi.mock('~/stores/task', () => ({ useTaskStore: () => world.store }));
vi.mock('~/composables/usePomodoro', () => ({
  usePomodoro: () => ({ isIdle: world.isIdle, state: world.timer }),
}));
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/' }),
  useRouter: () => ({ push: world.push }),
}));
vi.mock('~/composables/ui/usePhoneLayout', () => ({
  usePhoneLayout: () => ({ isPhone: ref(world.phone) }),
}));

const saved = () => JSON.parse(localStorage.getItem(TOUR_KEY) ?? 'null');
const click = async (wrapper: ReturnType<typeof mount>, text: string) => {
  await wrapper
    .findAll('button')
    .find((button) => button.text() === text)!
    .trigger('click');
  await flushPromises();
};

let wrapper: ReturnType<typeof mount>;

async function open() {
  wrapper = mount(TourGuide);
  await flushPromises();
  return wrapper;
}

/** A lista de missões chegou do servidor. */
async function loaded(tasks: object[] = []) {
  world.store.tasks = tasks;
  world.store.lastLoadedAt = 1;
  await flushPromises();
}

describe('TourGuide', () => {
  beforeEach(() => {
    localStorage.clear();
    world.phone = true;
    world.push = vi.fn();
    world.store = reactive({ tasks: [], lastLoadedAt: 0, loadTasks: vi.fn() });
    world.isIdle = ref(true);
    world.timer = ref({ taskId: null });
  });
  afterEach(() => wrapper.unmount());

  it('se oferece quando nunca foi visto e não há missão', async () => {
    await open();
    expect(wrapper.text()).toBe('');
    await loaded();
    expect(wrapper.text()).toContain('Eu sou o Foguinho');
  });

  it('não aparece para quem já tem missões', async () => {
    await open();
    await loaded([{ _id: 'a' }]);
    expect(wrapper.text()).toBe('');
    expect(saved()).toBeNull();
  });

  it('não volta depois de dispensado', async () => {
    await open();
    await loaded();
    await click(wrapper, 'Agora não');
    expect(saved()).toEqual({ step: 'done' });
    wrapper.unmount();
    world.store.lastLoadedAt = 0;
    await open();
    await loaded();
    expect(wrapper.text()).toBe('');
  });

  it('avança conforme a pessoa cria, foca e conclui', async () => {
    await open();
    await loaded();
    await click(wrapper, 'Vamos');
    expect(wrapper.text()).toContain('Passo 1 de 3');

    world.store.tasks = [{ _id: 'nova' }];
    await flushPromises();
    expect(saved()).toEqual({ step: 'focus', taskId: 'nova' });

    world.timer.value = { taskId: 'nova' };
    world.isIdle.value = false;
    await flushPromises();
    expect(saved().step).toBe('running');
    await click(wrapper, 'Entendi');
    expect(wrapper.text()).toContain('Cumprida');

    world.store.tasks = [{ _id: 'nova', isConcluded: true }];
    await nextTick();
    expect(saved()).toEqual({ step: 'finale' });
    await click(wrapper, 'Fechar');
    expect(wrapper.text()).toBe('');
  });

  it('no computador, leva ao Mural', async () => {
    world.phone = false;
    await open();
    await loaded();
    await click(wrapper, 'Vamos');
    await click(wrapper, 'Ir ao Mural');
    expect(world.push).toHaveBeenCalledWith('/tasks');
  });

  it('sem missão criada, pular o passo leva ao fim', async () => {
    await open();
    await loaded();
    await click(wrapper, 'Vamos');
    await click(wrapper, 'Pular passo');
    expect(saved()).toEqual({ step: 'finale' });
  });
});
