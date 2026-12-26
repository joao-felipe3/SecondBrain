import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BackupSettings from '~/features/settings/components/BackupSettings.vue';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

const status = {
  enabled: true,
  lastAt: new Date(2026, 11, 26, 3, 0).toISOString(),
  sizeBytes: 1.5 * 1024 * 1024,
  keepDays: 30,
  failing: false,
};

describe('Cópia de segurança', () => {
  beforeEach(() => http.apiRequest.mockReset());

  const open = async (answer: unknown) => {
    http.apiRequest.mockResolvedValue(answer);
    const wrapper = mount(BackupSettings, { props: { active: true } });
    await flushPromises();
    return wrapper;
  };

  it('só pergunta ao servidor com a aba aberta', async () => {
    http.apiRequest.mockResolvedValue(status);
    const wrapper = mount(BackupSettings, { props: { active: false } });
    expect(http.apiRequest).not.toHaveBeenCalled();
    await wrapper.setProps({ active: true });
    await flushPromises();
    expect(http.apiRequest).toHaveBeenCalledWith('/backup', undefined);
  });

  it('diz quando saiu a última e o tamanho', async () => {
    const wrapper = await open(status);
    expect(wrapper.get('[role="status"]').text()).toBe('Última: 26/12/2026 às 03:00 (1,5 MB).');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);

    const small = await open({ ...status, sizeBytes: 6729 });
    expect(small.get('[role="status"]').text()).toContain('(7 KB)');
  });

  it('faz uma agora, e avisa se falhar', async () => {
    const wrapper = await open({ ...status, lastAt: null, sizeBytes: null });
    expect(wrapper.text()).toContain('Ainda não há nenhuma');
    http.apiRequest.mockResolvedValue({ ...status, failing: true });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(http.apiRequest).toHaveBeenLastCalledWith('/backup', { method: 'POST' });
    expect(wrapper.get('[role="alert"]').text()).toContain('falhou');
  });

  it('desligada no servidor: explica, sem botão', async () => {
    const wrapper = await open({ ...status, enabled: false, lastAt: null, sizeBytes: null });
    expect(wrapper.text()).toContain('desligada neste servidor');
    expect(wrapper.find('button').exists()).toBe(false);
  });
});
