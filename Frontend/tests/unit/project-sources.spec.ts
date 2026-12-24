// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ProjectSourcesExtras from '~/features/projects/components/ProjectSourcesExtras.vue';

const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: (url: string, opts?: { method?: string; body?: unknown }) => api.request(url, opts),
}));

const research = {
  kind: 'method',
  text: 'Repetição espaçada funciona.',
  sources: [
    { title: 'Guia', url: 'https://exemplo.com/guia' },
    { title: 'Ruim', url: 'javascript:alert(1)' },
  ],
};
function serve(web: unknown[] = []) {
  api.request.mockImplementation((url: string) => {
    if (url.endsWith('/sources/web')) return Promise.resolve(web);
    if (url.endsWith('/plan-research')) {
      web.push(research);
      return Promise.resolve({});
    }
    return Promise.resolve([]);
  });
}
const open = async () => {
  const wrapper = mount(ProjectSourcesExtras, { props: { projectId: 'p1' } });
  await flushPromises();
  return wrapper;
};

describe('aba Fontes', () => {
  beforeEach(() => {
    api.request.mockReset();
  });

  it('abrir só lê: não pesquisa', async () => {
    serve();
    await open();
    expect(api.request.mock.calls.every(([, opts]) => !opts?.method)).toBe(true);
  });

  it('mostra as fontes guardadas, só com links http, e esconde o botão de busca', async () => {
    serve([research]);
    const wrapper = await open();
    const links = wrapper.findAll('[data-testid="web-sources"] a').map((a) => a.attributes('href'));
    expect(links).toEqual(['https://exemplo.com/guia']);
    expect(wrapper.text()).not.toContain('não registrou links');
    expect(wrapper.find('[data-testid="web-search"]').exists()).toBe(false);
  });

  it('mostra seis fontes do card inicialmente e permite expandir e recolher as demais', async () => {
    const manySources = {
      ...research,
      kind: 'curriculum',
      sources: Array.from({ length: 9 }, (_, index) => ({
        title: `Referência ${index + 1}`,
        url: `https://exemplo.com/guia-${index + 1}`,
      })),
    };
    serve([manySources]);
    const wrapper = await open();
    const list = wrapper.get('.sources-links');
    const toggle = wrapper.get('[data-testid="web-sources-toggle"]');

    expect(list.findAll('li')).toHaveLength(6);
    expect(toggle.text()).toContain('Mostrar mais 3 fontes');
    await toggle.trigger('click');
    expect(list.findAll('li')).toHaveLength(9);
    expect(toggle.text()).toContain('Mostrar menos fontes');
    await toggle.trigger('click');
    expect(list.findAll('li')).toHaveLength(6);
  });

  it('avisa que a busca não registrou links só quando não há nenhum', async () => {
    serve([{ ...research, sources: [] }]);
    expect((await open()).text()).toContain('não registrou links');
  });

  it('busca na web quando o usuário pede', async () => {
    serve([]);
    const wrapper = await open();
    await wrapper.get('[data-testid="web-search"]').trigger('click');
    await flushPromises();
    expect(wrapper.get('[data-testid="web-sources"]').text()).toContain('Melhor método');
  });

  it('mostra o erro do servidor quando a busca falha', async () => {
    serve([]);
    const wrapper = await open();
    api.request.mockRejectedValueOnce(new Error('limite'));
    await wrapper.get('[data-testid="web-search"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="web-error"]').exists()).toBe(true);
  });
});
