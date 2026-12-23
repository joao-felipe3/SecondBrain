<template>
  <div class="week-tab">
    <p v-if="failed" class="week-note" role="alert">
      Não consegui ler a semana agora.
      <button type="button" class="week-btn" @click="load()">Tentar de novo</button>
    </p>

    <p v-else-if="report && !report.totalSeconds" class="week-note">
      Nenhuma fonte vista nos últimos 7 dias. Os números aparecem aqui quando o Guardião do computador
      estiver aberto.
    </p>

    <template v-else-if="report">
      <section class="week-card" aria-label="Últimos 7 dias">
        <p class="week-total">
          <strong>{{ span(report.totalSeconds) }}</strong> nos últimos 7 dias
        </p>
        <p v-if="comparison" class="week-hint">{{ comparison }}</p>

        <ol class="week-days">
          <li v-for="day in report.days" :key="day.dayKey" :title="span(day.seconds)">
            <span class="week-bar"><i :style="{ height: barHeight(day.seconds) }"></i></span>
            <span>{{ weekday(day.dayKey) }}</span>
            <span class="week-day-time">{{ short(day.seconds) }}</span>
          </li>
        </ol>
      </section>

      <section class="week-card" aria-label="Por categoria">
        <strong>Onde o tempo foi</strong>
        <ul class="week-list">
          <li v-for="row in report.categories" :key="row.id">
            <span>{{ LABELS[row.id] }}</span>
            <span>{{ row.visits === 1 ? '1 visita' : `${row.visits} visitas` }}</span>
            <strong>{{ span(row.seconds) }}</strong>
          </li>
        </ul>
        <p v-if="report.peak" class="week-hint">
          Horário mais comum: das {{ report.peak.startHour }}h às {{ report.peak.endHour }}h, mais em
          {{ LABELS[report.peak.category] }}.
        </p>
        <p v-if="moment" class="week-hint">{{ moment }}</p>
      </section>

      <section
        v-if="report.suggestion && isOn('guardian-rule')"
        class="week-card"
        aria-label="Sugestão de regra"
      >
        <strong>Uma ideia, se quiser</strong>
        <p class="week-hint">{{ report.suggestion.reason }}</p>
        <label class="week-question">
          <span>A pergunta que vai aparecer</span>
          <input v-model="question" type="text" maxlength="220" />
        </label>
        <button
          type="button"
          class="week-btn"
          :disabled="creating || !question.trim()"
          @click="accept(report.suggestion)"
        >
          {{ creating ? 'Criando…' : 'Criar esta regra' }}
        </button>
        <WhyLink id="guardian-rule" />
      </section>
      <p v-if="note" class="week-note" role="status">{{ note }}</p>
    </template>

    <section v-if="!failed && report?.lock" class="week-card" aria-label="Fontes trancadas">
      <strong>Fontes trancadas</strong>
      <ul class="week-list">
        <li>
          <span>Tempo aberto com passe</span>
          <strong>{{ span(report.lock.passMinutes * 60) }}</strong>
        </li>
        <li>
          <span>Passes grátis usados</span>
          <strong>{{ report.lock.freePasses }}</strong>
        </li>
        <li>
          <span>Emergências</span>
          <strong>{{ report.lock.emergencies }}</strong>
        </li>
      </ul>
    </section>

    <section v-if="!failed && report" class="week-card" aria-label="O que o Guardião fez">
      <strong>O que o Guardião fez</strong>
      <p v-if="!history.length" class="week-hint">
        Nada ainda. Cada pergunta, aviso e escolha aparece aqui.
      </p>
      <ul v-else class="week-history">
        <li v-for="item in shown" :key="item.id">
          <time :datetime="item.occurredAt">{{ when(item.occurredAt) }}</time>
          <div>
            <strong>{{ outcome(item) }}</strong>
            <span>{{ reason(item) }}</span>
          </div>
        </li>
      </ul>
      <button
        v-if="history.length > shown.length"
        type="button"
        class="week-btn"
        @click="showAll = true"
      >
        Mostrar mais {{ history.length - shown.length }}
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { toApiError } from '~/composables/api/http';
import { DOPAMINE_CATEGORY_LABELS as LABELS, useMonitoring } from '~/composables/useMonitoring';
import {
  useGuardianReport,
  type GuardianHistoryView,
  type RuleSuggestionView,
  type VisitMoment,
} from '~/features/monitoring/composables/useGuardianReport';

const { isOn } = useSuggestions();

const FIRST_ITEMS = 8;

const { report, history, failed, load } = useGuardianReport();
const { createIfThenRule } = useMonitoring();
const showAll = ref(false);
const creating = ref(false);
const note = ref('');
const question = ref('');
const shown = computed(() => (showAll.value ? history.value : history.value.slice(0, FIRST_ITEMS)));

