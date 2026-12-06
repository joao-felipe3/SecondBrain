import { describe, it, expect } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { answerConfirm, askConfirm, useConfirmState } from '~/composables/ui/useConfirm';
import ConfirmHost from '~/components/shared/ConfirmHost.vue';
import DeleteProjectDialog from '~/features/projects/components/dialogs/DeleteProjectDialog.vue';
import GoalsSection from '~/features/projects/components/sections/GoalsSection.vue';

describe('Confirmação do app', () => {
  it('espera a resposta e fecha', async () => {
    const w = mount(ConfirmHost);
    const answer = askConfirm({ title: 'Excluir pacote?', message: 'Some tudo.', danger: true });
    await flushPromises();
    expect(w.text()).toContain('Excluir pacote?');
    expect(w.find('.confirm-yes').classes()).toContain('is-danger');
    await w.find('.confirm-yes').trigger('click');
    await expect(answer).resolves.toBe(true);
    expect(w.find('.confirm-card').exists()).toBe(false);
  });

  it('"Cancelar" e uma nova pergunta contam como não', async () => {
    const first = askConfirm({ title: 'A', message: 'a' });
    const second = askConfirm({ title: 'B', message: 'b' });
    await expect(first).resolves.toBe(false);
    expect(useConfirmState().question.value?.title).toBe('B');
    answerConfirm(false);
    await expect(second).resolves.toBe(false);
  });
});

describe('Excluir projeto', () => {
  const open = async (taskCount = 0) => {
    const w = mount(DeleteProjectDialog, {
      props: { modelValue: false, projectName: 'Chinês', taskCount },
    });
    await w.setProps({ modelValue: true });
    return w;
  };

  it('por padrão mantém as tarefas; a escolha vai na confirmação', async () => {
    const w = await open();
    expect(w.text()).toContain('O que fazer com as tarefas do projeto?');
    await w.find('.delete-confirm').trigger('click');
    await w.find('input[value="delete-tasks"]').setValue();
    await w.find('.delete-confirm').trigger('click');
    expect(w.emitted('confirm')).toEqual([[false], [true]]);
  });

  it('mostra a quantidade quando conhecida; cancelar não exclui', async () => {
    const w = await open(7);
    expect(w.text()).toContain('as 7 tarefa(s)');
    await w.find('.delete-cancel').trigger('click');
    expect(w.emitted('confirm')).toBeUndefined();
    expect(w.emitted('update:modelValue')).toEqual([[false]]);
  });
});

describe('Objetivos por prazo', () => {
  it('editando, usa os campos do livro e emite o texto', async () => {
    const w = mount(GoalsSection, { props: { editing: true, midTermGoal: 'HSK 2' } });
    const mid = w.find('#goal-midTermGoal');
    expect((mid.element as HTMLTextAreaElement).value).toBe('HSK 2');
    await mid.setValue('HSK 3');
    expect(w.emitted('update:midTermGoal')).toEqual([['HSK 3']]);
  });

  it('lendo, mostra "Não definido" no que está vazio', () => {
    const w = mount(GoalsSection, { props: { editing: false, shortTermGoal: 'Pinyin' } });
    expect(w.findAll('.goal-content').map((p) => p.text())).toEqual([
      'Pinyin',
      'Não definido',
      'Não definido',
    ]);
  });
});
