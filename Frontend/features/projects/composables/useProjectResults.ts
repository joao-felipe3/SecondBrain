// Resultados que o usuário informa (nota de simulado, prova, exercícios): a revisão do plano os lê como evidência.
// Dados de /projects/:id/results (ver project-results.service.ts no Backend).

export type ResultKind = 'simulado' | 'prova' | 'exercicio' | 'outro';

export const RESULT_KINDS: { value: ResultKind; label: string }[] = [
  { value: 'simulado', label: 'Simulado' },
  { value: 'prova', label: 'Prova' },
  { value: 'exercicio', label: 'Lista de exercícios' },
  { value: 'outro', label: 'Outro' },
];

export interface ResultTopic {
  name: string;
  scorePct: number;
}

export interface ProjectResultView {
  _id: string;
  kind: ResultKind;
  title: string;
  scorePct: number;
  date: string;
  topics: ResultTopic[];
  note?: string;
}

export interface ResultDraft {
  kind: ResultKind;
  title: string;
  scorePct: number | null;
  date: string;
  topics: { name: string; scorePct: number | null }[];
  note: string;
}

export const MAX_TOPICS = 10;

const validScore = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;

/** Texto do problema do formulário, ou '' quando está pronto para enviar. */
export function resultError(draft: ResultDraft): string {
  if (!draft.title.trim()) return 'Dê um nome ao resultado (ex.: Simulado 1).';
  if (!validScore(draft.scorePct)) return 'A nota vai de 0 a 100 (%).';
  for (const topic of draft.topics) {
    const named = topic.name.trim() !== '';
    const scored = topic.scorePct !== null && topic.scorePct !== undefined;
    if (named !== scored) return 'Preencha o nome e a nota de cada tópico, ou apague a linha.';
    if (scored && !validScore(topic.scorePct)) return 'A nota de cada tópico vai de 0 a 100 (%).';
  }
  return '';
}

/** O corpo enviado ao servidor: tópicos vazios saem, textos aparados. */
export function resultPayload(draft: ResultDraft) {
  const topics = draft.topics
    .filter((t) => t.name.trim() && validScore(t.scorePct))
    .map((t) => ({ name: t.name.trim(), scorePct: t.scorePct as number }));
  return {
    kind: draft.kind,
    title: draft.title.trim(),
    scorePct: draft.scorePct as number,
    ...(draft.date ? { date: draft.date } : {}),
    ...(topics.length ? { topics } : {}),
    ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
  };
}
