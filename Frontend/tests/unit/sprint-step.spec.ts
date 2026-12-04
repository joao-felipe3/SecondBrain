import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPRINT_STEP,
  checklistWithSprintStep,
  firstPendingStep,
  suggestedSprintStep,
} from '~/features/tasks/composables/sprintStep';

describe('firstPendingStep / suggestedSprintStep', () => {
  it('o primeiro passo ainda não feito, de objeto ou de texto', () => {
    expect(
      firstPendingStep([
        { item: 'a', completed: true },
        { item: 'b', completed: false },
      ]),
    ).toBe('b');
    expect(firstPendingStep(['texto', { item: 'b' }])).toBe('texto');
    expect(firstPendingStep([{ item: ' ', completed: false }, { item: 'c' }])).toBe('c');
  });
  it('sem checklist ou tudo feito: nenhum; a sugestão cai no texto padrão', () => {
    expect(firstPendingStep(undefined)).toBeNull();
    expect(firstPendingStep([])).toBeNull();
    expect(firstPendingStep([{ item: 'a', completed: true }])).toBeNull();
    expect(suggestedSprintStep([{ item: 'a', completed: true }])).toBe(DEFAULT_SPRINT_STEP);
    expect(suggestedSprintStep(['x'])).toBe('x');
  });
});

describe('checklistWithSprintStep', () => {
  it('põe o passo novo no começo e converte os de só texto em objetos, mantendo o resto', () => {
    expect(
      checklistWithSprintStep(
        ['antigo', { item: 'feito', completed: true, completedAt: 'ontem' }],
        ' novo passo ',
      ),
    ).toEqual([
      { item: 'novo passo', completed: false },
      { item: 'antigo', completed: false },
      { item: 'feito', completed: true, completedAt: 'ontem' },
    ]);
  });

  it('não grava quando o texto é vazio ou já é um passo pendente (sem diferenciar caixa)', () => {
    expect(checklistWithSprintStep([], '  ')).toBeNull();
    expect(
      checklistWithSprintStep([{ item: 'Abrir o caderno', completed: false }], 'abrir o caderno'),
    ).toBeNull();
    expect(checklistWithSprintStep(['abrir'], 'ABRIR')).toBeNull();
  });

  it('um passo igual a um já feito é criado de novo (o feito não conta como pendente)', () => {
    expect(checklistWithSprintStep([{ item: 'a', completed: true }], 'a')).toHaveLength(2);
  });

  it('corta o texto em 80 caracteres e aceita checklist ausente', () => {
    const out = checklistWithSprintStep(undefined, 'x'.repeat(120))!;
    expect(out).toHaveLength(1);
    expect(out[0]!.item).toHaveLength(80);
  });
});
