<!-- As respostas dos check-ins na visão "Sobre mim" da Evolução (ADR-038). Era a aba "EMA & Correlações" da Torre. -->
<template>
  <EvolutionPanel
    title="Como tenho me sentido?"
    :state="state"
    :unknown="summary?.sampleCount ? undefined : 'As médias aparecem depois do seu primeiro check-in.'"
    @retry="load"
  >
    <div v-if="summary" class="load">
      <div class="block">
        <dl class="numbers">
          <div v-for="dim in answered" :key="dim.key">
            <dt>{{ dim.label }}</dt>
            <dd>{{ dim.value }}</dd>
          </div>
        </dl>
        <p class="hint">
          Média de 1 a 5
          {{
            summary.sampleCount === 1 ? 'do seu check-in' : `dos seus ${summary.sampleCount} check-ins`
          }}
          dos últimos 30 dias.
        </p>
        <ul v-if="summary.insights.length">
          <li v-for="insight in summary.insights" :key="insight">{{ insight }}</li>
        </ul>
        <p v-if="!summary.sufficientSample" class="hint">
          Com {{ summary.minSamplesRequired }} check-ins dá para comparar com o seu foco:
          {{ missing === 1 ? 'falta 1' : `faltam ${missing}` }}.
        </p>
      </div>
      <div v-if="parts.length" class="block">
        <h4>Por parte do dia</h4>
        <ul>
          <li v-for="part in parts" :key="part.dayPart" class="row">
            <strong>{{ PART_LABELS[part.dayPart] }}</strong>
            <span>{{ partText(part) }}</span>
          </li>
        </ul>
      </div>
      <p class="hint">É uma contagem do que aconteceu, não uma prova da causa.</p>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useMonitoring, type EmaDayPartView } from '~/composables/useMonitoring';
import type { EmaQuestionKey } from '~/composables/useSettings';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import { clock } from '~/features/evolution/utils/evolution';

const { emaSummary: summary, loadEmaSummary } = useMonitoring();
const loading = ref(true);
const state = computed(() => (summary.value ? 'ready' : loading.value ? 'loading' : 'failed'));

const LABELS: Record<EmaQuestionKey, string> = {
  energy: 'Energia',
  mood: 'Humor',
  clarity: 'Clareza',
  anxiety: 'Ansiedade',
};
const PART_LABELS: Record<EmaDayPartView['dayPart'], string> = {
  morning: 'Manhã',
  afternoon: 'Tarde',
  evening: 'Noite',
  night: 'Madrugada',
};

/** Só o que a pessoa responde: quem escolheu duas perguntas não vê quatro números. */
const answered = computed(() =>
  (Object.keys(LABELS) as EmaQuestionKey[]).flatMap((key) => {
    const value = summary.value?.averagesByDimension[key];
    return typeof value === 'number'
      ? [{ key, label: LABELS[key], value: value.toLocaleString('pt-BR') }]
      : [];
  }),
);
const missing = computed(() =>
  summary.value ? summary.value.minSamplesRequired - summary.value.sampleCount : 0,
);
const parts = computed(
  () => summary.value?.byDayPart.filter((part) => part.checkinsCount || part.deepMinutes) ?? [],
);

function partText({ checkinsCount, deepMinutes, focusCompletionRate }: EmaDayPartView): string {
  const texts = [
    checkinsCount && (checkinsCount === 1 ? '1 check-in' : `${checkinsCount} check-ins`),
    deepMinutes && `${clock(deepMinutes)} de foco`,
    focusCompletionRate !== null && `${Math.round(focusCompletionRate * 100)}% até o fim`,
  ];
  return texts.filter(Boolean).join(' · ');
}

async function load() {
  loading.value = true;
  await loadEmaSummary();
  loading.value = false;
}
onMounted(load);
</script>

<style scoped src="../../mirror/components/mirrorPanel.css"></style>
<style scoped>
.load {
  margin-top: 0.5rem;
}
</style>
