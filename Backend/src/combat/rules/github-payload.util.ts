import type { GithubActivity, GithubCommit } from '../../shared/events';

type Json = Record<string, unknown>;
const MAX_COMMITS = 100;
const MAX_MESSAGE = 2_000;

const objectOf = (value: unknown): Json =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const sameLogin = (a: unknown, b: unknown): boolean =>
  textOf(a) !== '' && textOf(a).toLowerCase() === textOf(b).toLowerCase();

function commitsOf(value: unknown): GithubCommit[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(objectOf)
    .filter(
      (c) => c.distinct !== false && textOf(c.id) && !Number.isNaN(Date.parse(textOf(c.timestamp))),
    )
    .slice(-MAX_COMMITS)
    .map((c) => ({
      sha: textOf(c.id),
      message: textOf(c.message).slice(0, MAX_MESSAGE),
      at: new Date(textOf(c.timestamp)).toISOString(),
      web: objectOf(c.committer).username === 'web-flow',
    }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** O que interessa ao progresso num aviso do GitHub; `null` quando não há nada (PR fechado sem aceitar, tag...). */
export function githubActivityOf(event: string, payload: unknown): GithubActivity | null {
  const body = objectOf(payload);
  const repository = objectOf(body.repository);
  const repo = textOf(repository.full_name).trim().toLowerCase();
  if (!repo) return null;
  const owner = objectOf(repository.owner).login ?? repo.split('/')[0];

  if (event === 'push') {
    const ref = textOf(body.ref);
    if (!ref.startsWith('refs/heads/')) return null;
    const commits = commitsOf(body.commits);
    if (!commits.length) return null;
    return {
      kind: 'push',
      repo,
      branch: ref.slice('refs/heads/'.length),
      byOwner: sameLogin(objectOf(body.sender).login, owner),
      forced: body.forced === true,
      commits,
    };
  }

  const pull = objectOf(body.pull_request);
  if (event !== 'pull_request' || body.action !== 'closed' || pull.merged !== true) return null;
  const mergedAt = Date.parse(textOf(pull.merged_at));
  if (typeof pull.number !== 'number' || Number.isNaN(mergedAt)) return null;
  return {
    kind: 'merge',
    repo,
    branch: textOf(objectOf(pull.head).ref),
    byOwner: sameLogin(objectOf(pull.user).login, owner),
    number: pull.number,
    title: textOf(pull.title).slice(0, 300),
    body: textOf(pull.body).slice(0, 10_000),
    mergedAt: new Date(mergedAt).toISOString(),
  };
}
