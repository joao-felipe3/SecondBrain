// Registro de riscos do projeto pessoal (dados de /projects/:id/risks; ver risk.service.ts no Backend).

export type RiskSeverity = 'baixa' | 'média' | 'alta';
export type RiskStatus = 'identificado' | 'mitigando' | 'resolvido' | 'aceito';

export interface Risk {
  _id: string;
  projectId: string;
  description: string;
  probability: number;
  impact: number;
  severity: RiskSeverity;
  mitigationPlan?: string | null;
  trigger?: string | null;
  status: RiskStatus;
  source?: 'ai' | 'manual';
  taskId?: string | null;
  createdAt?: string;
}

export const RISK_STATUSES: Array<{ value: RiskStatus; title: string }> = [
  { value: 'identificado', title: 'Identificado' },
  { value: 'mitigando', title: 'Mitigando' },
  { value: 'resolvido', title: 'Resolvido' },
  { value: 'aceito', title: 'Aceito' },
];

const SEVERITY_ORDER: Record<RiskSeverity, number> = { alta: 0, média: 1, baixa: 2 };
const STATUS_ORDER: Record<RiskStatus, number> = {
  identificado: 0,
  mitigando: 1,
  aceito: 2,
  resolvido: 3,
};

export function severityMeta(severity: RiskSeverity): { label: string; tone: string } {
  if (severity === 'alta') return { label: 'Alta', tone: 'high' };
  if (severity === 'média') return { label: 'Média', tone: 'medium' };
  return { label: 'Baixa', tone: 'low' };
}

/** "Provável (60%)" — a probabilidade em palavras, com o número ao lado */
export function probabilityLabel(probability: number): string {
  const p = Math.max(0, Math.min(100, Math.round(Number(probability) || 0)));
  const word = p >= 70 ? 'Muito provável' : p >= 45 ? 'Provável' : p >= 20 ? 'Possível' : 'Improvável';
  return `${word} (${p}%)`;
}

/** "Impacto grande (4/5)" */
export function impactLabel(impact: number): string {
  const i = Math.max(1, Math.min(5, Math.round(Number(impact) || 1)));
  const word = i >= 5 ? 'enorme' : i >= 4 ? 'grande' : i >= 3 ? 'médio' : i >= 2 ? 'pequeno' : 'mínimo';
  return `Impacto ${word} (${i}/5)`;
}

/** Abertos primeiro (identificado, mitigando), depois por severidade e probabilidade × impacto */
export function sortRisks(risks: Risk[]): Risk[] {
  const score = (r: Risk) => (Number(r.probability) / 100) * Number(r.impact);
  return [...risks].sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      score(b) - score(a),
  );
}

/** Resumo do topo: quantos riscos abertos e quantos altos */
export function riskSummary(risks: Risk[]): string {
  const open = risks.filter((r) => r.status === 'identificado' || r.status === 'mitigando');
  if (risks.length === 0) return '';
  if (open.length === 0) return 'Nenhum risco em aberto.';
  const high = open.filter((r) => r.severity === 'alta').length;
  const base = `${open.length} ${open.length === 1 ? 'risco em aberto' : 'riscos em aberto'}`;
  return high ? `${base}, ${high} ${high === 1 ? 'alto' : 'altos'}.` : `${base}.`;
}
