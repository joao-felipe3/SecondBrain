import { ConflictException } from '@nestjs/common';
import { assertCanConclude, openChecklistReason } from '@src/tasks/domain/completion-rule';

const steps = (...done: boolean[]) =>
  done.map((completed, order) => ({ item: `Passo ${order + 1}`, completed, order }));

/** Fase 2, requisito 5: só conclui com o checklist inteiro marcado. */
describe('openChecklistReason', () => {
  it('sem checklist ou com tudo marcado, pode concluir', () => {
    expect(openChecklistReason({})).toBeNull();
    expect(openChecklistReason({ checklist: [] })).toBeNull();
    expect(openChecklistReason({ checklist: steps(true, true, true) })).toBeNull();
  });

  it('com passo aberto, diz quantos foram feitos', () => {
    expect(openChecklistReason({ checklist: steps(true, true, true, false) })).toBe(
      'Checklist incompleto: 3/4 (75%). Complete todos os itens antes de concluir.',
    );
    expect(openChecklistReason({ checklist: steps(false, false) })).toContain('0/2 (0%)');
  });

  it('item antigo, só texto, conta como aberto', () => {
    expect(openChecklistReason({ checklist: ['Passo', ...steps(true)] })).toContain('1/2 (50%)');
  });

  it('hábito conclui sem o checklist, dos três jeitos de ser hábito', () => {
    const checklist = steps(false);
    expect(openChecklistReason({ checklist, microTaskType: 'habit' })).toBeNull();
    expect(openChecklistReason({ checklist, parentRecurringId: 'h1' })).toBeNull();
    expect(
      openChecklistReason({ checklist, recurringRule: { frequency: 'daily', interval: 1 } }),
    ).toBeNull();
  });

  it('assertCanConclude recusa com 409', () => {
    expect(() => assertCanConclude({ checklist: steps(false) })).toThrow(ConflictException);
    expect(() => assertCanConclude({ checklist: steps(true) })).not.toThrow();
  });
});
