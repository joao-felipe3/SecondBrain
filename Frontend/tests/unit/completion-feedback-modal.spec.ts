import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import CompletionFeedbackModal from '~/features/tasks/components/modals/CompletionFeedbackModal.vue';
import EffortPromptCard from '~/features/hero/components/EffortPromptCard.vue';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { resetEffortPrompt, useEffortPrompt } from '~/composables/useEffortPrompt';
import type { TaskLike } from '~/models/Task';

const fetchMock = vi.fn();
const postMock = vi.fn();

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    fetch: fetchMock,
    get: vi.fn(),
    post: postMock,
    patch: vi.fn(),
    remove: vi.fn(),
  }),
}));

enableAutoUnmount(afterEach);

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
  const sampleTask: TaskLike = {
    _id: 'task-1',
    name: 'Revisar capítulo 3',
    kind: 'quest',
    pomodorosDid: 2,
    checklist: [{ item: 'Ler notas', completed: true }],
  };

  beforeEach(() => {
    setActivePinia(createPinia());
    resetEffortPrompt();
    fetchMock.mockReset();
    resetSettingsState();
    postMock.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  const open = async () => {
    const wrapper = mount(CompletionFeedbackModal, {
      props: { isOpen: true, task: sampleTask },
      global: { stubs },
    });
    await flushPromises();
    return wrapper;
  };
  const scribe = '[data-testid="ask-scribe-btn"]';

  it('abre com o resumo local, sem chamar a IA', async () => {
    const wrapper = await open();
    expect(wrapper.text()).toContain('Parabéns por concluir "Revisar capítulo 3"!');
    expect(wrapper.text()).toContain('Checklist: 100% completo (1/1 passos).');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['resposta vazia', () => fetchMock.mockResolvedValueOnce({ feedback: '{}' })],
    ['erro', () => fetchMock.mockRejectedValueOnce(new Error('network error'))],
  ])('o escriba falhou (%s): avisa, mantém o resumo e deixa tentar de novo', async (_, fail) => {
    fail();
    const wrapper = await open();
    await wrapper.find('textarea').setValue('Faltou o anexo');
    await wrapper.find(scribe).trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('O escriba não respondeu agora');
    expect(wrapper.text()).toContain('Parabéns por concluir "Revisar capítulo 3"!');
    expect(wrapper.find('textarea').element.value).toBe('Faltou o anexo');
    expect(wrapper.find(scribe).attributes('disabled')).toBeUndefined();
  });

  it('o botão traz o comentário da IA, uma vez só', async () => {
    fetchMock.mockResolvedValueOnce({
      feedback: JSON.stringify({
        celebration: 'Mandou bem!',
        validation: 'Checklist: 100% completo.',
        question: 'Houve algum impedimento?',
        suggestion: 'Sugestão: revisar pontos principais amanhã.',
      }),
    });
    const wrapper = await open();
    await wrapper.find(scribe).trigger('click');
    await flushPromises();
    expect(fetchMock).toHaveBeenCalledWith('/tasks/task-1/completion-feedback', {
      method: 'POST',
      body: {},
    });
    expect(wrapper.text()).toContain('Mandou bem!');
    expect(wrapper.text()).toContain('Sugestão: revisar pontos principais amanhã.');
    expect(wrapper.find(scribe).exists()).toBe(false);
  });

  it('o comentário que chega com o painel já fechado é ignorado', async () => {
    let reply!: (value: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)));
    const wrapper = await open();
    await wrapper.find(scribe).trigger('click');
    await wrapper.setProps({ isOpen: false });
    await wrapper.setProps({ isOpen: true });
    reply({ feedback: JSON.stringify({ celebration: 'De antes', validation: 'x', question: 'y' }) });
    await flushPromises();
    expect(wrapper.text()).not.toContain('De antes');
  });

  describe('o esforço da tarefa', () => {
    const ask = async () => {
      useEffortPrompt().prompt.value = { taskId: 'task-1', taskName: 'Revisar', at: Date.now() };
      await flushPromises();
    };

    it('aparece dentro do painel, e não no cartão; responder registra', async () => {
      postMock.mockResolvedValue({ status: 'active' });
      const card = mount(EffortPromptCard);
      const wrapper = await open();
      expect(wrapper.find('.effort-question').exists()).toBe(false);
      await ask();
      expect(card.find('.effort').exists()).toBe(false);
      expect(wrapper.text()).toContain('O quanto isso drenou sua barra?');
      await wrapper.findAll('.step')[6]!.trigger('click');
      await flushPromises();
      expect(postMock).toHaveBeenCalledWith(expect.stringMatching(/\/answer$/), {
        taskId: 'task-1',
        rpe: 7,
      });
      expect(wrapper.text()).toContain('Esforço 7 de 10 registrado.');
    });

    it('fechar o painel vale como "agora não": o cartão não abre depois', async () => {
      const card = mount(EffortPromptCard);
      const wrapper = await open();
      await ask();
      await wrapper.find('[data-testid="skip-feedback-btn"]').trigger('click');
      await flushPromises();
      expect(useEffortPrompt().prompt.value).toBeNull();
      expect(card.find('.effort').exists()).toBe(false);
    });
  });

  it('o selo de cera aparece no lugar do 🎉, e a opção das Configurações o desliga', async () => {
    const on = await open();
    expect(on.find('[data-testid="done-seal"]').exists()).toBe(true);
    expect(on.text()).not.toContain('🎉');

    useSettings().settings.value = { microCelebrationEnabled: false };
    const off = await open();
    expect(off.find('[data-testid="done-seal"]').exists()).toBe(false);
    expect(off.text()).toContain('🎉');
  });

  it('shows skip button and emits close when clicked', async () => {
    const wrapper = await open();

    const skipBtn = wrapper.find('[data-testid="skip-feedback-btn"]');
    expect(skipBtn.exists()).toBe(true);
    await skipBtn.trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });
});
