import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';

describe('ScrollPanel', () => {
  it('mostra título, subtítulo e o conteúdo, entre os dois rolos', () => {
    const w = mount(ScrollPanel, {
      props: { title: 'Filtros', subtitle: 'do mural' },
      slots: { default: '<p class="inside">dentro</p>' },
    });
    expect(w.find('.scroll-title').text()).toBe('Filtros');
    expect(w.find('.scroll-subtitle').text()).toBe('do mural');
    expect(w.find('.scroll-body .inside').exists()).toBe(true);
    expect(w.findAll('.scroll-rod')).toHaveLength(2);
    expect(w.attributes('aria-label')).toBe('Filtros');
  });

  it('sem subtítulo e sem rodapé, não desenha esses blocos', () => {
    const w = mount(ScrollPanel, { props: { title: 'X' } });
    expect(w.find('.scroll-subtitle').exists()).toBe(false);
    expect(w.find('.scroll-footer').exists()).toBe(false);
  });

  it('o selo vermelho avisa que quer fechar', async () => {
    const w = mount(ScrollPanel, { props: { title: 'X' } });
    await w.find('.scroll-close').trigger('click');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
