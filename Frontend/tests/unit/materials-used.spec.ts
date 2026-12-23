import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import MaterialsUsedBadge from '~/features/projects/components/MaterialsUsedBadge.vue';
import ProjectMaterialsPanel from '~/features/projects/components/ProjectMaterialsPanel.vue';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

describe('MaterialsUsedBadge', () => {
  it('não mostra nada enquanto a etapa não respondeu', () => {
    expect(mount(MaterialsUsedBadge).find('[data-testid="materials-used"]').exists()).toBe(false);
  });

  it('agrupa as páginas por arquivo e lista os tópicos das provas', () => {
    const wrapper = mount(MaterialsUsedBadge, {
      props: {
        used: {
          sources: [
            { material: 'aula.pdf', kind: 'aula', page: 7 },
            { material: 'aula.pdf', kind: 'aula', page: 3 },
            { material: 'prova.pdf', kind: 'prova', page: 1 },
          ],
          topics: [
            { name: 'Busca em largura', count: 3 },
            { name: 'Lógica', count: 1 },
          ],
        },
      },
    });
    const text = wrapper.text();
    expect(text).toContain('aula.pdf p.3, p.7');
    expect(text).toContain('prova.pdf p.1');
    expect(text).toContain('2 tópico(s) de prova: Busca em largura (3x), Lógica');
    expect(wrapper.find('[data-testid="materials-used"]').attributes('data-used')).toBe('yes');
  });

  it('avisa quando nenhum material entrou na etapa', () => {
    const wrapper = mount(MaterialsUsedBadge, { props: { used: null } });
    expect(wrapper.text()).toContain('Nenhum material entrou');
    expect(wrapper.find('[data-testid="materials-used"]').attributes('data-used')).toBe('no');
  });

  it('liga uma fonte web apenas à URL registrada que veio da API', () => {
    const url = 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/registered-token';
    const wrapper = mount(MaterialsUsedBadge, {
      props: {
        used: {
          sources: [{ material: 'Guia de referência', kind: 'outro', page: 1, url }],
          topics: [],
        },
      },
    });
    expect(wrapper.find('a').attributes('href')).toBe(url);
    expect(wrapper.find('a').attributes('rel')).toContain('noopener');
  });

  it('endereço que não é http(s) não vira link', () => {
    const wrapper = mount(MaterialsUsedBadge, {
      props: {
        used: {
          sources: [{ material: 'Armadilha', kind: 'outro', page: 1, url: 'javascript:alert(1)' }],
          topics: [],
        },
      },
    });
    expect(wrapper.find('a').exists()).toBe(false);
  });
});

const Btn = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('button', slots.default?.()),
});
const Stub = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('div', slots.default?.()),
});

