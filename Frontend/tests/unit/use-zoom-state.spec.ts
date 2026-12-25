import { describe, expect, it } from 'vitest';
import { reactive } from 'vue';
import { useZoomState } from '~/features/tasks/composables/useZoomState';

const list = () =>
  reactive([
    { _id: 'a', name: 'Ler', checklist: [{ item: 'x', completed: false }], deadline: new Date(0) },
    { _id: 'b', name: 'Escrever' },
  ]) as any[];

describe('useZoomState: a folha edita um rascunho', () => {
  it('escrever na folha não muda a tarefa da lista, nem o que está dentro dela', () => {
    const tasks = list();
    const { zoomedTask, editDraft } = useZoomState();
    zoomedTask.value = tasks[0];
    expect(zoomedTask.value).toEqual(tasks[0]);

    const sheet = zoomedTask.value as any;
    editDraft(sheet, { name: 'Ler tudo' });
    expect(sheet.name).toBe('Ler tudo');
    sheet.checklist[0].completed = true;
    sheet.checklist.push({ item: 'y', completed: false });
    expect(tasks[0]).toMatchObject({ name: 'Ler', checklist: [{ item: 'x', completed: false }] });
    expect(sheet.deadline).toBeInstanceOf(Date);
  });

  it('ir a outra tarefa e voltar mantém o que foi escrito; fechar descarta', () => {
    const tasks = list();
    const { zoomedTask, editDraft } = useZoomState();
    zoomedTask.value = tasks[0];
    editDraft(zoomedTask.value!, { name: 'Ler tudo' });
    zoomedTask.value = tasks[1];
    expect(zoomedTask.value!.name).toBe('Escrever');
    zoomedTask.value = tasks[0];
    expect(zoomedTask.value!.name).toBe('Ler tudo');

    zoomedTask.value = null;
    zoomedTask.value = tasks[0];
    expect(zoomedTask.value!.name).toBe('Ler');
  });

  it('cada contrato novo, ainda sem id, começa em branco', () => {
    const { zoomedTask, editDraft } = useZoomState();
    zoomedTask.value = { _id: null, name: '' } as any;
    const first = zoomedTask.value!;
    editDraft(first, { name: 'Rascunho' });
    zoomedTask.value = null;
    zoomedTask.value = { _id: null, name: '' } as any;
    // uma resposta atrasada para o contrato já fechado não entra no novo
    editDraft(first, { name: 'Atrasado' });
    expect(zoomedTask.value!.name).toBe('');
    expect(first.name).toBe('Rascunho');
  });
});
