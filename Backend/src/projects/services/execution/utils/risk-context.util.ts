/**
 * Contexto do projeto para a avaliação de riscos. Antes a página mandava um texto fixo ("Analisar
 * riscos do projeto utilizando LLM") e a IA inventava riscos de um software de IA; agora o backend
 * descreve o projeto real: objetivo, esforço, ritmo, ondas e pacotes. Funções puras, sem banco.
 */

export interface RiskProjectContext {
  name: string;
  description?: string;
  smart?: {
    summary?: string;
    /** do banco vem como Date; do rascunho em JSON, como texto ISO */
    deadline?: string | Date | null;
    weeklyHours?: number;
    effortHours?: number;
  };
  waves: { total: number; current: number | null };
  packages: Array<{ name: string; hours: number }>;
  pace?: {
    status: string;
    remainingHours: number;
    weeklyPlanned: number;
    weeklyActual: number | null;
    slackWeeks: number | null;
  };
  /** observação extra enviada pelo usuário (opcional) */
  note?: string;
}

/** Quantos pacotes listamos no prompt (os maiores primeiro): o suficiente para ver as frentes */
export const RISK_CONTEXT_MAX_PACKAGES = 25;

const STATUS_TEXT: Record<string, string> = {
  on_track: 'no prazo',
  tight: 'apertado',
  late: 'atrasado',
  no_plan: 'sem plano suficiente para prever',
};

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function riskContextBlock(ctx: RiskProjectContext): string {
  const lines: string[] = [`Projeto: ${ctx.name}`];
  if (ctx.description?.trim()) lines.push(`Descrição: ${ctx.description.trim()}`);

  const s = ctx.smart;
  if (s?.summary?.trim()) lines.push(`Objetivo SMART: ${s.summary.trim()}`);
  const deadline = s?.deadline ? new Date(s.deadline) : null;
  if (deadline && !Number.isNaN(deadline.getTime())) {
    lines.push(`Prazo: ${deadline.toISOString().slice(0, 10)}`);
  }
  if (s?.weeklyHours) lines.push(`Dedicação planejada: ${fmt(s.weeklyHours)} h/semana`);
  if (s?.effortHours) lines.push(`Esforço total estimado: ${fmt(s.effortHours)} h`);

  if (ctx.waves.total > 0) {
    lines.push(
      `Planejamento em ondas (Rolling Wave): ${ctx.waves.total} ondas` +
        (ctx.waves.current ? `, onda atual ${ctx.waves.current}` : ''),
    );
  }

  if (ctx.pace) {
    const p = ctx.pace;
    const parts = [
      `situação ${STATUS_TEXT[p.status] ?? p.status}`,
      `${fmt(p.remainingHours)} h restantes`,
      `ritmo planejado ${fmt(p.weeklyPlanned)} h/semana`,
      p.weeklyActual !== null
        ? `ritmo real ${fmt(p.weeklyActual)} h/semana`
        : 'sem registro de ritmo real',
    ];
    if (p.slackWeeks !== null) {
      parts.push(
        p.slackWeeks >= 0
          ? `${fmt(p.slackWeeks)} semanas de folga`
          : `${fmt(-p.slackWeeks)} semanas de atraso`,
      );
    }
    lines.push(`Ritmo: ${parts.join(', ')}`);
  }

  const packages = [...ctx.packages]
    .filter((p) => p.name.trim())
    .sort((a, b) => b.hours - a.hours)
    .slice(0, RISK_CONTEXT_MAX_PACKAGES);
  if (packages.length) {
    lines.push('Pacotes de trabalho (WBS):');
    for (const p of packages) lines.push(`- ${p.name.trim()} (${fmt(p.hours)} h)`);
    const hidden = ctx.packages.length - packages.length;
    if (hidden > 0) lines.push(`- … e mais ${hidden} pacotes menores`);
  }

  if (ctx.note?.trim()) lines.push(`Observação do usuário: ${ctx.note.trim()}`);
  return lines.join('\n');
}

export type RiskSeverityLevel = 'baixa' | 'média' | 'alta';

/** Gravidade pela probabilidade (0 a 100) e o impacto (1 a 5): a mesma conta do cadastro de riscos. */
export function riskSeverity(probability: number, impact: number): RiskSeverityLevel {
  const score = (probability / 100) * impact;
  if (score <= 1.5) return 'baixa';
  if (score <= 3) return 'média';
  return 'alta';
}

/** Palavras que importam na descrição de um risco: sem acento, sem as curtas, reduzidas ao começo (plural, gênero). */
function riskWords(description: string): Set<string> {
  return new Set(
    description
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3)
      .map((word) => word.slice(0, 6)),
  );
}

/** Fração de palavras em comum a partir da qual duas descrições são o mesmo risco */
const SAME_RISK_OVERLAP = 0.7;

/**
 * Duas descrições do mesmo risco, em código e sem IA: quase todas as palavras da mais curta aparecem na outra. Pega a
 * mesma frase com detalhes a mais; uma reescrita com outras palavras fica por conta da instrução dada ao modelo.
 */
export function isSameRisk(a: string, b: string): boolean {
  const [short, long] = [riskWords(a), riskWords(b)].sort((x, y) => x.size - y.size);
  if (short.size === 0) return a.trim().toLowerCase() === b.trim().toLowerCase();
  const common = [...short].filter((word) => long.has(word)).length;
  return common / short.size >= SAME_RISK_OVERLAP;
}
