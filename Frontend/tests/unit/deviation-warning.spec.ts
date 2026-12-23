import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import DeviationWarningAlert from '~/features/tasks/components/ui/DeviationWarningAlert.vue';

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    patch: (body: unknown) => api.patch(path, body),
  }),
}));

const deviated = {
  isDeviated: true,
  percentOver: 50,
  actualMinutes: 75,
  expectedMinutes: 50,
  message: 'O tempo gasto passou 50% do esperado',
};

beforeEach(() => {
  setActivePinia(createPinia());
  api.get.mockReset().mockResolvedValue({ data: deviated, error: null });
  api.patch.mockReset().mockResolvedValue({ data: {}, error: null });
});

describe('Aviso de desvio na ficha da tarefa (Fase 2, requisito 18)', () => {
  it('lê o desvio pela rota de leitura e mostra o quanto passou', async () => {
    const wrapper = mount(DeviationWarningAlert, { props: { taskId: 't1' } });
    await flushPromises();
    expect(api.get).toHaveBeenCalledWith('/tasks/t1/deviation');
    expect(wrapper.text()).toContain('+50% acima da estimativa');
    expect(wrapper.text()).toContain('75 min');
  });

  it('salvar o ajuste grava as estimativas sem mexer no prazo', async () => {
    const wrapper = mount(DeviationWarningAlert, { props: { taskId: 't1' } });
    await flushPromises();
    const vm = wrapper.vm as any;
    vm.openAdjustDialog();
    vm.formValid = true;
    await vm.submitAdjustment();
    expect(api.patch).toHaveBeenCalledWith('/tasks/t1', {
      pertOptimisticMinutes: 35,
      pertMostLikelyMinutes: 50,
      pertPessimisticMinutes: 75,
    });
  });

  it('sem desvio, não mostra nada', async () => {
    api.get.mockResolvedValue({ data: { ...deviated, isDeviated: false }, error: null });
    const wrapper = mount(DeviationWarningAlert, { props: { taskId: 't1' } });
    await flushPromises();
    expect(wrapper.text()).not.toContain('Desvio de tempo');
  });
});
