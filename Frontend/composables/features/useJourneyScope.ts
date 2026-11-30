// Andamento de um item da jornada na matriz de rastreabilidade (escopo na WBS + ondas).
// Espelha JourneyScopeStatus do backend (tasks/services/traceability/utils/rtm-scope.util.ts).

export type JourneyScopeStatus = 'unscoped' | 'unplanned' | 'planned' | 'due' | 'in_progress' | 'done';

export interface JourneyScope {
  status: JourneyScopeStatus;
  ownPackageIds: string[];
  packageIds: string[];
  packageNames: string[];
  waveNumbers: number[];
  nextWave?: number;
  taskCount: number;
  doneCount: number;
}

export interface ScopeBadge {
  label: string;
  /** cor do Vuetify */
  color: string;
  icon: string;
  hint: string;
}

export function scopeBadge(scope: JourneyScope | undefined | null): ScopeBadge {
  const s = scope?.status ?? 'unscoped';
  switch (s) {
    case 'done':
      return {
        label: 'Concluído',
        color: 'success',
        icon: 'mdi-check-decagram',
        hint: `Todas as ${scope?.taskCount ?? 0} tarefas concluídas.`,
      };
    case 'in_progress':
      return {
        label: `Em execução · ${scope?.doneCount ?? 0}/${scope?.taskCount ?? 0}`,
        color: 'info',
        icon: 'mdi-progress-check',
        hint: 'Já detalhado em tarefas.',
      };
    case 'due':
      return {
        label: `Detalhar · Onda ${scope?.nextWave ?? '?'}`,
        color: 'warning',
        icon: 'mdi-anvil',
        hint: 'A onda está no horizonte e ainda não virou tarefas: detalhe-a na página das ondas.',
      };
    case 'planned':
      return {
        label: `Planejado · Onda ${scope?.nextWave ?? scope?.waveNumbers?.[0] ?? '?'}`,
        color: 'blue-grey',
        icon: 'mdi-calendar-clock',
        hint: 'No escopo e numa onda futura: as tarefas são criadas quando a onda chegar ao horizonte.',
      };
    case 'unplanned':
      return {
        label: 'No escopo · sem onda',
        color: 'amber-darken-2',
        icon: 'mdi-calendar-question',
        hint: 'O pacote ainda não está em nenhuma onda: replaneje as ondas.',
      };
    default:
      return {
        label: 'Fora do escopo',
        color: 'error',
        icon: 'mdi-alert-circle',
        hint: 'Nenhum pacote da WBS executa este item. Vincule a um pacote ou crie um.',
      };
  }
}

/** Contagem por status para o resumo da matriz. */
export function scopeSummary(
  scopes: Array<JourneyScope | undefined>,
): Record<JourneyScopeStatus, number> {
  const out: Record<JourneyScopeStatus, number> = {
    unscoped: 0,
    unplanned: 0,
    planned: 0,
    due: 0,
    in_progress: 0,
    done: 0,
  };
  for (const scope of scopes) out[scope?.status ?? 'unscoped'] += 1;
  return out;
}
