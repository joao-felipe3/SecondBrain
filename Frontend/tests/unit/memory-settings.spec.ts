import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MemorySettings from '~/features/settings/components/MemorySettings.vue';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

const off = {
  enabled: false,
  tasks: 0,
  dumps: 0,
  notes: 0,
  waiting: 0,
  estimate: { texts: 340, usd: 0.0042 },
};
const on = { enabled: true, tasks: 300, dumps: 1, notes: 4, waiting: 12, estimate: null };
const open = async (active = true) => {
  const wrapper = mount(MemorySettings, { props: { active } });
  await flushPromises();
  return wrapper;
};
const press = async (wrapper: VueWrapper, text: string) => {
  await wrapper
    .findAll('button')
    .find((button) => button.text() === text)!
    .trigger('click');
  await flushPromises();
};

describe('MemorySettings', () => {
  beforeEach(() => {
    http.apiRequest.mockReset().mockResolvedValue(off);
  });

  it('antes de ligar, diz para onde os textos vão e quanto custa', async () => {
    const wrapper = await open();
    expect(wrapper.text()).toContain('vão para o Gemini');
    expect(wrapper.text()).toContain('plano gratuito');
    expect(wrapper.get('[data-testid="memory-cost"]').text()).toContain('menos de US$ 0,01');
    expect(wrapper.text()).not.toContain('Apagar a memória');

    http.apiRequest.mockResolvedValue(on);
    await press(wrapper, 'Ligar a memória');
    expect(http.apiRequest).toHaveBeenLastCalledWith('/memory', {
      method: 'PUT',
      body: { enabled: true },
    });
    expect(wrapper.text()).toContain('notas particulares ficam de fora');
    expect(wrapper.text()).toContain('300 tarefas, 1 anotação e 4 notas.');
    expect(wrapper.text()).toContain('12 textos ainda estão sendo preparados');
  });

  it('com só notas guardadas e memória desligada, ainda permite apagar', async () => {
    http.apiRequest.mockResolvedValue({ ...off, notes: 2 });
    const wrapper = await open();
    expect(wrapper.text()).toContain('0 tarefas, 0 anotações e 2 notas.');
    expect(wrapper.text()).toContain('Apagar a memória');
  });

  it('desligada com coisas guardadas, ainda dá para apagar, e pede confirmação', async () => {
    http.apiRequest.mockResolvedValue({ ...on, enabled: false, estimate: off.estimate });
    const wrapper = await open();
    expect(wrapper.text()).toContain('ainda guarda o que já tinha');
    await press(wrapper, 'Apagar a memória');
    expect(http.apiRequest).toHaveBeenCalledTimes(1);
    http.apiRequest.mockResolvedValue(off);
    await press(wrapper, 'Apagar');
    expect(http.apiRequest).toHaveBeenLastCalledWith('/memory', { method: 'DELETE' });
    expect(wrapper.text()).not.toContain('Apagar');
  });

  it('se falhar, avisa e não muda o que mostra', async () => {
    const wrapper = await open();
    http.apiRequest.mockRejectedValue(new Error('fora do ar'));
    await press(wrapper, 'Ligar a memória');
    expect(wrapper.get('[role="alert"]').text()).toContain('Tente de novo');
    expect(wrapper.text()).toContain('Ligar a memória');
  });

  it('fora da tela não chama o servidor', async () => {
    await open(false);
    expect(http.apiRequest).not.toHaveBeenCalled();
  });
});
