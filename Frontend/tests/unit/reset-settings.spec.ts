import { mount, flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResetSettings from '~/features/settings/components/ResetSettings.vue';

const http = vi.hoisted(() => ({ apiRequest: vi.fn(), apiErrorMessage: vi.fn(() => 'Falhou.') }));
const copy = vi.hoisted(() => ({ downloadExport: vi.fn() }));
vi.mock('~/composables/api/http', () => http);
vi.mock('~/composables/utils/downloadExport', () => copy);

const buttonNamed = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll('button').find((button) => button.text().includes(text))!;

async function confirmNotes() {
  const wrapper = mount(ResetSettings);
  await wrapper.find('input[value="notas"]').setValue(true);
  await buttonNamed(wrapper, 'Apagar o marcado').trigger('click');
  await buttonNamed(wrapper, 'Sim, apagar').trigger('click');
  await flushPromises();
  return wrapper;
}

describe('ResetSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'location', { value: { assign: vi.fn() }, writable: true });
  });

  it('não deixa apagar sem nada marcado', () => {
    const wrapper = mount(ResetSettings);
    expect(buttonNamed(wrapper, 'Apagar o marcado').attributes('disabled')).toBeDefined();
  });

  it('baixa a cópia, apaga só o marcado e volta ao começo', async () => {
    await confirmNotes();
    expect(copy.downloadExport).toHaveBeenCalled();
    expect(http.apiRequest).toHaveBeenCalledWith('/data-reset', {
      method: 'POST',
      body: { groups: ['notas'], confirm: 'APAGAR' },
    });
    expect(window.location.assign).toHaveBeenCalledWith('/');
  });

  it('no app Android sem backup no servidor, não apaga nada', async () => {
    vi.stubGlobal('Capacitor', {});
    http.apiRequest.mockResolvedValueOnce({ enabled: false });
    const wrapper = await confirmNotes();
    vi.unstubAllGlobals();
    expect(http.apiRequest).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('pelo computador');
  });

  it('sem a cópia, não apaga nada', async () => {
    copy.downloadExport.mockRejectedValueOnce(new Error('rede'));
    const wrapper = await confirmNotes();
    expect(http.apiRequest).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('Falhou.');
  });
});
