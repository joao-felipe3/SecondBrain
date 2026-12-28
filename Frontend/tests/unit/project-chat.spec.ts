// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { useSettingsDialog } from '~/composables/ui/useSettingsDialog';
import ProjectChatPage from '~/features/projects/components/pages/ProjectChatPage.vue';

const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: (url: string, opts?: { method?: string; body?: unknown }) => api.request(url, opts),
}));

const message = {
  question: 'Quanto leva?',
  answer: 'Cerca de um ano.',
  web: false,
  basis: ['projeto', 'geral'],
  sources: [{ material: 'aula.pdf', page: 2 }],
  links: [{ title: 'Ruim', url: 'javascript:alert(1)' }],
};

const Sheet = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h('div', slots.default?.()),
});
const open = async (project: object | null = { _id: 'p1' }) => {
  const wrapper = mount(ProjectChatPage, {
    props: { project },
    global: { components: { VSheet: Sheet } },
  });
  await flushPromises();
  return wrapper;
};

describe('capítulo Conversa', () => {
  beforeEach(() => {
    api.request
      .mockReset()
      .mockImplementation((_url: string, opts?: { method?: string }) =>
        Promise.resolve(
          opts?.method === 'POST'
            ? { message, left: 29, webLeft: 5 }
            : { messages: [], left: 30, webLeft: 5 },
        ),
      );
  });

  it('abrir só lê; um exemplo preenche a mensagem sem enviar', async () => {
    const wrapper = await open();
    await wrapper.findAll('[data-testid="chat-example"]')[0]!.trigger('click');
    const input = wrapper.get('[data-testid="chat-input"]').element as HTMLTextAreaElement;
    expect(input.value).toBe('O que devo priorizar esta semana?');
    expect(api.request.mock.calls.every(([, opts]) => !opts?.method)).toBe(true);
  });

  it('envia com Enter e mostra a resposta, a origem e a fonte, sem link perigoso', async () => {
    const wrapper = await open();
    await wrapper.get('[data-testid="chat-web"]').setValue(true);
    await wrapper.get('[data-testid="chat-input"]').setValue('Quanto leva?');
    await wrapper.get('[data-testid="chat-input"]').trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(api.request).toHaveBeenLastCalledWith('/projects/p1/chat', {
      method: 'POST',
      body: { question: 'Quanto leva?', web: true },
    });
    const answer = wrapper.get('[data-testid="chat-answer"]').text();
    for (const part of ['Cerca de um ano', 'do seu projeto', 'aula.pdf, p.2']) {
      expect(answer).toContain(part);
    }
    expect(wrapper.find('a').exists()).toBe(false);
    expect(wrapper.get('[data-testid="chat-left"]').text()).toContain('29');
    // a web vale por uma pergunta
    expect((wrapper.get('[data-testid="chat-web"]').element as HTMLInputElement).checked).toBe(false);
  });

  it('se falhar, mostra o erro e devolve a mensagem para o campo', async () => {
    const wrapper = await open();
    api.request.mockRejectedValueOnce(new Error('limite'));
    await wrapper.get('[data-testid="chat-input"]').setValue('Mais uma?');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-testid="chat-error"]').exists()).toBe(true);
    const input = wrapper.get('[data-testid="chat-input"]').element as HTMLTextAreaElement;
    expect(input.value).toBe('Mais uma?');
  });

  it('mostra de qual tarefa ou anotação a resposta saiu', async () => {
    api.request.mockResolvedValue({
      messages: [
        {
          ...message,
          basis: ['memoria'],
          memories: [
            { kind: 'task', title: 'Renovar o certificado', at: '2026-11-20T12:00:00Z' },
            { kind: 'dump', title: 'Trocar de servidor', at: '2026-11-21T12:00:00Z' },
            { kind: 'note', title: 'Guia de deploy', at: '2026-11-22T12:00:00Z' },
          ],
        },
      ],
      left: 30,
      webLeft: 5,
      memory: true,
    });
    const wrapper = await open();
    const memories = wrapper.get('[data-testid="chat-memories"]').text();
    expect(memories).toContain('Tarefa: Renovar o certificado, concluída em 20/11/2026');
    expect(memories).toContain('Descarga de 21/11/2026: Trocar de servidor');
    expect(memories).toContain('Nota de 22/11/2026: Guia de deploy');
    expect(wrapper.find('[data-testid="chat-memory-on"]').exists()).toBe(true);
  });

  it('mostra em quais tarefas e projetos ligados a resposta se apoiou', async () => {
    const linked = [
      { kind: 'task', title: 'Publicar o site', why: 'depende de "Comprar o domínio"' },
      { kind: 'project', title: 'Inglês', why: 'citado na pergunta' },
    ];
    api.request.mockResolvedValue({
      messages: [{ ...message, basis: ['ligacoes'], linked }],
      left: 30,
      webLeft: 5,
    });
    const answer = (await open()).get('[data-testid="chat-answer"]');
    expect(answer.text()).toContain('do que está ligado');
    const shown = answer.get('[data-testid="chat-linked"]').text();
    expect(shown).toContain('Tarefa: Publicar o site (depende de "Comprar o domínio")');
    expect(shown).toContain('Projeto: Inglês (citado na pergunta)');
  });

  it('com a memória desligada, o atalho abre as configurações na categoria certa', async () => {
    const { requested, requestedSection, active } = useSettingsDialog();
    api.request.mockResolvedValue({ messages: [], left: 30, webLeft: 5, memory: false });
    const wrapper = await open();
    await wrapper.get('[data-testid="chat-memory-off"]').trigger('click');
    expect([requested.value, requestedSection.value]).toEqual([true, 'vigilia']);

    // ligou lá e voltou
    api.request.mockResolvedValue({ messages: [], left: 30, webLeft: 5, memory: true });
    active.value = true;
    await flushPromises();
    active.value = false;
    await flushPromises();
    expect(wrapper.find('[data-testid="chat-memory-off"]').exists()).toBe(false);
  });

  it('projeto ainda não salvo não chama o servidor', async () => {
    const wrapper = await open(null);
    expect(wrapper.text()).toContain('Salve o projeto');
    expect(api.request).not.toHaveBeenCalled();
  });
});
