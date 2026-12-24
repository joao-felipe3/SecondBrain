import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import NoticeHost from '~/components/shared/NoticeHost.vue';
import { clearNotices, notify } from '~/composables/ui/useNotice';

afterEach(() => clearNotices());

describe('NoticeHost (pergaminhos com selo de cera)', () => {
  it('mostra cada aviso num pergaminho com o selo do tipo', async () => {
    const wrapper = mount(NoticeHost);
    notify('Deu ruim.', 'error');
    notify('Salvo.', 'success');
    notify('Um recado.', 'info');
    await wrapper.vm.$nextTick();

    const notices = wrapper.findAll('.notice');
    expect(notices).toHaveLength(3);
    expect(notices.map((n) => n.find('.notice-seal').text())).toEqual(['!', '✓', '✦']);
    expect(notices.map((n) => n.classes().find((c) => c.startsWith('is-')))).toEqual([
      'is-error',
      'is-success',
      'is-info',
    ]);
    // só o erro é anunciado como alerta
    expect(notices.map((n) => n.attributes('role'))).toEqual(['alert', 'status', 'status']);
    expect(notices[0]!.find('.notice-text').text()).toBe('Deu ruim.');
  });

  it('o botão de fechar tira o aviso', async () => {
    const wrapper = mount(NoticeHost);
    notify('Fechar este.', 'info');
    await wrapper.vm.$nextTick();

    await wrapper.find('.notice-close').trigger('click');
    expect(wrapper.findAll('.notice')).toHaveLength(0);
  });

  it('o botão do aviso faz a ação dele', async () => {
    const wrapper = mount(NoticeHost);
    const run = vi.fn();
    notify('Apagada.', 'success', { action: { label: 'Desfazer', run } });
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.notice-action').text()).toBe('Desfazer');
    await wrapper.find('.notice-action').trigger('click');
    expect(run).toHaveBeenCalledOnce();
  });
});