describe('ProjectMaterialsPanel: tópicos das provas', () => {
  beforeEach(() => http.apiRequest.mockReset());

  it('mostra os tópicos extraídos da prova, ou avisa que ainda não saíram', async () => {
    http.apiRequest.mockResolvedValueOnce([
      {
        _id: '1',
        name: 'p23.pdf',
        kind: 'prova',
        status: 'indexado',
        pages: 2,
        chunks: 4,
        sizeBytes: 1,
        topics: [{ name: 'Busca', count: 3 }, { name: 'Lógica' }],
      },
      {
        _id: '2',
        name: 'p24.pdf',
        kind: 'prova',
        status: 'indexado',
        pages: 1,
        chunks: 2,
        sizeBytes: 1,
      },
      {
        _id: '3',
        name: 'aula.pdf',
        kind: 'aula',
        status: 'indexado',
        pages: 1,
        chunks: 2,
        sizeBytes: 1,
      },
    ]);
    const wrapper = mount(ProjectMaterialsPanel, {
      props: { projectId: 'p1' },
      global: { stubs: { 'v-btn': Btn, 'v-btn-toggle': Stub, 'v-alert': Stub } },
    });
    await flushPromises();
    const topics = wrapper.findAll('[data-testid="material-topics"]').map((n) => n.text());
    expect(topics).toHaveLength(2);
    expect(topics[0]).toContain('Busca (3x), Lógica');
    expect(topics[1]).toContain('ainda não extraídos');
  });
  it('mantém as fontes compactas e revela detalhes ao expandir o cartão', async () => {
    const sourceUrl = 'https://example.org/guia';
    http.apiRequest.mockResolvedValueOnce([
      {
        _id: 'web-1',
        name: 'Guia de referência',
        kind: 'outro',
        origin: 'web',
        sourceUrl,
        status: 'indexado',
        pages: 3,
        chunks: 8,
        sizeBytes: 100,
      },
    ]);
    const wrapper = mount(ProjectMaterialsPanel, {
      props: { projectId: 'p1' },
      global: { stubs: { 'v-btn': Btn, 'v-btn-toggle': Stub, 'v-alert': Stub } },
    });
    await flushPromises();

    const card = wrapper.find('.material-disclosure');
    expect(card.attributes('open')).toBeUndefined();
    expect(wrapper.text()).toContain('3 pág. · 8 trechos');
    const sourceLink = wrapper.find(`a[href="${sourceUrl}"]`);
    expect(sourceLink.exists()).toBe(true);
    expect(sourceLink.element.closest('details')?.hasAttribute('open')).toBe(false);

    await card.find('summary').trigger('click');
    expect(card.attributes('open')).toBeDefined();
    expect(sourceLink.element.closest('details')?.hasAttribute('open')).toBe(true);
  });

  it('mostra seis materiais por padrão e permite revelar e recolher os restantes', async () => {
    http.apiRequest.mockResolvedValueOnce(
      Array.from({ length: 8 }, (_, index) => ({
        _id: `web-${index + 1}`,
        name: `Fonte ${index + 1}`,
        kind: 'outro',
        origin: 'web',
        status: 'indexado',
        pages: 1,
        chunks: 2,
        sizeBytes: 100,
      })),
    );
    const wrapper = mount(ProjectMaterialsPanel, {
      props: { projectId: 'p1' },
      global: { stubs: { 'v-btn': Btn, 'v-btn-toggle': Stub, 'v-alert': Stub } },
    });
    await flushPromises();

    expect(wrapper.findAll('.material-card')).toHaveLength(6);
    const toggle = wrapper.find('[data-testid="materials-toggle"]');
    expect(toggle.text()).toContain('Mostrar mais 2 fontes');
    await toggle.trigger('click');
    expect(wrapper.findAll('.material-card')).toHaveLength(8);
    expect(toggle.text()).toContain('Mostrar menos fontes');
    await toggle.trigger('click');
    expect(wrapper.findAll('.material-card')).toHaveLength(6);
  });
});

describe('ProjectMaterialsPanel: arrastar e soltar', () => {
  beforeEach(() => http.apiRequest.mockReset());

  it('soltar arquivos no painel envia com o tipo escolhido', async () => {
    http.apiRequest.mockResolvedValueOnce([]).mockResolvedValueOnce({
      _id: '9',
      name: 'aula.pdf',
      kind: 'aula',
      status: 'indexado',
      pages: 1,
      chunks: 1,
      sizeBytes: 1,
    });
    const wrapper = mount(ProjectMaterialsPanel, {
      props: { projectId: 'p1' },
      global: { stubs: { 'v-btn': Btn, 'v-btn-toggle': Stub, 'v-alert': Stub } },
    });
    await flushPromises();
    const file = new File(['x'], 'aula.pdf');
    await wrapper
      .find('[data-testid="materials-panel"]')
      .trigger('drop', { dataTransfer: { files: [file] } });
    await flushPromises();
    const [url, opts] = http.apiRequest.mock.calls[1]!;
    expect(url).toBe('/projects/p1/materials');
    expect((opts as { body: FormData }).body.get('kind')).toBe('aula');
    expect(wrapper.text()).toContain('aula.pdf');
  });
});
