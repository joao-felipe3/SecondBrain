import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import RTMPage from '~/features/projects/components/pages/RTMPage.vue';

const stubs = {
  RTMMatrix: { props: ['projectId'], template: '<div class="rtm-stub">{{ projectId }}</div>' },
};

describe('RTMPage', () => {
  it('monta a matriz com o _id do projeto', () => {
    const w = mount(RTMPage, {
      props: { project: { _id: 'p1' } as any, editing: false },
      global: { stubs },
    });
    expect(w.find('.rtm-stub').text()).toBe('p1');
  });

  it('também aceita projeto com id (sem _id), em vez de mostrar só o título', () => {
    const w = mount(RTMPage, {
      props: { project: { id: 'p2' } as any, editing: false },
      global: { stubs },
    });
    expect(w.find('.rtm-stub').text()).toBe('p2');
  });

  it('sem identificador, explica em vez de deixar a página vazia', () => {
    const w = mount(RTMPage, { props: { project: {} as any, editing: false }, global: { stubs } });
    expect(w.find('.rtm-stub').exists()).toBe(false);
    expect(w.text()).toContain('Salve o projeto');
  });
});
