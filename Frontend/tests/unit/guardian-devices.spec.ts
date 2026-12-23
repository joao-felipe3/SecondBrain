import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerConfirm, useConfirmState } from '~/composables/ui/useConfirm';
import GuardianDevices from '~/features/session/components/GuardianDevices.vue';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

const TOKEN = 'sbg_segredo-que-aparece-uma-vez';

describe('GuardianDevices', () => {
  let required: boolean;
  let devices: { id: string; name: string; lastUsedAt?: string }[];
  beforeEach(() => {
    required = true;
    devices = [];
    http.apiRequest.mockReset();
    http.apiRequest.mockImplementation(
      async (path: string, options?: { method: string; body?: { name: string } }) => {
        if (path === '/auth/me') return { required, authenticated: required };
        if (options?.method === 'POST') {
          devices = [{ id: '1', name: options.body!.name }];
          return { ...devices[0], token: TOKEN };
        }
        if (options?.method === 'DELETE') devices = [];
        return [...devices];
      },
    );
  });
  const open = async () => {
    const wrapper = mount(GuardianDevices, { props: { active: true } });
    await flushPromises();
    return wrapper;
  };

  it('no uso local, sem sessão exigida, não aparece', async () => {
    required = false;
    const wrapper = await open();
    expect(wrapper.find('.devices').exists()).toBe(false);
    expect(http.apiRequest).toHaveBeenCalledTimes(1);
  });

  it('cria, mostra a credencial uma vez e a esquece ao sair da tela', async () => {
    const wrapper = await open();
    await wrapper.get('[aria-label="Nome do computador"]').setValue(' PC da sala ');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(http.apiRequest).toHaveBeenCalledWith('/auth/devices', {
      method: 'POST',
      body: { name: 'PC da sala' },
    });
    expect(wrapper.get<HTMLInputElement>('[aria-label="Credencial"]').element.value).toBe(TOKEN);
    expect(wrapper.text()).toContain('Ainda não usada');

    await wrapper.setProps({ active: false });
    await wrapper.setProps({ active: true });
    await flushPromises();
    expect(wrapper.find('[aria-label="Credencial"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('PC da sala');
  });

  it('cancelar pede confirmação', async () => {
    devices = [{ id: '1', name: 'Notebook', lastUsedAt: '2026-12-22T12:00:00Z' }];
    const wrapper = await open();
    const button = wrapper.get('[aria-label="Cancelar o acesso de Notebook"]');
    await button.trigger('click');
    expect(useConfirmState().question.value?.title).toContain('Notebook');
    answerConfirm(false);
    await flushPromises();
    expect(devices).toHaveLength(1);
    await button.trigger('click');
    answerConfirm(true);
    await flushPromises();
    expect(http.apiRequest).toHaveBeenCalledWith('/auth/devices/1', { method: 'DELETE' });
    expect(wrapper.text()).not.toContain('Notebook');
  });
});
