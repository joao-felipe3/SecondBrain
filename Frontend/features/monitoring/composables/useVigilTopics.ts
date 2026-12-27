// Os seis assuntos da Torre de Vigília, cada um com o seu estado: dá para saber como está sem abrir. É quem carrega tudo o que
// a Torre mostra; os assuntos só leem.
import { computed, onMounted, ref } from 'vue';
import { useLockClock } from '~/composables/useLockClock';
import { useMonitoring, type GuardianSchedule, type MonitoringTopic } from '~/composables/useMonitoring';
import { useSourceLock } from '~/composables/useSourceLock';
import { formatDays, toClock } from '~/composables/utils/routineEditor';
import { timeOf, whenText } from '~/composables/utils/taskReminder';
import { left, when } from '~/composables/utils/timeLeft';
import {
  useContractClock,
  useFocusContracts,
} from '~/features/monitoring/composables/useFocusContracts';

export interface VigilTopic {
  id: MonitoringTopic;
  label: string;
  /** Vazio enquanto não se sabe. */
  state: string;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sum = (list: number[]) => list.reduce((total, n) => total + n, 0);

export function scheduleText({ mode, daysOfWeek, startMinute, endMinute }: GuardianSchedule): string {
  if (mode === 'routine') return 'No trabalho e nas aulas';
  if (mode === 'always') return 'A qualquer hora';
  return `${formatDays(daysOfWeek)}, ${toClock(startMinute)} às ${toClock(endMinute)}`;
}

export function useVigilTopics() {
  const monitoring = useMonitoring();
  const { guardian, guardianUsage, ifThenRules, signals } = monitoring;
  const { lock } = useSourceLock();
  const { contracts, active, scheduled } = useFocusContracts();
  useLockClock();
  const { now } = useContractClock();

  const isLoaded = ref(false);
  onMounted(async () => {
    await Promise.all([
      monitoring.loadGuardian(),
      monitoring.loadGuardianUsage(),
      monitoring.loadRules(),
      monitoring.loadIfThenRules(),
      monitoring.loadSignals(),
    ]);
    isLoaded.value = true;
  });

  const sources = computed(() => {
    const on = guardian.value?.categories.filter((category) => category.enabled);
    if (!on) return '';
    if (!on.length) return 'Nenhuma lista ligada';
    const minutes = Math.floor(sum(Object.values(guardianUsage.value ?? {})) / 60);
    const total = count(sum(on.map((category) => category.sources.length)), 'fonte', 'fontes');
    return minutes ? `${total} · ${minutes} min hoje` : total;
  });

  const lockState = computed(() => {
    const view = lock.value;
    if (!view) return '';
    if (view.expired) return 'Os 30 dias acabaram';
    if (!view.enabled) return 'Desligada';
    if (view.current) return `Fechadas até ${timeOf(new Date(view.current.endsAt))}`;
    return view.released ? 'Abertas pelo resto do dia' : 'Abertas agora';
  });

  const contract = computed(() => {
    if (!contracts.value) return '';
    if (active.value) return `Faltam ${left(new Date(active.value.endsAt).getTime() - now.value)}`;
    return scheduled.value[0] ? `Começa ${when(scheduled.value[0].startsAt)}` : 'Nenhum valendo';
  });

  const rules = computed(() => {
    const on = ifThenRules.value.filter((rule) => rule.enabled).length;
    const off = ifThenRules.value.length - on;
    if (!on && !off) return isLoaded.value ? 'Nenhuma ainda' : '';
    return [on && count(on, 'ativa', 'ativas'), off && count(off, 'pausada', 'pausadas')]
      .filter(Boolean)
      .join(', ');
  });

  const seen = computed(() => {
    const last = signals.value[0];
    if (!last) return isLoaded.value ? 'Nada ainda' : '';
    return `Último registro ${whenText(last.occurredAt)}`;
  });

  return computed<VigilTopic[]>(() => [
    { id: 'sources', label: 'Distrações', state: sources.value },
    {
      id: 'schedule',
      label: 'Quando ele age',
      state: guardian.value ? scheduleText(guardian.value.schedule) : '',
    },
    { id: 'lock', label: 'Trava das fontes', state: lockState.value },
    { id: 'contract', label: 'Contrato de foco', state: contract.value },
    { id: 'ifthen', label: 'Regras Se-Então', state: rules.value },
    { id: 'signals', label: 'O que ele viu', state: seen.value },
  ]);
}
