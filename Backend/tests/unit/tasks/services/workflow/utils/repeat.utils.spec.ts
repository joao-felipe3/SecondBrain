import {
  anchorRepeat,
  editedRepeat,
  nextRepeatDate,
  nextRepeatDraft,
} from '@src/tasks/services/workflow/utils/repeat.utils';
import { sortTasks } from '@src/tasks/domain/task-order';
import type { TaskRecord } from '@src/tasks/domain/task.types';

const at = (day: string) => new Date(`${day}T15:00:00.000Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

describe('repetição comum', () => {
  const next = (day: string, now: string, deadline = day) =>
    dayOf(
      nextRepeatDate(
        { repeat: anchorRepeat({ mode: 'yearly' }, at(day)), deadline: at(deadline) },
        at(now),
      ),
    );

  it('todo ano: na mesma data, mesmo concluindo antes, atrasada ou adiada', () => {
    expect(next('2027-01-15', '2027-01-15')).toBe('2028-01-15');
    expect(next('2027-01-15', '2026-12-24')).toBe('2028-01-15');
    expect(next('2027-01-15', '2027-03-02', '2027-03-01')).toBe('2028-01-15');
  });

  it('todo ano: os anos perdidos são pulados', () => {
    expect(next('2024-01-15', '2026-12-24')).toBe('2027-01-15');
  });

  it('29 de fevereiro volta ao dia 29 nos anos que o têm', () => {
    let repeat = anchorRepeat({ mode: 'yearly' }, at('2028-02-29'));
    const days: string[] = [];
    for (let i = 0; i < 4; i++) {
      const date = nextRepeatDate({ repeat }, repeat.date!);
      days.push(dayOf(date));
      repeat = anchorRepeat({ ...repeat, date }, date);
    }
    expect(days).toEqual(['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  });

  it('todo ano sem prazo conta do dia em que foi concluída', () => {
    const repeat = anchorRepeat({ mode: 'yearly' }, null);
    expect(dayOf(nextRepeatDate({ repeat }, at('2026-12-24')))).toBe('2027-12-24');
  });

  it('dias depois de concluir conta da conclusão, não do prazo', () => {
    const repeat = anchorRepeat({ mode: 'after-done', days: 10 });
    const task = { repeat, deadline: at('2026-12-01') };
    expect(dayOf(nextRepeatDate(task, at('2026-12-24')))).toBe('2027-01-03');
  });

  it.each([undefined, 0, 1.5, 4000])('recusa "%s" dias', (days) => {
    expect(() => anchorRepeat({ mode: 'after-done', days })).toThrow('em quantos dias');
  });

  describe('edição', () => {
    const before = {
      deadline: at('2027-01-20'),
      repeat: anchorRepeat({ mode: 'yearly', date: at('2027-01-15') }),
    };

    it('mudar só o prazo é adiar esta vez', () => {
      expect(editedRepeat(before, { deadline: at('2027-02-01') })).toBeUndefined();
    });

    it('salvar a ficha sem mexer na data mantém a data anual', () => {
      const patch = { repeat: { mode: 'yearly' as const }, deadline: at('2027-01-20') };
      expect(editedRepeat(before, patch)?.date).toEqual(at('2027-01-15'));
    });

    it('mudar a data na ficha muda a data dos próximos anos', () => {
      const patch = { repeat: { mode: 'yearly' as const }, deadline: at('2027-03-10') };
      expect(editedRepeat(before, patch)?.date).toEqual(at('2027-03-10'));
    });

    it('a anual sem prazo ganha a data quando recebe um prazo', () => {
      const undated = { repeat: anchorRepeat({ mode: 'yearly' }) };
      expect(editedRepeat(undated, { deadline: at('2027-03-10') })?.date).toEqual(at('2027-03-10'));
    });
  });

  it('a próxima nasce por fazer, no mesmo projeto e fora da onda', () => {
    const draft = nextRepeatDraft(
      {
        id: 'a',
        name: 'Trocar o filtro',
        project: 'p',
        waveId: 'w',
        parentWbsNodeId: '1.1',
        checklist: [{ item: 'Comprar', completed: true, order: 0, completedAt: at('2026-12-24') }],
        kit: [{ label: 'Chave', ready: true }],
        pomodorosDid: 3,
        repeat: { mode: 'after-done', days: 30 },
      } as unknown as Parameters<typeof nextRepeatDraft>[0],
      at('2026-12-24'),
    );
    expect(draft).toMatchObject({
      name: 'Trocar o filtro',
      project: 'p',
      checklist: [{ item: 'Comprar', completed: false, order: 0 }],
      kit: [{ label: 'Chave', ready: false }],
      repeat: { mode: 'after-done', days: 30, previousId: 'a' },
    });
    expect(draft.checklist?.[0]).not.toHaveProperty('completedAt');
    expect(Object.keys(draft)).not.toEqual(
      expect.arrayContaining(['waveId', 'parentWbsNodeId', 'pomodorosDid']),
    );
  });
});

describe('ordem das tarefas', () => {
  it('sem prazo fica no fim, nas duas direções', () => {
    const tasks = [
      { id: 'none' },
      { id: 'late', deadline: at('2027-02-01') },
      { id: 'soon', deadline: at('2027-01-01') },
    ] as TaskRecord[];
    const ids = (order: 1 | -1) => sortTasks(tasks, [['deadline', order]]).map((t) => t.id);
    expect(ids(1)).toEqual(['soon', 'late', 'none']);
    expect(ids(-1)).toEqual(['late', 'soon', 'none']);
  });
});
