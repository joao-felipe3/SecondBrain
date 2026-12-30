/** De onde uma sugestão de progresso pode vir (ADR-024). */
export const PROGRESS_SOURCES = ['github', 'guardian', 'calendar', 'document', 'study'] as const;
export type ProgressSource = (typeof PROGRESS_SOURCES)[number];

export type ProgressSourcesMap = Record<ProgressSource, boolean>;

/** Toda fonte nasce desligada (Fase 15, item 10). */
export const PROGRESS_SOURCES_OFF: ProgressSourcesMap = {
  github: false,
  guardian: false,
  calendar: false,
  document: false,
  study: false,
};

export interface ProgressSourceInfo {
  id: ProgressSource;
  name: string;
  /** O que a fonte lê, em uma frase que a pessoa entende antes de ligar. */
  collects: string;
  /** A fonte já funciona? Enquanto não, a tela não deixa ligar. `study` nem aparece antes da Fase 18. */
  ready: boolean;
}

const PROGRESS_SOURCE_CATALOG: readonly ProgressSourceInfo[] = [
  {
    id: 'github',
    name: 'GitHub',
    collects:
      'Mensagem, branch e horário dos commits e PRs dos repositórios vinculados. O código não é lido.',
    ready: false,
  },
  {
    id: 'guardian',
    name: 'Guardião do computador',
    collects:
      'Quanto tempo você passou nos apps, pastas e sites vinculados. Só saem do computador a tarefa, a duração e o horário.',
    ready: true,
  },
  {
    id: 'calendar',
    name: 'Rotina do app',
    collects: 'O horário dos blocos da rotina vinculados e se houve atividade nele.',
    ready: true,
  },
  {
    id: 'document',
    name: 'Documentos',
    collects:
      'Quantas palavras novas há nos arquivos vinculados, contadas pelo Guardião no computador. O texto não sai dele.',
    ready: true,
  },
  {
    id: 'study',
    name: 'Academia dos Sábios',
    collects:
      'Duração e horário das sessões de estudo em trilhas vinculadas a um projeto. Suas anotações não entram.',
    ready: true,
  },
];

export const sourceName = (id: ProgressSource): string =>
  PROGRESS_SOURCE_CATALOG.find((source) => source.id === id)?.name ?? id;

/** O GitHub só funciona depois que o webhook tem segredo (Fase 17): antes disso, ligar não faria nada. */
export const progressSourceCatalog = (configured: { github: boolean }): ProgressSourceInfo[] =>
  PROGRESS_SOURCE_CATALOG.map((source) =>
    source.id === 'github' ? { ...source, ready: configured.github } : source,
  );

/** Aceita só as fontes conhecidas, com valor liga/desliga; o resto fica como estava. */
export function mergeProgressSources(
  input: unknown,
  current?: Partial<ProgressSourcesMap> | null,
): ProgressSourcesMap | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const raw = input as Record<string, unknown>;
  const next: ProgressSourcesMap = { ...PROGRESS_SOURCES_OFF, ...current };
  let changed = false;
  for (const source of PROGRESS_SOURCES) {
    const value = raw[source];
    if (typeof value !== 'boolean') continue;
    next[source] = value;
    changed = true;
  }
  return changed ? next : undefined;
}
