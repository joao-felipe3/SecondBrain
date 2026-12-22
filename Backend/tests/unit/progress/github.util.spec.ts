import { stepsCited, subjectOf, taskIdsIn, workBlocks } from '@src/progress/rules/github.util';
import { githubActivityOf } from '@src/combat/rules/github-payload.util';

const ID = '65f000000000000000000002';
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 22, 12, minutes)).toISOString();
const commit = (sha: string, minutes: number, web = false) => ({
  sha,
  message: sha,
  at: at(minutes),
  web,
});

describe('regras do GitHub', () => {
  it('acha o id da tarefa e não confunde com o SHA de um commit', () => {
    expect(taskIdsIn(`feat/${ID}-tela e #${ID.toUpperCase()}`)).toEqual([ID]);
    expect(taskIdsIn(`reverte ${ID}0123456789abcdef`)).toEqual([]);
  });

  it('só cita o passo aberto que aparece por inteiro, sem ligar para acento e pontuação', () => {
    const checklist = [
      { item: 'Validação do formulário', completed: false },
      { item: 'Escrever testes', completed: true },
      { item: 'Testes', completed: false },
      'Texto solto do passo',
    ];
    expect(stepsCited(checklist, 'feat: validacao do FORMULARIO; escrever testes')).toEqual([
      'Validação do formulário',
    ]);
    expect(stepsCited(checklist, 'validação do formulário2')).toEqual([]);
    expect(stepsCited(undefined, 'x')).toEqual([]);
  });

  it('junta commits próximos, separa os distantes e ignora os do site e os velhos', () => {
    const now = new Date(at(400));
    const blocks = workBlocks(
      [
        commit('velho', -20_000),
        commit('a', 0),
        commit('b', 90),
        commit('m', 95, true),
        commit('c', 300),
      ],
      now,
    );
    expect(blocks.map((b) => b.commits.map((c) => c.sha))).toEqual([['a', 'b'], ['c']]);
    expect(blocks[0].startedAt.toISOString()).toBe(at(-30));
    expect(blocks[0].endedAt.toISOString()).toBe(at(90));
  });

  it('o motivo usa a primeira linha, sem o id', () => {
    expect(subjectOf(`feat: tela (#${ID})\n\ncorpo`)).toBe('feat: tela');
    expect(subjectOf('x'.repeat(200)).length).toBeLessThanOrEqual(70);
  });

  it('lê só branch com commit novo e PR aceito', () => {
    const repository = { full_name: 'Dono/App', owner: { login: 'Dono' } };
    const push = {
      ref: 'refs/heads/main',
      repository,
      sender: { login: 'dono' },
      commits: [
        { id: 'a', message: 'x', timestamp: at(0), distinct: false },
        { id: 'b', message: 'y', timestamp: at(5), committer: { username: 'web-flow' } },
      ],
    };
    expect(githubActivityOf('push', push)).toMatchObject({
      repo: 'dono/app',
      branch: 'main',
      byOwner: true,
      commits: [{ sha: 'b', web: true }],
    });
    expect(githubActivityOf('push', { ...push, ref: 'refs/tags/v1' })).toBeNull();
    expect(githubActivityOf('push', { ...push, commits: [] })).toBeNull();
    const pull = { number: 7, merged: true, merged_at: at(9), title: 't', head: { ref: 'b' } };
    const closed = { action: 'closed', repository, pull_request: pull };
    expect(githubActivityOf('pull_request', closed)).toMatchObject({ kind: 'merge', number: 7 });
    expect(
      githubActivityOf('pull_request', { ...closed, pull_request: { ...pull, merged: false } }),
    ).toBeNull();
    expect(githubActivityOf('push', null)).toBeNull();
  });
});
