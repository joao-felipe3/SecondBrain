import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDailyLog } from '~/composables/ui/browserNotify';
import { notifyDueHabits } from '~/features/tasks/composables/habitReminders';

const created: Array<{ title: string; options: any }> = [];
let permission: NotificationPermission = 'granted';
class FakeNotification {
  static get permission() {
    return permission;
  }
  constructor(title: string, options: any) {
    created.push({ title, options });
  }
}

const KEY = 'test:habit-log';
const log = () => createDailyLog(KEY);

beforeEach(() => {
  created.length = 0;
  permission = 'granted';
  vi.stubGlobal('Notification', FakeNotification);
  window.localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('notifyDueHabits', () => {
  it('avisa cada hábito com nome e tag do dia, e registra', () => {
    const sent = notifyDueHabits([{ _id: 'h1', name: 'Meditar' }], log(), false, '2026-12-03');
    expect(sent).toBe(1);
    expect(created).toEqual([
      {
        title: 'Lembrete de hábito',
        options: { body: 'Meditar vence hoje.', tag: 'habit-h1-2026-12-03' },
      },
    ]);
    expect(log().has('h1')).toBe(true);
  });

  it('não avisa de novo o hábito já avisado hoje', () => {
    const habits = [{ _id: 'h1', name: 'Meditar' }];
    notifyDueHabits(habits, log(), false);
    created.length = 0;
    expect(notifyDueHabits(habits, log(), false)).toBe(0);
    expect(created).toEqual([]);
  });

  it('avisa só os que faltam quando entra um hábito novo', () => {
    notifyDueHabits([{ _id: 'h1', name: 'A' }], log(), false);
    created.length = 0;
    notifyDueHabits(
      [
        { _id: 'h1', name: 'A' },
        { _id: 'h2', name: 'B' },
      ],
      log(),
      false,
    );
    expect(created.map((c) => c.options.body)).toEqual(['B vence hoje.']);
  });

  it('silenciado, não avisa nem registra (avisa quando o silêncio acabar)', () => {
    const habits = [{ _id: 'h1', name: 'Meditar' }];
    expect(notifyDueHabits(habits, log(), true)).toBe(0);
    expect(log().has('h1')).toBe(false);
    expect(notifyDueHabits(habits, log(), false)).toBe(1);
  });

  it('sem permissão do navegador, não registra o hábito como avisado', () => {
    permission = 'denied';
    expect(notifyDueHabits([{ _id: 'h1', name: 'A' }], log(), false)).toBe(0);
    expect(log().has('h1')).toBe(false);
    permission = 'granted';
    expect(notifyDueHabits([{ _id: 'h1', name: 'A' }], log(), false)).toBe(1);
  });

  it('pula hábito sem id e usa "Hábito" quando falta o nome', () => {
    notifyDueHabits([{ name: 'Sem id' }, { _id: null, name: 'Nulo' }, { _id: 'h9' }], log(), false);
    expect(created.map((c) => c.options.body)).toEqual(['Hábito vence hoje.']);
  });

  it('sem hábitos, não faz nada', () => {
    expect(notifyDueHabits([], log(), false)).toBe(0);
  });
});
