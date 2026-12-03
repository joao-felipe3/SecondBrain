import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateSettingsDto } from '../../../src/settings/dto/update-settings.dto';

const errorsOf = async (plain: object) =>
  (await validate(plainToInstance(UpdateSettingsDto, plain))).map((e) => e.property).sort();

describe('UpdateSettingsDto', () => {
  it('should accept an empty body and every valid field', async () => {
    expect(await errorsOf({})).toEqual([]);
    expect(
      await errorsOf({
        silenceNotifications: true,
        darkMode: false,
        soundEnabled: true,
        notificationTimeBeforeDueMinutes: 30,
        wipLimit: 3,
        pomodoroFocusMin: 25,
        pomodoroShortBreakMin: 5,
        pomodoroLongBreakMin: 15,
        idleMinutes: 30,
        dailyCapacityMinutes: 240,
        notifyDeadline: true,
        notifyIdle: false,
        lastWeeklyReviewAt: '2026-12-06T10:00:00.000Z',
      }),
    ).toEqual([]);
  });

  it('should accept null to clear the weekly review date', async () => {
    expect(await errorsOf({ lastWeeklyReviewAt: null })).toEqual([]);
  });

  it('should reject non integer minutes and counts', async () => {
    expect(await errorsOf({ wipLimit: 2.5, pomodoroFocusMin: '25', idleMinutes: 1.1 })).toEqual([
      'idleMinutes',
      'pomodoroFocusMin',
      'wipLimit',
    ]);
  });

  it('should reject non boolean toggles and invalid dates', async () => {
    expect(
      await errorsOf({ notifyDeadline: 'true', notifyIdle: 1, lastWeeklyReviewAt: 'ontem' }),
    ).toEqual(['lastWeeklyReviewAt', 'notifyDeadline', 'notifyIdle']);
  });

  it('should accept a list of up to 20 saved views and reject more, or a non list', async () => {
    expect(await errorsOf({ savedViews: [] })).toEqual([]);
    expect(await errorsOf({ savedViews: Array.from({ length: 20 }, () => ({})) })).toEqual([]);
    expect(await errorsOf({ savedViews: Array.from({ length: 21 }, () => ({})) })).toEqual([
      'savedViews',
    ]);
    expect(await errorsOf({ savedViews: 'x' })).toEqual(['savedViews']);
  });
});
