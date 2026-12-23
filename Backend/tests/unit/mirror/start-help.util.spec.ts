import { startHelpView, type StartHelpRecord } from '@src/mirror/rules/start-help.util';

const task = { postponeCount: 2 };
const last = (extra: Partial<StartHelpRecord> = {}): StartHelpRecord => ({
  way: 'preview',
  helped: null,
  postponeCount: 2,
  ...extra,
});

describe('ajuda para começar', () => {
  it('só aparece em tarefa aberta e adiada duas vezes', () => {
    expect(startHelpView({}, null).status).toBe('hidden');
    expect(startHelpView({ postponeCount: 1 }, null).status).toBe('hidden');
    expect(startHelpView(task, null).status).toBe('offer');
    expect(startHelpView({ ...task, isConcluded: true }, last()).status).toBe('hidden');
  });

  it('pergunta se ajudou; se não ajudou, oferece de novo', () => {
    expect(startHelpView(task, last())).toEqual({ status: 'asking', way: 'preview' });
    expect(startHelpView(task, last({ helped: false })).status).toBe('offer');
  });

  it('depois de ajudar ou de ser dispensada, só volta com outro adiamento', () => {
    for (const done of [last({ helped: true }), last({ way: null })]) {
      expect(startHelpView(task, done).status).toBe('hidden');
      expect(startHelpView({ postponeCount: 3 }, done).status).toBe('offer');
    }
  });
});
