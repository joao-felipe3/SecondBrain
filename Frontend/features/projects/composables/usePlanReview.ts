// Revisão do plano: a IA compara o plano com o que foi feito e com os resultados, e propõe mudanças que o usuário aceita
// ou recusa. Dados de /projects/:id/plan-review (ver plan-review.service.ts no Backend).

export type PlanDiffAction = 'add' | 'remove' | 'resize' | 'reorder';
export type PlanDiffDecision = 'pending' | 'accepted' | 'rejected' | 'skipped';

export interface PlanDiffView {
  id: string;
  action: PlanDiffAction;
  packageId?: string;
  packageName?: string;
  fromHours?: number;
  name?: string;
  parentName?: string;
  hours?: number;
  position?: number;
  reason: string;
  evidence: string;
  decision: PlanDiffDecision;
}

export interface PlanReviewView {
  _id: string;
  summary: string;
  diffs: PlanDiffView[];
  /** Pesquisa de método (web): só nas revisões `kind: 'method'` */
  kind?: 'plan' | 'method';
  method?: string;
  sources?: { title: string; url: string }[];
}

/** Só links http(s) viram link na tela; qualquer outro esquema (javascript:, data:) é descartado. */
export function safeSources(sources: PlanReviewView['sources']): { title: string; url: string }[] {
  return (sources ?? []).filter((s) => /^https?:\/\//i.test(s?.url ?? ''));
}

export interface PlanReviewDecisionResult {
  applied: string[];
  skipped: string[];
  review: PlanReviewView;
}

export const ACTION_LABEL: Record<PlanDiffAction, string> = {
  add: 'Novo pacote',
  remove: 'Tirar pacote',
  resize: 'Ajustar horas',
  reorder: 'Mudar ordem',
};

/** A frase da mudança, como o usuário a lê: "Lógica: de 20h para 32h". */
export function diffTitle(diff: PlanDiffView): string {
  const target = diff.packageName ?? diff.name ?? 'pacote';
  switch (diff.action) {
    case 'resize':
      return `${target}: de ${diff.fromHours ?? '?'}h para ${diff.hours}h`;
    case 'add':
      return `${diff.name} (${diff.hours}h), em "${diff.parentName}"`;
    case 'remove':
      return `Tirar ${target}`;
    case 'reorder':
      return `${target}: passar para a posição ${diff.position}`;
  }
}

/** Escolha do usuário para cada mudança antes de aplicar. Sem escolha, a mudança continua pendente. */
export type Choice = 'accept' | 'reject' | undefined;

export function splitChoices(choices: Record<string, Choice>) {
  const accepted: string[] = [];
  const rejected: string[] = [];
  for (const [id, choice] of Object.entries(choices)) {
    if (choice === 'accept') accepted.push(id);
    else if (choice === 'reject') rejected.push(id);
  }
  return { accepted, rejected };
}
