import { BadRequestException } from '@nestjs/common';
import { sanitizeSession } from '@src/pomodoro/pomodoro.service';
import { rewardForFocus } from '@src/gamification/rules/reward-rules.util';
import { isDeepWork } from '@src/gamification/rules/bonus-rules.util';
import { durabilityPenaltyModifier } from '@src/gamification/rules/durability-rules.util';
import { applyModifiers } from '@src/gamification/rules/reward-modifiers';

describe('Bloco Maker (Fase 9, Fatia 5)', () => {
  const baseInput = {
    kind: 'maker',
    taskId: 't-1',
    plannedSeconds: 90 * 60,
    actualSeconds: 90 * 60,
    completed: true,
    startedAt: '2026-12-09T14:00:00.000Z',
    endedAt: '2026-12-09T15:30:00.000Z',
  };

  it('accepts 60, 90, 120 min and rejects invalid maker durations or missing task', () => {
    for (const min of [60, 90, 120]) {
      const clean = sanitizeSession({ ...baseInput, plannedSeconds: min * 60 });
      expect(clean.kind).toBe('maker');
      expect(clean.plannedSeconds).toBe(min * 60);
    }

    expect(() => sanitizeSession({ ...baseInput, plannedSeconds: 25 * 60 })).toThrow(
      BadRequestException,
    );
    expect(() => sanitizeSession({ ...baseInput, taskId: '' })).toThrow(BadRequestException);
  });

  it('sanitizes and truncates intention, firstTouch, debrief and interruptions (including os-guardian)', () => {
    const clean = sanitizeSession({
      ...baseInput,
      switchReason: 'blocked',
      intention: '  ' + 'a'.repeat(250),
      firstTouch: 'b'.repeat(220),
      debrief: {
        progress: 'c'.repeat(300),
        nextStep: 'd'.repeat(50),
        blocker: '  ',
        intrusions: Array.from({ length: 12 }, (_, i) => `intrusão ${i} ` + 'x'.repeat(150)),
      },
      interruptions: [
        { at: '2026-12-09T14:20:00.000Z', reason: 'notification', source: 'os-guardian', note: 'Slack' },
        { at: '2026-12-09T14:40:00.000Z', reason: 'person', note: '  chamado rápido  ' },
        { at: 'invalid', reason: 'other' },
      ],
    });

    expect(clean.switchReason).toBe('blocked');
    expect(clean.intention).toHaveLength(200);
    expect(clean.firstTouch).toHaveLength(200);
    expect(clean.debrief?.progress).toHaveLength(280);
    expect(clean.debrief?.nextStep).toHaveLength(50);
    expect(clean.debrief?.blocker).toBeUndefined();
    expect(clean.debrief?.intrusions).toHaveLength(10);
    expect(clean.debrief?.intrusions?.[0]).toHaveLength(140);
    expect(clean.interruptions).toHaveLength(2);
    expect(clean.interruptions[0].source).toBe('os-guardian');
    expect(clean.interruptions[1].source).toBe('manual');
    expect(clean.interruptions[1].note).toBe('chamado rápido');
  });

  it('strips maker-only fields on standard focus sessions, but keeps what the person wrote', () => {
    const clean = sanitizeSession({
      ...baseInput,
      kind: 'focus',
      plannedSeconds: 25 * 60,
      intention: 'não deveria ficar',
      debrief: { progress: 'algo', intrusions: [] },
      interruptions: [{ at: '2026-12-09T14:20:00.000Z', reason: 'other' }],
    });

    expect(clean.intention).toBeNull();
    expect(clean.debrief).toEqual({ progress: 'algo' });
    const pause = { ...baseInput, kind: 'short-break', debrief: { progress: 'algo' } } as const;
    expect(sanitizeSession(pause).debrief).toBeNull();
    expect(clean.interruptions).toEqual([]);
  });

  it('grants focus XP, counts as deep work, and receives durability penalty when damaged', () => {
    const reward = rewardForFocus({ kind: 'maker', actualSeconds: 90 * 60, completed: true });
    expect(reward.xp).toBeGreaterThan(0);
    expect(reward.coins).toBeGreaterThan(0);
    expect(isDeepWork('focus-session', { kind: 'maker', actualSeconds: 90 * 60, completed: true })).toBe(
      true,
    );

    const penalized = applyModifiers(
      reward,
      {
        source: 'focus-session',
        dayKey: '2026-12-09',
        seed: 'm1',
        facts: { kind: 'maker', completed: true, actualSeconds: 90 * 60 },
      },
      [durabilityPenaltyModifier()],
    );
    expect(penalized.reward.xp).toBe(Math.round(reward.xp * 0.5));
    expect(penalized.reward.coins).toBe(reward.coins);
    expect(penalized.applied).toEqual(['durability']);
  });
});
