import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import HeroAlertsPanel from '~/features/hero/components/HeroAlertsPanel.vue';
import { useAlertsStore } from '~/stores/alerts';
import { useTaskStore } from '~/stores/task';

const push = vi.hoisted(() => vi.fn());
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));

describe('HeroAlertsPanel', () => {
  const markRead = vi.fn();

  const mountPanel = async () => {
    const wrapper = mount(HeroAlertsPanel);
    await flushPromises();
    return wrapper;
  };

  beforeEach(() => {
    push.mockReset();
    markRead.mockReset().mockResolvedValue(undefined);
    setActivePinia(createPinia());
    const store = useAlertsStore();
    store.loadAlerts = vi.fn().mockResolvedValue(undefined) as any;
    store.markRead = markRead as any;
    store.alerts = [
      { _id: 'a1', task: 't1', type: 'warning', message: 'Vence hoje', isRead: false },
      { _id: 'a2', task: 't2', type: 'error', message: 'Atrasada', isRead: true },
      { _id: 'a3', type: 'info', message: 'Sem missão', isRead: false },
    ];
  });

  it('clicar marca como lido e leva à missão no mural', async () => {
    const wrapper = await mountPanel();
    await wrapper.findAll('.alerts-item')[0]!.trigger('click');
    expect(markRead).toHaveBeenCalledWith('a1');
    expect(wrapper.emitted('navigate')).toHaveLength(1); // a ficha se fecha
    expect(push).toHaveBeenCalledWith({ path: '/tasks', query: { taskId: 't1' } });
  });

  it('um alerta já lido ainda abre a missão, sem marcar de novo', async () => {
    const wrapper = await mountPanel();
    await wrapper.findAll('.alerts-item')[1]!.trigger('click');
    expect(markRead).not.toHaveBeenCalled();
    expect(wrapper.emitted('navigate')).toHaveLength(1); // a ficha se fecha
    expect(push).toHaveBeenCalledWith({ path: '/tasks', query: { taskId: 't2' } });
  });

  it('sem missão ligada, só marca como lido', async () => {
    const wrapper = await mountPanel();
    await wrapper.findAll('.alerts-item')[2]!.trigger('click');
    expect(markRead).toHaveBeenCalledWith('a3');
    expect(wrapper.emitted('navigate')).toBeUndefined();
    expect(push).not.toHaveBeenCalled();
  });

  it('concluir a missão tira o alerta dela da lista e da contagem na hora', async () => {
    const tasks = useTaskStore();
    tasks.tasks = [{ _id: 't1', isConcluded: false }] as any;
    const wrapper = await mountPanel();
    expect(wrapper.findAll('.alerts-item')).toHaveLength(3);
    expect(useAlertsStore().unreadCount).toBe(2);

    tasks.tasks[0] = { _id: 't1', isConcluded: true } as any;
    await flushPromises();
    expect(wrapper.findAll('.alert-message').map((m) => m.text())).toEqual(['Atrasada', 'Sem missão']);
    expect(useAlertsStore().unreadCount).toBe(1);
  });

  it('distingue os lidos dos não lidos', async () => {
    const items = (await mountPanel()).findAll('.alerts-item');
    expect(items.map((i) => i.classes('is-read'))).toEqual([false, true, false]);
    expect(items.map((i) => i.find('.alert-unread').exists())).toEqual([true, false, true]);
  });
});
