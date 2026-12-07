<template>
  <v-dialog :model-value="modelValue" max-width="680" scrollable @update:model-value="close">
    <v-card v-if="modelValue" class="cal-card">
      <v-card-title class="cal-title">⚖️ Calibrar as horas do plano</v-card-title>
      <v-card-text class="cal-body">
        <div v-if="loading" class="cal-loading" data-testid="cal-loading">
          <v-progress-circular indeterminate color="#8a5a2b" />
          <p>Pesquisando na web quanto tempo quem conseguiu levou... pode levar um minuto.</p>
        </div>

        <template v-else-if="!result">
          <p class="cal-note">
            A IA pesquisa na web quanto tempo pessoas reais levam para um objetivo como o seu e compara
            com as horas do seu plano, para o plano não nascer otimista demais. Nada muda no plano: se
            quiser ajustar, a revisão do plano propõe as mudanças e você aceita ou recusa. (1 pesquisa
            por dia por projeto.)
          </p>
          <p v-if="message" class="cal-message" role="alert" data-testid="cal-error">{{ message }}</p>
        </template>

        <template v-else>
          <p :class="['cal-verdict', `is-${tone}`]" data-testid="cal-verdict">
            {{ verdictText(result.verdict) }}
          </p>

          <div class="cal-bar" data-testid="cal-bar" aria-hidden="true">
            <span
              class="cal-range"
              :style="{ left: `${bar.start}%`, width: `${bar.end - bar.start}%` }"
            />
            <span class="cal-mark is-expected" :style="{ left: `${bar.expected}%` }" />
            <span class="cal-mark is-planned" :style="{ left: `${bar.planned}%` }" />
          </div>
          <p class="cal-legend">
            <span class="dot is-range" /> faixa de quem conseguiu
            <span class="dot is-expected" /> esperado <span class="dot is-planned" /> o seu plano
          </p>

          <dl class="cal-numbers" data-testid="cal-numbers">
            <div>
              <dt>Otimista</dt>
              <dd>{{ result.estimate.optimisticHours }}h</dd>
            </div>
            <div>
              <dt>Provável</dt>
              <dd>{{ result.estimate.likelyHours }}h</dd>
            </div>
            <div>
              <dt>Pessimista</dt>
              <dd>{{ result.estimate.pessimisticHours }}h</dd>
            </div>
            <div>
              <dt>Esperado (PERT)</dt>
              <dd>{{ result.expectedHours }}h ± {{ result.deviationHours }}h</dd>
            </div>
            <div>
              <dt>Seu plano</dt>
              <dd>
                {{ result.plannedHours }}h <small>({{ gapText(result.gapHours) }})</small>
              </dd>
            </div>
          </dl>
          <p v-if="result.estimate.basis" class="cal-note" data-testid="cal-basis">
            Base: {{ result.estimate.basis }}
          </p>

          <details class="cal-research">
            <summary>O que a pesquisa disse</summary>
            <ResearchText :text="result.method" />
            <ul v-if="links.length" class="cal-sources">
              <li v-for="source in links" :key="source.url">
                <a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }}</a>
              </li>
            </ul>
          </details>
        </template>
      </v-card-text>

      <v-card-actions class="cal-actions">
        <v-spacer />
        <v-btn variant="text" @click="close">Fechar</v-btn>
        <v-btn
          v-if="!result"
          variant="flat"
          class="guild-btn guild-btn--gold"
          data-testid="cal-start"
          :disabled="loading"
          @click="calibrate"
        >
          Calibrar com a web
        </v-btn>
        <v-btn
          v-else
          variant="flat"
          class="guild-btn guild-btn--gold"
          data-testid="cal-review"
          @click="reviewPlan"
        >
          Revisar o plano com essa calibração
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import ResearchText from '~/features/projects/components/ResearchText.vue';
import {
  barPositions,
  gapText,
  verdictText,
  verdictTone,
  type CalibrationView,
} from '~/features/projects/composables/useCalibration';
import { webLinks } from '~/features/projects/composables/usePlanResearch';

const props = defineProps<{ projectId: string; modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [open: boolean]; review: [] }>();

const result = ref<CalibrationView | null>(null);
const loading = ref(false);
const message = ref('');

const links = computed(() => webLinks(result.value?.sources));
const tone = computed(() => (result.value ? verdictTone(result.value.verdict) : 'good'));
const bar = computed(() =>
  result.value ? barPositions(result.value) : { start: 0, end: 0, expected: 0, planned: 0 },
);

async function calibrate() {
  message.value = '';
  loading.value = true;
  try {
    const { data, error } = await useApi(
      `/projects/${props.projectId}/calibration`,
    ).post<CalibrationView>();
    if (error || !data) {
      message.value = error?.serverMessage ?? 'Não foi possível calibrar o plano agora.';
      return;
    }
    result.value = data;
  } finally {
    loading.value = false;
  }
}

function reviewPlan() {
  emit('review');
  close();
}

function close() {
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) message.value = '';
  },
  { immediate: true },
);
</script>

<style scoped>
.cal-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}
.cal-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}
.cal-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.cal-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  padding: 1rem 0;
}
.cal-note {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.45;
}
.cal-message {
  margin: 0;
  color: #9a2a1a;
  font-size: 0.85rem;
}
.cal-verdict {
  margin: 0;
  padding: 0.5rem 0.7rem;
  border-left: 4px solid #8a5a2b;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.55);
  font-weight: 600;
  font-size: 0.9rem;
}
.cal-verdict.is-bad {
  border-color: #9a2a1a;
}
.cal-verdict.is-warn {
  border-color: #c98a1a;
}
.cal-verdict.is-good {
  border-color: #1f8a4c;
}
.cal-bar {
  position: relative;
  height: 1.4rem;
  border-radius: 6px;
  background: rgba(110, 70, 30, 0.12);
}
.cal-range {
  position: absolute;
  top: 0.35rem;
  bottom: 0.35rem;
  border-radius: 4px;
  background: rgba(31, 138, 76, 0.45);
}
.cal-mark {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 3px;
  transform: translateX(-50%);
}
.cal-mark.is-expected {
  background: #5a3416;
}
.cal-mark.is-planned {
  background: #9a2a1a;
  width: 4px;
}
.cal-legend {
  margin: 0;
  font-size: 0.78rem;
  color: #6b4f3a;
}
.dot {
  display: inline-block;
  width: 0.7rem;
  height: 0.7rem;
  margin: 0 0.2rem 0 0.6rem;
  border-radius: 2px;
  vertical-align: middle;
}
.dot.is-range {
  background: rgba(31, 138, 76, 0.45);
  margin-left: 0;
}
.dot.is-expected {
  background: #5a3416;
}
.dot.is-planned {
  background: #9a2a1a;
}
.cal-numbers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
  gap: 0.5rem;
  margin: 0;
}
.cal-numbers div {
  padding: 0.4rem 0.6rem;
  border: 1px solid rgba(110, 70, 30, 0.3);
  border-radius: 8px;
  background: #fffaf0;
}
.cal-numbers dt {
  font-size: 0.72rem;
  text-transform: uppercase;
  color: #6b4f3a;
}
.cal-numbers dd {
  margin: 0;
  font-weight: 700;
}
.cal-research {
  padding: 0.5rem 0.7rem;
  border: 1px dashed rgba(110, 70, 30, 0.5);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.5);
}
.cal-research summary {
  cursor: pointer;
  font-size: 0.85rem;
}
.cal-sources {
  margin: 0.5rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.8rem;
}
</style>
