// Texto da "realidade do esforço" de um objetivo SMART: o que a meta exige × o que cabe no prazo.

export interface SmartEffort {
  minHours: number;
  likelyHours: number;
  maxHours: number;
  basis?: string;
}

export interface SmartRealityFields {
  /** Texto enquanto a pessoa digita no campo. */
  weeklyHours?: number | string;
  effort?: SmartEffort;
  capacityHours?: number;
  requestedDeadline?: string | Date;
  deadline?: string | Date;
  deadlineAdjusted?: boolean;
}

export interface SmartRealitySummary {
  /** "~1.200h (900h a 1.600h)" */
  effortText: string;
  basis: string;
  /** "7h por semana → ~172 semanas" */
  paceText: string;
  /** Prazo adotado, dd/mm/aaaa */
  deadlineText: string;
  adjusted: boolean;
  /** Explica o ajuste quando o prazo pedido não comportava o esforço */
  adjustmentText: string;
}

const hours = (value: number) => `${Math.round(value).toLocaleString('pt-BR')}h`;

function formatDate(value: string | Date | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function summarizeSmartReality(
  smart: SmartRealityFields | null | undefined,
): SmartRealitySummary | null {
  const effort = smart?.effort;
  const likely = Number(effort?.likelyHours);
  if (!effort || !Number.isFinite(likely) || likely <= 0) return null;

  const weekly = Number(smart?.weeklyHours);
  const hasRange = effort.minHours !== effort.maxHours;
  const effortText = hasRange
    ? `~${hours(likely)} (${hours(effort.minHours)} a ${hours(effort.maxHours)})`
    : `~${hours(likely)}`;
  const paceText =
    Number.isFinite(weekly) && weekly > 0
      ? `${weekly}h por semana → ~${Math.ceil(likely / weekly)} semanas de dedicação`
      : '';

  const adjusted = Boolean(smart?.deadlineAdjusted);
  const requested = formatDate(smart?.requestedDeadline);
  const capacity = Number(smart?.capacityHours);
  const adjustmentText =
    adjusted && requested
      ? `O prazo pedido (${requested}) comportava só ~${hours(capacity)} das ~${hours(likely)} necessárias` +
        ` (${Math.round((capacity / likely) * 100)}%). Ele virou um marco intermediário e o prazo final foi` +
        ` ajustado ao ritmo de ${weekly}h por semana.`
      : '';

  return {
    effortText,
    basis: effort.basis || '',
    paceText,
    deadlineText: formatDate(smart?.deadline),
    adjusted,
    adjustmentText,
  };
}
