import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ContextTab from '~/features/tasks/components/tabs/ContextTab.vue';
import { useTaskStore } from '~/stores/task';
import { draftOwner } from '../mocks/taskDraft';

const task = (id: string, priority: number, difficult: number, extra = {}) => ({
  _id: id,
  name: id,
  project: 'p1',
  priority,
  difficult,
  ...extra,
});
const projects = [
  { _id: 'p1', name: 'Aprender Filosofia' },
  { _id: 'p2', name: 'Cotidiano' },
];

function open(current: any, all: any[]) {
  useTaskStore().tasks = all;
  // a lista por prop vem filtrada: a conta não pode depender dela
  const { provide } = draftOwner(current);
  return mount(ContextTab, {
    props: { task: current, tasks: [current], projects },
    global: { provide, stubs: { TaskLinksPanel: true, LineageTab: true } },
  }).find('[data-testid="value-contribution"]');
}

beforeEach(() => setActivePinia(createPinia()));

describe('Contexto: contribuição para o objetivo (Fase 2, requisito 13)', () => {
  it('mostra a fatia da tarefa no projeto, sem contar hábitos nem outros projetos', () => {
    const current = task('a', 5, 2); // 20
    const card = open(current, [
      current,
      task('b', 5, 4, { isConcluded: true }), // 30
      task('sub', 5, 8, { parentTaskId: 'a' }), // 50
      task('habito', 5, 5, { microTaskType: 'habit' }),
      task('outro', 5, 5, { project: 'p2' }),
    ]);
    expect(card.text()).toContain('Contribui com 20% do objetivo');
    expect(card.text()).toContain('as 3 missões');
  });

  it('vale também quando o formulário da ficha trocou o id do projeto pelo nome', () => {
    const current = task('a', 5, 2, { project: 'Aprender Filosofia' });
    expect(open(current, [current, task('b', 5, 4)]).text()).toContain('Contribui com 40%');
  });

  it('uma fatia mínima não vira 0%', () => {
    const current = task('a', 1, 0); // 2
    const card = open(current, [current, task('b', 0, 100)]);
    expect(card.text()).toContain('menos de 1%');
  });

  it('sem projeto, em projeto de rotina ou sem peso, não aparece', () => {
    const solta = task('a', 5, 2, { project: undefined });
    expect(open(solta, [solta]).exists()).toBe(false);
    const rotina = task('b', 5, 2, { project: 'p2' });
    expect(open(rotina, [rotina]).exists()).toBe(false);
    const semPeso = task('c', 0, 0);
    expect(open(semPeso, [semPeso]).exists()).toBe(false);
  });
});
