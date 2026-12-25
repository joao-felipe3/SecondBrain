import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerConfirm } from '~/composables/ui/useConfirm';
import OutsideKeys from '~/features/session/components/OutsideKeys.vue';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

const TOKEN = 'segredo-que-aparece-uma-vez';
interface Key {
  id: string;
  kind: string;
  name: string;
  readNotes: boolean;
  expired: boolean;
}
type Options = { method: string; body?: Partial<Key> };

describe('OutsideKeys', () => {
  let keys: Key[];
  let refuses: boolean;
  beforeEach(() => {
    keys = [];
    refuses = false;
    http.apiRequest.mockReset();
    http.apiRequest.mockImplementation(async (path: string, options?: Options) => {
      if (refuses && options) throw new Error('fora');
      if (options?.method === 'POST') {
        const key = { id: '1', readNotes: false, expired: false, ...options.body } as Key;
        keys = [key];
        return { ...key, token: TOKEN };
      }
      if (options?.method === 'PATCH') Object.assign(keys[0]!, options.body);
      if (options?.method === 'DELETE') keys = [];
      return keys.map((key) => ({ ...key }));
    });
  });
  const open = async () => {
    const wrapper = mount(OutsideKeys, { props: { active: true } });
    await flushPromises();
    return wrapper;
  };
  const create = async (wrapper: Awaited<ReturnType<typeof open>>, kind: string) => {
    await wrapper.get('select').setValue(kind);
    await wrapper.get('[aria-label="Nome da chave"]').setValue(' Notebook ');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
  };
  const claudeKey = (): Key => ({
    id: '1',
    kind: 'claude',
    name: 'Notebook',
    readNotes: false,
    expired: false,
  });

  it('cria a de captura, mostra a chave uma vez e a esquece ao sair da tela', async () => {
    const wrapper = await open();
    await create(wrapper, 'capture');
    expect(http.apiRequest).toHaveBeenCalledWith('/auth/keys', {
      method: 'POST',
      body: { kind: 'capture', name: 'Notebook' },
    });
    expect(wrapper.get<HTMLInputElement>('[aria-label="Chave"]').element.value).toBe(TOKEN);
    expect(wrapper.find('.reading').exists()).toBe(false);
    await wrapper.setProps({ active: false });
    await wrapper.setProps({ active: true });
    await flushPromises();
    expect(wrapper.find('.devices-secret').exists()).toBe(false);
    expect(wrapper.text()).toContain('Notebook');
  });

  it('a do Claude vem no comando pronto, com o endereço completo', async () => {
    const wrapper = await open();
    await create(wrapper, 'claude');
    const { value } = wrapper.get<HTMLInputElement>('[aria-label="Comando com a chave"]').element;
    expect(value).toMatch(/^claude mcp add .* https?:\/\/\S+\/mcp --header "Authorization: Bearer /);
    expect(value).toContain(TOKEN);
  });

  it('ler as notas começa desligado, e a caixa volta se o servidor não aceitar', async () => {
    keys = [claudeKey()];
    const wrapper = await open();
    const box = wrapper.get<HTMLInputElement>('.reading input');
    expect(box.element.checked).toBe(false);
    refuses = true;
    await box.setValue(true);
    await flushPromises();
    expect(box.element.checked).toBe(false);
    expect(wrapper.get('[role="alert"]').text()).toContain('Tente de novo');
    refuses = false;
    await box.setValue(true);
    await flushPromises();
    expect(keys[0]!.readNotes).toBe(true);
    expect(box.element.checked).toBe(true);
  });

  it('cancelar pede confirmação', async () => {
    keys = [claudeKey()];
    const wrapper = await open();
    const button = wrapper.get('[aria-label="Cancelar a chave Notebook"]');
    await button.trigger('click');
    answerConfirm(false);
    await flushPromises();
    expect(keys).toHaveLength(1);
    await button.trigger('click');
    answerConfirm(true);
    await flushPromises();
    expect(keys).toEqual([]);
    expect(wrapper.text()).not.toContain('Notebook');
  });

  it('a que deixou de valer diz o motivo e não oferece a leitura', async () => {
    keys = [{ ...claudeKey(), expired: true }];
    const wrapper = await open();
    expect(wrapper.text()).toContain('Deixou de valer');
    expect(wrapper.find('.reading').exists()).toBe(false);
  });
});
