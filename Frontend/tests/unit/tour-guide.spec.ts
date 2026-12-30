import { mount, flushPromises } from '@vue/test-utils';
import { nextTick, reactive, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TourGuide from '~/features/tour/components/TourGuide.vue';
import { CHAPTERS } from '~/features/tour/composables/chapters';
import { CHAPTERS_KEY, TOUR_KEY } from '~/features/tour/composables/useTour';

const world = vi.hoisted(() => ({}) as Record<string, any>);
vi.mock('~/stores/task', () => ({ useTaskStore: () => world.store }));
vi.mock('~/composables/usePomodoro', () => ({
  usePomodoro: () => ({ isIdle: world.isIdle, state: world.timer }),
}));
vi.mock('~/composables/useGameSwitch', () => ({ useGameOn: () => ref(world.game) }));
vi.mock('vue-router', () => ({
  useRoute: () => world.route,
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
    world.game = true;
    world.route = reactive({ path: '/' });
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

  const chapters = () => JSON.parse(localStorage.getItem(CHAPTERS_KEY) ?? 'null');

  it('na primeira visita à sala, oferece o capítulo e passa fala por fala', async () => {
    world.route.path = '/tasks';
    await open();
    await loaded([{ _id: 'a' }]);
    expect(wrapper.text()).toContain('Missões a fundo');
    await click(wrapper, 'Mostrar');
    const total = CHAPTERS[0]!.steps.length;
    for (let i = 1; i < total; i += 1) await click(wrapper, 'Próximo');
    expect(wrapper.text()).toContain(`${total} de ${total}`);
    await click(wrapper, 'Fechar');
    expect(chapters().seen).toEqual(['missoes']);
    expect(wrapper.text()).toBe('');
  });

  it('capítulo recusado não se oferece de novo', async () => {
    world.route.path = '/projects';
    await open();
    await loaded([{ _id: 'a' }]);
    await click(wrapper, 'Agora não');
    expect(chapters().seen).toEqual(['organizar']);
    expect(wrapper.text()).toBe('');
  });

  it('a fala de outra sala oferece ir até ela', async () => {
    world.route.path = '/calendar';
    await open();
    await loaded([{ _id: 'a' }]);
    await click(wrapper, 'Mostrar');
    await click(wrapper, 'Ir lá');
    expect(world.push).toHaveBeenCalledWith('/day');
  });

  it('com o jogo desligado, o capítulo do jogo não se oferece', async () => {
    world.game = false;
    world.route.path = '/chronicles';
    await open();
    await loaded([{ _id: 'a' }]);
    expect(wrapper.text()).toBe('');
  });
});
