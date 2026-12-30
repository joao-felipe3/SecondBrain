import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import AcademyPracticeMode from '../../features/academy/components/AcademyPracticeMode.vue';
import type { StudyQuiz } from '../../features/academy/academy-practice.types';
import { useFocusMode } from '../../composables/ui/useFocusMode';

vi.mock('~/composables/useGameSwitch', () => ({ useGameOn: () => ref(true) }));

const quiz: StudyQuiz = {
  id: 'q1',
  trackId: 't1',
  moduleId: 'm1',
  moduleTitle: 'Média e mediana',
  source: 'rule',
  status: 'open',
  includeCode: false,
  questions: [
    { id: 'a', kind: 'multiple-choice', prompt: 'Qual?', options: ['X', 'Y'], codeLanguage: null },
    { id: 'b', kind: 'short-answer', prompt: 'Explique.', options: [], codeLanguage: null },
  ],
  answers: [],
  results: [],
  scorePercent: null,
  gradedAt: null,
};

function open() {
  const drafts = {
    a: { choiceIndex: null, text: '' },
    b: { choiceIndex: null, text: '' },
  };
  return mount(AcademyPracticeMode, { props: { quiz, drafts, submitting: false, error: null } });
}

describe('AcademyPracticeMode', () => {
  it('mostra uma pergunta por vez, guarda a resposta e envia na última', async () => {
    const wrapper = open();
    expect(wrapper.text()).toContain('Pergunta 1 de 2');

    await wrapper.findAll('input[type="radio"]')[1]!.trigger('change');
    expect(wrapper.props('drafts').a!.choiceIndex).toBe(1);

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Próxima'))!
      .trigger('click');
    await wrapper.find('textarea').setValue('porque sim');
    expect(wrapper.props('drafts').b!.text).toBe('porque sim');

    await wrapper.find('form').trigger('submit');
    expect(wrapper.emitted('submit')).toHaveLength(1);
    wrapper.unmount();
  });

  it('esconde o resto do app enquanto aberta e fecha no Esc', () => {
    const { isFocusMode, hasOwnScreen } = useFocusMode();
    const wrapper = open();
    expect(isFocusMode.value).toBe(true);
    expect(hasOwnScreen.value).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(wrapper.emitted('close')).toHaveLength(1);

    wrapper.unmount();
    expect(isFocusMode.value).toBe(false);
  });
});
