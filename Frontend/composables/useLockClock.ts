// O relógio de quem mostra a trava: conta os segundos do passe e relê o servidor quando algo vence.
import { sharedClock } from './live/sharedClock';
import { useSourceLock } from './useSourceLock';

/** O passe acabou ou a trava do dia terminou? */
function isStale(now: number): boolean {
  const { lock } = useSourceLock();
  const ends = [
    lock.value?.current?.endsAt,
    ...(lock.value?.passes ?? []).map((pass) => pass.runningUntil),
  ];
  return ends.some((end) => typeof end === 'number' && end <= now);
}

export const useLockClock = sharedClock(() => useSourceLock().load(), isStale);
