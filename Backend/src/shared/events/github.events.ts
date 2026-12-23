import { DomainEvent } from './domain-event';

export interface GithubCommit {
  sha: string;
  message: string;
  /** ISO 8601. */
  at: string;
  /** Feito pelo site do GitHub (merge, squash, edição): a hora não é de trabalho. */
  web: boolean;
}

interface GithubActivityBase {
  /** `dono/nome` em minúsculas. */
  repo: string;
  branch: string;
  /** Quem fez é o dono do repositório? Um colega também envia commits a um repositório vinculado. */
  byOwner: boolean;
}

export type GithubActivity = GithubActivityBase &
  (
    | {
        kind: 'push';
        /** Histórico reescrito: os commits são antigos, com hora nova. */
        forced: boolean;
        /** Só os que o GitHub ainda não tinha visto, do mais antigo ao mais novo. */
        commits: GithubCommit[];
      }
    | { kind: 'merge'; number: number; title: string; body: string; mergedAt: string }
  );

/** `github.activity`: o webhook conferido trouxe commits novos ou um PR aceito (Fase 15A, item 2). */
export class GithubActivityEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly activity: GithubActivity,
  ) {
    super(userId);
  }
}
