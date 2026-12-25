// Relatório da semana e histórico do Guardião (Fase 13, itens 11 e 20). Só a visão "Foco" da Evolução lê isto.
import { ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import type {
  DopamineCategoryId,
  IfThenRuleView,
  InterventionLogView,
} from '~/composables/useMonitoring';
import { getUserId } from '~/composables/utils/userId';

export type VisitMoment = 'focus' | 'break' | 'after-focus' | 'other';

export interface RuleSuggestionView extends Pick<
  IfThenRuleView,
  'name' | 'trigger' | 'action' | 'cooldownMinutes'
> {
  reason: string;
}

export interface GuardianReportView {
  from: string;
  to: string;
  totalSeconds: number;
  previousSeconds: number | null;
  categories: Array<{ id: DopamineCategoryId; seconds: number; visits: number }>;
  days: Array<{ dayKey: string; seconds: number }>;
  peak: { startHour: number; endHour: number; seconds: number; category: DopamineCategoryId } | null;
  moments: Record<VisitMoment, number>;
  suggestion: RuleSuggestionView | null;
  /** Trava das fontes; ausente ou `null` em quem não a usou nestes dias. */
  lock?: { passMinutes: number; freePasses: number; emergencies: number } | null;
}

export type GuardianHistoryView = Pick<
  InterventionLogView,
  'title' | 'message' | 'triggerType' | 'actionType' | 'status' | 'occurredAt'
> & { id: string };

export function useGuardianReport() {
  const { get } = useApiFetch();
  const report = ref<GuardianReportView | null>(null);
  const history = ref<GuardianHistoryView[]>([]);
  const loading = ref(false);
  const failed = ref(false);

  async function load() {
    loading.value = true;
    failed.value = false;
    const base = `/monitoring/${encodeURIComponent(getUserId())}/guardian`;
    try {
      const [week, items] = await Promise.all([
        get<GuardianReportView>(`${base}/report?tzOffsetMinutes=${new Date().getTimezoneOffset()}`),
        get<GuardianHistoryView[]>(`${base}/history`),
      ]);
      report.value = week;
      history.value = Array.isArray(items) ? items : [];
    } catch {
      failed.value = true;
    } finally {
      loading.value = false;
    }
  }

  return { report, history, loading, failed, load };
}
