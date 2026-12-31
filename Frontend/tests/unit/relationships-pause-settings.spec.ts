import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoomPauseSetting from '~/features/settings/components/PrivateRoomPauseSetting.vue';

const mockFetch = vi.fn();

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    fetch: mockFetch,
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
  }),
}));

describe('PrivateRoomPauseSetting (Fase 20 — Item 45: reativar pelas Configurações)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fica oculto quando o Quarto não está pausado', async () => {
    mockFetch.mockResolvedValueOnce({ paused: false });
    const wrapper = mount(PrivateRoomPauseSetting, { props: { active: true } });
    await flushPromises();
    expect(wrapper.find('[data-settings-room-paused="true"]').exists()).toBe(false);
  });

  it('exibe controle de reativação quando pausado e reativa via PATCH /relationships/vault/settings', async () => {
    mockFetch.mockResolvedValueOnce({ paused: true }).mockResolvedValueOnce({ paused: false });

    const wrapper = mount(PrivateRoomPauseSetting, { props: { active: true } });
    await flushPromises();

    expect(wrapper.find('[data-settings-room-paused="true"]').exists()).toBe(true);
    await wrapper.find('[data-action="settings-resume-room"]').trigger('click');
    await flushPromises();

    expect(mockFetch).toHaveBeenCalledWith(
      '/relationships/vault/settings',
      expect.objectContaining({ method: 'PATCH', body: { paused: false } }),
    );
    expect(wrapper.find('[data-settings-room-paused="true"]').exists()).toBe(false);
  });
});
