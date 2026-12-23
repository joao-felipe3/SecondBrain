import type { GithubCommit } from '../../shared/events';

export const GITHUB_TUNING = {
  /** Commits mais distantes que isto são blocos de trabalho diferentes. */
  maxGapMs: 2 * 3_600_000,
  /** O commit marca o fim do trabalho: o começo é estimado, e a pessoa pode ajustar. */
  leadMs: 30 * 60_000,
  /** Commit mais velho que isto não vira pergunta. */
  maxAgeMs: 7 * 86_400_000,
} as const;

/** Ids de tarefa citados: 24 dígitos hexadecimais soltos (o SHA de um commit tem 40 e não conta). */
export function taskIdsIn(text: string): string[] {
  const found = text.toLowerCase().match(/(?<![a-z0-9])[a-f0-9]{24}(?![a-z0-9])/g) ?? [];
  return [...new Set(found)];
}

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Os passos abertos que o texto cita por inteiro. Passo de uma palavra só apareceria por acaso. */
export function stepsCited(
  checklist: ReadonlyArray<string | { item: string; completed: boolean }> | undefined,
  text: string,
): string[] {
  const haystack = ` ${plain(text)} `;
  const steps = (checklist ?? []).flatMap((entry) =>
    typeof entry === 'string' || entry.completed ? [] : [entry.item],
  );
  return steps.filter((step) => {
    const needle = plain(step);
    return needle.includes(' ') && needle.length >= 8 && haystack.includes(` ${needle} `);
  });
}

export interface WorkBlock {
  startedAt: Date;
  endedAt: Date;
  commits: GithubCommit[];
}

/** Junta commits próximos em blocos. O começo de cada bloco é uma estimativa. */
export function workBlocks(commits: readonly GithubCommit[], now: Date): WorkBlock[] {
  const blocks: GithubCommit[][] = [];
  for (const commit of commits) {
    const at = Date.parse(commit.at);
    if (commit.web || now.getTime() - at > GITHUB_TUNING.maxAgeMs) continue;
    const last = blocks[blocks.length - 1];
    if (last && at - Date.parse(last[last.length - 1].at) <= GITHUB_TUNING.maxGapMs) last.push(commit);
    else blocks.push([commit]);
  }
  return blocks.map((block) => ({
    startedAt: new Date(Date.parse(block[0].at) - GITHUB_TUNING.leadMs),
    endedAt: new Date(block[block.length - 1].at),
    commits: block,
  }));
}

/** A primeira linha da mensagem, sem o id da tarefa, curta o bastante para caber no motivo. */
export function subjectOf(message: string, max = 70): string {
  const line = (message.split('\n')[0] ?? '')
    .replace(/[[(#]*(?<![a-z0-9])[a-f0-9]{24}(?![a-z0-9])[\])]*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
