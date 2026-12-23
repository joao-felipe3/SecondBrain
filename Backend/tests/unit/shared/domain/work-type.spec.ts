import { resolveWorkType, workTypeOf } from '@src/shared/domain/work-type';

describe('tipo de trabalho', () => {
  it('vale a escolha da tarefa, depois o cuidado da rotina, depois o projeto', () => {
    const project = { workType: 'study' as const };
    expect(resolveWorkType({ workType: 'writing', kind: 'upkeep' }, project)).toBe('writing');
    expect(resolveWorkType({ kind: 'upkeep' }, project)).toBe('maintenance');
    expect(resolveWorkType({ kind: 'quest' }, project)).toBe('study');
  });

  it('sem nenhum dos três, admite que não sabe', () => {
    expect(resolveWorkType({ kind: 'quest' }, {})).toBeNull();
    expect(resolveWorkType({})).toBeNull();
    expect(resolveWorkType(undefined)).toBeNull();
  });

  it('valor desconhecido não vira tipo', () => {
    expect(workTypeOf('execution')).toBe('execution');
    expect(workTypeOf('dormir')).toBeUndefined();
    expect(workTypeOf({ $ne: null })).toBeUndefined();
  });
});
