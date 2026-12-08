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
const answer = {
  question: 'O que cai?',
  answer: 'Busca em largura.',
  sources: [{ material: 'prova.pdf', page: 2 }],
};

function serve(web: unknown[] = []) {
  api.request.mockImplementation((url: string, opts?: { method?: string }) => {
    if (url.endsWith('/sources/web')) return Promise.resolve(web);
    if (url.endsWith('/plan-research')) {
      web.push(research);
      return Promise.resolve({});
    }
    return Promise.resolve(opts?.method === 'POST' ? answer : []);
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

  it('abrir só lê: não pesquisa nem pergunta', async () => {
    serve();
    await open();
    expect(api.request.mock.calls.every(([, opts]) => !opts?.method)).toBe(true);
  });

  it('mostra as fontes guardadas, só com links http, e esconde o botão de busca', async () => {
    serve([research]);
    const wrapper = await open();
    const links = wrapper.findAll('[data-testid="web-sources"] a').map((a) => a.attributes('href'));
    expect(links).toEqual(['https://exemplo.com/guia']);
    expect(wrapper.find('[data-testid="web-search"]').exists()).toBe(false);
  });

  it('busca na web quando o usuário pede', async () => {
    serve([]);
    const wrapper = await open();
    await wrapper.get('[data-testid="web-search"]').trigger('click');
    await flushPromises();
    expect(wrapper.get('[data-testid="web-sources"]').text()).toContain('Melhor método');
  });

  it('pergunta e mostra a resposta com a fonte', async () => {
    serve();
    const wrapper = await open();
    const send = wrapper.get('[data-testid="ask-send"]');
    expect(send.attributes('disabled')).toBeDefined();
    await wrapper.get('[data-testid="ask-input"]').setValue('O que cai?');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    const text = wrapper.get('[data-testid="ask-answer"]').text();
    expect(text).toContain('Busca em largura');
    expect(text).toContain('prova.pdf, p.2');
  });

  it('mostra o erro do servidor (limite do dia) sem perder a pergunta', async () => {
    serve();
    const wrapper = await open();
    api.request.mockRejectedValueOnce(new Error('limite'));
    await wrapper.get('[data-testid="ask-input"]').setValue('Mais uma?');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-testid="ask-error"]').exists()).toBe(true);
    expect((wrapper.get('[data-testid="ask-input"]').element as HTMLInputElement).value).toBe(
      'Mais uma?',
    );
  });
});