watch(
  () => report.value?.suggestion?.action.message,
  (message) => (question.value = message ?? ''),
);

onMounted(() => {
  void load();
});

function span(seconds: number): string {
  if (!seconds) return 'nada';
  if (seconds < 60) return 'menos de 1 min';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}
const short = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  if (!minutes) return seconds ? '<1m' : '0';
  return minutes < 60 ? `${minutes}m` : `${(minutes / 60).toFixed(1).replace('.', ',')}h`;
};

/** Só a diferença, sem dizer se é boa ou ruim. */
const comparison = computed(() => {
  const before = report.value?.previousSeconds;
  if (before === null || before === undefined) return '';
  const change = (report.value?.totalSeconds ?? 0) - before;
  if (Math.abs(change) < 5 * 60) return 'Parecido com os 7 dias anteriores.';
  return `${span(Math.abs(change))} a ${change > 0 ? 'mais' : 'menos'} que nos 7 dias anteriores.`;
});

const MOMENTS: Partial<Record<VisitMoment, string>> = {
  focus: 'no meio de uma sessão de foco',
  break: 'durante uma pausa do cronômetro',
  'after-focus': 'logo depois de terminar um foco',
};
/** O gatilho mais comum, quando ele explica pelo menos um terço das visitas. */
const moment = computed(() => {
  const counts = report.value?.moments;
  if (!counts) return '';
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const [top] = (Object.keys(MOMENTS) as VisitMoment[]).sort((a, b) => counts[b] - counts[a]);
  if (!top || total < 3 || counts[top] * 3 < total) return '';
  return `Gatilho mais comum: ${counts[top]} de ${total} visitas começaram ${MOMENTS[top]}.`;
});

const maxDay = computed(() => Math.max(1, ...(report.value?.days ?? []).map((d) => d.seconds)));
const barHeight = (seconds: number) =>
  seconds ? `${Math.max(4, Math.round((seconds / maxDay.value) * 100))}%` : '0';

// meio-dia: o dia não muda, seja qual for o fuso do navegador
const weekday = (dayKey: string) =>
  new Date(`${dayKey}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3);

const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

function outcome({ status, triggerType, title }: GuardianHistoryView): string {
  if (triggerType === 'focus-contract') return title;
  if (triggerType === 'dopamine-quota') return 'Avisou que a cota estava perto';
  switch (status) {
    case 'accepted':
      return 'Você voltou para a tarefa';
    case 'snoozed':
      return 'Você pediu mais 5 minutos';
    case 'bypassed':
      return 'Você deixou passar';
    case 'dismissed':
      return 'Você fechou ou não respondeu';
    default:
      return 'Deixou um aviso no app';
  }
}

const reason = ({ title, message, triggerType }: GuardianHistoryView) =>
  triggerType === 'focus-contract' ? message : `${title} (${message})`;

async function accept(suggestion: RuleSuggestionView) {
  creating.value = true;
  note.value = '';
  try {
    const { name, trigger, action, cooldownMinutes } = suggestion;
    await createIfThenRule({
      name,
      trigger,
      action: { ...action, message: question.value.trim() },
      cooldownMinutes,
    });
    note.value = `Regra “${name}” criada.`;
    // só depois de salva: numa falha, a ideia continua na tela
    await load();
  } catch (err: unknown) {
    note.value = toApiError(err).serverMessage || 'Não foi possível criar a regra agora. Tente de novo.';
  } finally {
    creating.value = false;
  }
}
</script>

<style scoped>
.week-tab {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: #35190a;
  font-size: 12px;
}
.week-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  background: rgba(255, 246, 224, 0.45);
  border: 1.5px solid rgba(106, 69, 32, 0.35);
  border-radius: 10px;
}
.week-total,
.week-hint,
.week-note {
  margin: 0;
  line-height: 1.45;
}
.week-total strong {
  font-size: 18px;
}
.week-days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}
.week-days li {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.week-bar {
  display: flex;
  align-items: flex-end;
  width: 100%;
  height: 64px;
  background: rgba(106, 69, 32, 0.12);
  border-radius: 4px;
  overflow: hidden;
}
.week-bar i {
  width: 100%;
  background: #9a6424;
}
.week-day-time {
  font-variant-numeric: tabular-nums;
}
.week-list,
.week-history {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.week-list li {
  display: grid;
  grid-template-columns: 1fr auto 84px;
  gap: 10px;
}
.week-list li strong {
  grid-column: 3;
  text-align: right;
}
.week-history li {
  display: grid;
  grid-template-columns: 82px 1fr;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid rgba(106, 69, 32, 0.25);
}
.week-history div {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}
.week-question {
  display: grid;
  gap: 4px;
}
.week-question input {
  min-width: 0;
  padding: 6px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 6px;
  color: #35190a;
  font-size: 12px;
}
.week-btn {
  align-self: flex-start;
  padding: 6px 11px;
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.week-btn:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
