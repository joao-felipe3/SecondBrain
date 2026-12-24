import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExportSettings from '~/features/settings/components/ExportSettings.vue';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

describe('Exportar tudo', () => {
  const clicked: string[] = [];
  beforeEach(() => {
    clicked.length = 0;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(`${this.download} ${this.href}`);
    });
    URL.createObjectURL = vi.fn(() => 'blob:arquivo');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  const press = async () => {
    const wrapper = mount(ExportSettings);
    await wrapper.get('button').trigger('click');
    await flushPromises();
    return wrapper;
  };

  it('baixa o arquivo com a data no nome', async () => {
    http.apiRequest.mockResolvedValue(new ArrayBuffer(2));
    const wrapper = await press();
    expect(http.apiRequest).toHaveBeenCalledWith('/data-export', { responseType: 'arrayBuffer' });
    expect(clicked).toEqual([
      expect.stringMatching(/^second-brain-\d{4}-\d\d-\d\d\.json blob:arquivo$/),
    ]);
    expect(wrapper.get('[role="status"]').text()).toContain('downloads');
  });

  it('quando falha, diz e não baixa nada', async () => {
    http.apiRequest.mockRejectedValue(new Error('x'));
    const wrapper = await press();
    expect(clicked).toEqual([]);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
  });
});
