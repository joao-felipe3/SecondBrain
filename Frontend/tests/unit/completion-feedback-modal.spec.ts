import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import CompletionFeedbackModal from '~/features/tasks/components/modals/CompletionFeedbackModal.vue';

const fetchMock = vi.fn();

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    fetch: fetchMock,
  }),
}));

const settings = vi.hoisted(() => ({ microCelebrationEnabled: true }));
vi.mock('~/composables/useSettings', () => ({
  useSettings: () => ({ effective: { value: settings } }),
}));

const stubs = {
  'v-dialog': {
    props: ['modelValue'],
    template: '<div v-if="modelValue"><slot /></div>',
  },
  'v-card': { template: '<div><slot /></div>' },
  'v-card-title': { template: '<div><slot /></div>' },
  'v-card-text': { template: '<div><slot /></div>' },
  'v-card-actions': { template: '<div><slot /></div>' },
  'v-progress-circular': true,
  'v-progress-linear': true,
  'v-spacer': true,
};

describe('CompletionFeedbackModal', () => {
  const sampleTask = {
    _id: 'task-1',
    name: 'Revisar capítulo 3',
    kind: 'quest',
    pomodorosDid: 2,
    checklist: [{ item: 'Ler notas', completed: true }],
  };

  beforeEach(() => {
    fetchMock.mockReset();
    settings.microCelebrationEnabled = true;
  });

  it('uses local deterministic fallback when API returns empty JSON object', async () => {
    fetchMock.mockResolvedValueOnce({ feedback: '{}' });

    const wrapper = mount(CompletionFeedbackModal, {
      props: { isOpen: true, task: sampleTask },
      global: { stubs },
    });
    await flushPromises();

    const text = wrapper.text();
    expect(text).not.toContain('Resposta de feedback em formato inválido.');
    expect(text).toContain('Revisar capítulo 3');
    expect(text).toContain('Resumo local');
  });

  it('uses local deterministic fallback when API rejects', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network error'));

    const wrapper = mount(CompletionFeedbackModal, {
      props: { isOpen: true, task: sampleTask },
      global: { stubs },
    });
    await flushPromises();

    const text = wrapper.text();
    expect(text).not.toContain('Resposta de feedback em formato inválido.');
    expect(text).toContain('Parabéns por concluir "Revisar capítulo 3"!');
    expect(text).toContain('Resumo local');
  });

  it('renders plain text suggestion from backend response', async () => {
    fetchMock.mockResolvedValueOnce({
      feedback: JSON.stringify({
        celebration: 'Mandou bem!',
        validation: 'Checklist: 100% completo.',
        question: 'Houve algum impedimento?',
        suggestion: 'Sugestão: revisar pontos principais amanhã.',
      }),
    });

    const wrapper = mount(CompletionFeedbackModal, {
      props: { isOpen: true, task: sampleTask },
      global: { stubs },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Sugestão: revisar pontos principais amanhã.');
  });

  it('o selo de cera aparece na hora, antes do texto, e some se a opção estiver desligada', async () => {
    fetchMock.mockResolvedValue({ feedback: '{}' });
    const open = () =>
      mount(CompletionFeedbackModal, {
        props: { isOpen: true, task: sampleTask },
        global: { stubs },
      });

    const wrapper = open();
    const seal = wrapper.find('[data-testid="done-seal"]');
    expect(seal.exists()).toBe(true);
    await flushPromises();
    // é o mesmo elemento: o selo não bate de novo quando o texto chega
    expect(wrapper.find('[data-testid="done-seal"]').element).toBe(seal.element);
    expect(wrapper.text()).not.toContain('🎉');

    settings.microCelebrationEnabled = false;
    const off = open();
    await flushPromises();
    expect(off.find('[data-testid="done-seal"]').exists()).toBe(false);
    expect(off.text()).toContain('🎉');
  });

  it('shows skip button and emits close when clicked', async () => {
    fetchMock.mockResolvedValueOnce({
      feedback: JSON.stringify({
        celebration: 'Feito!',
        validation: 'Validado.',
        question: 'Algum bloqueio?',
      }),
    });

    const wrapper = mount(CompletionFeedbackModal, {
      props: { isOpen: true, task: sampleTask },
      global: { stubs },
    });
    await flushPromises();

    const skipBtn = wrapper.find('[data-testid="skip-feedback-btn"]');
    expect(skipBtn.exists()).toBe(true);
    await skipBtn.trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });
});
