import { describe, expect, it } from 'vitest';
import {
  isHabitTask,
  projectIdOf,
  taskToTemplateFields,
  templateToTaskPatch,
} from '~/composables/utils/templateFields';

const projects = [
  { _id: 'p1', name: 'Chinês' },
  { _id: 'p2', name: 'Inglês' },
];

describe('projectIdOf', () => {
  it('acha por id, por nome (como o formulário guarda) e pelo objeto', () => {
    expect(projectIdOf('p1', projects)).toBe('p1');
    expect(projectIdOf('Inglês', projects)).toBe('p2');
    expect(projectIdOf({ _id: 'p2' }, projects)).toBe('p2');
  });
  it('sem projeto ou desconhecido, devolve null', () => {
    expect(projectIdOf(null, projects)).toBeNull();
    expect(projectIdOf('', projects)).toBeNull();
    expect(projectIdOf('Francês', projects)).toBeNull();
  });
});

describe('taskToTemplateFields', () => {
  it('tarefa comum: os campos que se repetem, com o projeto como id e os passos como texto', () => {
    const out = taskToTemplateFields(
      {
        name: ' Aula de chinês ',
        description: 'Tons',
        priority: 3,
        difficult: 2,
        pomodorosPlanned: 4,
        project: 'Chinês',
        checklist: ['revisar', { item: 'exercícios', completed: true }, { item: ' ' }, ''],
      },
      projects,
    );
    expect(out).toEqual({
      kind: 'task',
      fields: {
        name: 'Aula de chinês',
        description: 'Tons',
        priority: 3,
        difficulty: 2,
        pomodorosPlanned: 4,
        projectId: 'p1',
        checklist: ['revisar', 'exercícios'],
      },
    });
  });

  it('sem nome não vira modelo; campos inválidos viram null', () => {
    expect(taskToTemplateFields({ name: '  ' }, projects)).toBeNull();
    const out = taskToTemplateFields({ name: 'X', priority: 'alta' as never, difficult: 0 }, projects)!;
    expect(out.fields).toMatchObject({
      priority: null,
      difficulty: null,
      pomodorosPlanned: null,
      projectId: null,
    });
  });

  it('hábito: leva a regra de repetição, a meta e a categoria, e é do tipo habit', () => {
    const out = taskToTemplateFields(
      {
        name: 'Alongar',
        microTaskType: 'habit',
        recurringRule: { frequency: 'weekdays', interval: 2 },
        target: 5,
        category: 'health',
      },
      projects,
    )!;
    expect(out.kind).toBe('habit');
    expect(out.fields).toMatchObject({
      recurringRule: { frequency: 'weekdays', interval: 2 },
      target: 5,
      category: 'health',
    });
  });

  it('hábito sem regra usa todo dia; no máximo 10 passos', () => {
    const out = taskToTemplateFields(
      { name: 'H', microTaskType: 'habit', checklist: Array.from({ length: 15 }, (_, i) => `p${i}`) },
      projects,
    )!;
    expect(out.fields.recurringRule).toEqual({ frequency: 'daily', interval: 1 });
    expect(out.fields.checklist).toHaveLength(10);
  });

  it('isHabitTask: pelo tipo ou pela regra', () => {
    expect(isHabitTask({ microTaskType: 'habit' })).toBe(true);
    expect(isHabitTask({ recurringRule: {} as never })).toBe(true);
    expect(isHabitTask({ name: 'x' })).toBe(false);
  });
});

describe('templateToTaskPatch', () => {
  const fill = (task: object, ...from: Parameters<typeof templateToTaskPatch>) =>
    Object.assign(task, templateToTaskPatch(...from));

  const template = {
    kind: 'task' as const,
    fields: {
      name: 'Aula de chinês',
      description: 'Tons',
      priority: 3,
      difficulty: 2,
      pomodorosPlanned: 4,
      projectId: 'p1',
      checklist: ['revisar', 'exercícios'],
    },
  };

  it('preenche a tarefa e devolve o projeto como nome', () => {
    const task: any = { name: null, priority: 1, difficult: 1, pomodorosPlanned: 1, project: null };
    fill(task, template, projects);
    expect(task).toMatchObject({
      name: 'Aula de chinês',
      description: 'Tons',
      priority: 3,
      difficult: 2,
      pomodorosPlanned: 4,
      project: 'Chinês',
      checklist: ['revisar', 'exercícios'],
    });
  });

  it('projeto que sumiu é ignorado e o que o modelo não tem fica como está', () => {
    const task: any = { project: 'Inglês', priority: 2, description: 'minha' };
    fill(
      task,
      {
        kind: 'task',
        fields: {
          name: 'X',
          priority: null,
          difficulty: null,
          pomodorosPlanned: null,
          projectId: 'sumiu',
          checklist: [],
        },
      },
      projects,
    );
    expect(task).toMatchObject({
      project: 'Inglês',
      priority: 2,
      description: 'minha',
      name: 'X',
      checklist: [],
    });
  });

  it('o checklist aplicado é uma cópia (mexer nele não muda o modelo)', () => {
    const task: any = {};
    fill(task, template, projects);
    task.checklist.push('outro');
    expect(template.fields.checklist).toEqual(['revisar', 'exercícios']);
  });

  it('modelo de hábito vira hábito, com regra, meta e categoria (com padrões se faltarem)', () => {
    const task: any = {};
    fill(
      task,
      {
        kind: 'habit',
        fields: {
          name: 'Alongar',
          priority: null,
          difficulty: null,
          pomodorosPlanned: null,
          projectId: null,
          checklist: [],
          recurringRule: { frequency: 'weekly', interval: 1 },
          target: 3,
          category: 'fitness',
        },
      },
      projects,
    );
    expect(task).toMatchObject({
      microTaskType: 'habit',
      recurringRule: { frequency: 'weekly', interval: 1 },
      target: 3,
      category: 'fitness',
    });

    const bare: any = {};
    fill(
      bare,
      {
        kind: 'habit',
        fields: {
          name: 'H',
          priority: null,
          difficulty: null,
          pomodorosPlanned: null,
          projectId: null,
          checklist: [],
        },
      },
      projects,
    );
    expect(bare).toMatchObject({
      recurringRule: { frequency: 'daily', interval: 1 },
      target: 5,
      category: 'health',
    });
  });
});
