<!--
  A semana do Guardião na visão "Foco" da Evolução (ADR-038): quanto tempo foi para as distrações e o que ele fez. Era a
  aba "Semana" da Torre de Vigília.
-->
<template>
  <EvolutionPanel
    title="Quanto as distrações levaram?"
    :state="state"
    :finding="report?.totalSeconds ? total : undefined"
    :unknown="report?.totalSeconds ? undefined : NOTHING_SEEN"
    @retry="load()"
  >
    <div v-if="report" class="load">
      <div class="block">
        <ol class="days">
          <li v-for="day in report.days" :key="day.dayKey" :title="span(day.seconds)">
            <span class="time">{{ short(day.seconds) }}</span>
            <span class="track"><i :style="{ height: barHeight(day.seconds) }"></i></span>
            <span>{{ weekday(day.dayKey) }}</span>
          </li>
        </ol>
        <ul>
          <li v-for="row in report.categories" :key="row.id" class="row">
            <strong>{{ LABELS[row.id] }}</strong>
            <span>
              {{ row.visits === 1 ? '1 visita' : `${row.visits} visitas` }} · {{ span(row.seconds) }}
            </span>
          </li>
        </ul>
        <p v-if="report.peak" class="hint">
          Horário mais comum: das {{ report.peak.startHour }}h às {{ report.peak.endHour }}h, mais em
          {{ LABELS[report.peak.category] }}.
        </p>
        <p v-if="moment" class="hint">{{ moment }}</p>
      </div>

      <section
        v-if="report.suggestion && isOn('guardian-rule')"
        class="card"
        aria-label="Sugestão de regra"
      >
        <h4>Uma ideia, se quiser</h4>
        <p>{{ report.suggestion.reason }}</p>
        <label class="question">
          <span class="hint">A pergunta que vai aparecer</span>
          <input v-model="question" type="text" maxlength="220" />
        </label>
        <div class="actions">
          <button
            type="button"
            class="btn"
            :disabled="creating || !question.trim()"
            @click="accept(report.suggestion)"
          >
            {{ creating ? 'Criando…' : 'Criar esta regra' }}
          </button>
          <WhyLink id="guardian-rule" />
        </div>
      </section>
      <p v-if="note" class="hint" role="status">{{ note }}</p>
    </div>
  </EvolutionPanel>

  <EvolutionPanel
    v-if="state === 'ready'"
    title="O que o Guardião fez?"
    state="ready"
    :finding="history.length ? undefined : 'Nada ainda. Cada pergunta, aviso e escolha aparece aqui.'"
  >
    <div class="load">
      <section v-if="report?.lock" class="block" aria-label="Fontes trancadas">
        <h4>Fontes trancadas, nos últimos 7 dias</h4>
        <dl class="numbers">
          <div>
            <dt>Aberto com passe</dt>
            <dd>{{ span(report.lock.passMinutes * 60) }}</dd>
          </div>
          <div>
            <dt>Passes grátis</dt>
            <dd>{{ report.lock.freePasses }}</dd>
          </div>
          <div>
            <dt>Emergências</dt>
            <dd>{{ report.lock.emergencies }}</dd>
          </div>
        </dl>
      </section>
      <div v-if="history.length" class="block">
        <ul class="history">
          <li v-for="item in shown" :key="item.id">
            <time class="hint" :datetime="item.occurredAt">{{ when(item.occurredAt) }}</time>
            <strong>{{ outcome(item) }}</strong>
            <span class="hint">{{ reason(item) }}</span>
          </li>
        </ul>
        <button v-if="history.length > shown.length" type="button" class="link" @click="showAll = true">
          Mostrar mais {{ history.length - shown.length }}
        </button>
      </div>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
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

/** Cabem numa página da lousa. */
const FIRST_ITEMS = 6;
const NOTHING_SEEN =
  'Nenhuma distração vista nos últimos 7 dias. Os números aparecem quando o Guardião do computador estiver aberto.';

const { report, history, failed, load } = useGuardianReport();
const { createIfThenRule } = useMonitoring();
const state = computed(() => (failed.value ? 'failed' : report.value ? 'ready' : 'loading'));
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

const total = computed(() =>
  [`${span(report.value?.totalSeconds ?? 0)} nos últimos 7 dias.`, comparison.value]
    .filter(Boolean)
    .join(' '),
);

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

<style scoped src="../../mirror/components/mirrorPanel.css"></style>
<style scoped>
.load {
  margin-top: 0.5rem;
}

.link {
  align-self: flex-start;
}

.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  margin: 0 0 0.4rem;
  padding: 0;
  list-style: none;
  break-inside: avoid;
}

.days li {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 0.875rem;
}

.time {
  font-variant-numeric: tabular-nums;
}

.track {
  display: flex;
  align-items: flex-end;
  width: 100%;
  height: 76px;
  border-bottom: 1px solid var(--evo-line, #8a7a62);
}

/* o âmbar das telas, como em "O que mais atrapalha meu foco?" */
.track i {
  width: min(100%, 34px);
  margin: 0 auto;
  border-radius: 3px 3px 0 0;
  background: linear-gradient(90deg, #eebd62 0 30%, #c98a1e 30%);
}

.question {
  display: grid;
  gap: 0.25rem;
}

.history {
  gap: 0;
}

.history li {
  display: grid;
  grid-template-columns: 6.6rem minmax(0, 1fr);
  padding: 0.4rem 0;
  border-bottom: 1px solid var(--evo-line, #3a3238);
}

.history li > .hint:last-child {
  grid-column: 2;
  overflow-wrap: anywhere;
}
</style>
