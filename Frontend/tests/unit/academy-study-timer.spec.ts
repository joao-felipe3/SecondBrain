import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudyTimer } from '../../features/academy/composables/useStudyTimer';

describe('cronômetro do estudo', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('conta só o que rodou, sem a pausa', () => {
    const timer = useStudyTimer();
    timer.toggle();
    vi.advanceTimersByTime(6 * 60_000);
    timer.toggle();
    vi.advanceTimersByTime(30 * 60_000);
    expect(timer.timedSeconds()).toBe(360);
    expect(timer.secondsLeft.value).toBe(19 * 60);
  });

  it('com os tiques atrasados (tela bloqueada), vale o relógio e não passa do escolhido', () => {
    const timer = useStudyTimer(15);
    timer.toggle();
    vi.setSystemTime(Date.now() + 60 * 60_000);
    expect(timer.timedSeconds()).toBe(900);
  });

  it('reiniciar ou trocar a duração zera o tempo contado', () => {
    const timer = useStudyTimer();
    timer.toggle();
    vi.advanceTimersByTime(10 * 60_000);
    timer.select(5);
    expect(timer.timedSeconds()).toBe(0);
    expect(timer.startedAt()).toBeNull();
    expect(timer.running.value).toBe(false);
  });
});
