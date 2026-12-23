export interface TimeRange {
  startedAt: Date;
  endedAt: Date;
}

/** Sobra menor que isto não vira registro. */
const MIN_MS = 60_000;

/** Os pedaços de `range` que nenhum intervalo de `taken` cobre, cada um com no máximo `maxSeconds`. */
export function freeRanges(
  range: TimeRange,
  taken: readonly TimeRange[],
  maxSeconds: number,
): TimeRange[] {
  const free: TimeRange[] = [];
  const add = (from: number, to: number) => {
    for (let start = from; to - start >= MIN_MS; start += maxSeconds * 1000) {
      free.push({
        startedAt: new Date(start),
        endedAt: new Date(Math.min(to, start + maxSeconds * 1000)),
      });
    }
  };
  let cursor = range.startedAt.getTime();
  const end = range.endedAt.getTime();
  const busy = taken
    .map((t) => ({ from: new Date(t.startedAt).getTime(), to: new Date(t.endedAt).getTime() }))
    .sort((a, b) => a.from - b.from);
  for (const { from, to } of busy) {
    if (from >= end) break;
    add(cursor, Math.min(from, end));
    cursor = Math.max(cursor, to);
  }
  add(cursor, end);
  return free;
}
