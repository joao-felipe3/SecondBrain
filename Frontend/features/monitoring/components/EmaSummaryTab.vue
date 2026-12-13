<template>
  <div class="ema-tab">
    <div class="ema-head-row">
      <span>Amostras registradas: <strong>{{ summary?.sampleCount ?? 0 }}</strong></span>
      <button type="button" class="ema-refresh" @click="loadEmaSummary()">Atualizar</button>
    </div>

    <p v-if="summary && !summary.sufficientSample" class="ema-min-notice">
      Registre ao menos {{ summary.minSamplesRequired }} check-ins para liberar correlações entre
      seu estado e a produtividade (faltam {{ summary.minSamplesRequired - summary.sampleCount }}).
    </p>

    <div v-if="summary" class="ema-averages">
      <div v-for="dim in dims" :key="dim.key" class="ema-avg-card">
        <span class="ema-avg-label">{{ dim.label }}</span>
        <strong class="ema-avg-val">{{ summary.averagesByDimension[dim.key] ?? '—' }}</strong>
      </div>
    </div>

    <ul v-if="summary?.insights?.length" class="ema-insights">
      <li v-for="ins in summary.insights" :key="ins" class="ema-insight-item">
        {{ ins }}
      </li>
    </ul>

    <div v-if="summary?.byDayPart?.length" class="ema-parts">
      <p class="ema-parts-title">Por turno (últimos 30 dias):</p>
      <div v-for="p in summary.byDayPart" :key="p.dayPart" class="ema-part-row">
        <strong>{{ partLabel[p.dayPart] }}</strong>
        <span>{{ p.checkinsCount }} check-ins</span>
        <span>{{ p.deepMinutes }} min foco</span>
        <span v-if="p.focusCompletionRate !== null">
          {{ Math.round(p.focusCompletionRate * 100) }}% conclusão
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useMonitoring } from '~/composables/useMonitoring';
import type { EmaQuestionKey } from '~/composables/useSettings';

const { emaSummary, loadEmaSummary } = useMonitoring();
const summary = computed(() => emaSummary.value);

const dims: Array<{ key: EmaQuestionKey; label: string }> = [
  { key: 'energy', label: 'Energia' },
  { key: 'anxiety', label: 'Ansiedade' },
  { key: 'mood', label: 'Humor' },
  { key: 'clarity', label: 'Clareza' },
];

const partLabel: Record<'morning' | 'afternoon' | 'evening' | 'night', string> = {
  morning: 'Manhã',
  afternoon: 'Tarde',
  evening: 'Noite',
  night: 'Madrugada',
};

onMounted(() => {
  void loadEmaSummary();
});
</script>

<style scoped>
.ema-tab { display: flex; flex-direction: column; gap: 12px; }
.ema-head-row { display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; }
.ema-refresh {
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
  border: 1.5px solid #6a4520;
  color: #35190a;
  border-radius: 7px;
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.ema-min-notice {
  margin: 0;
  padding: 10px;
  border-radius: 9px;
  border: 1.5px dashed rgba(106, 69, 32, 0.55);
  background: rgba(255, 246, 224, 0.45);
  font-size: 12px;
  font-style: italic;
  color: #5a3414;
}
.ema-averages { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.ema-avg-card {
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(255, 246, 224, 0.45);
  border: 1.5px solid rgba(106, 69, 32, 0.35);
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
}
.ema-insights { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; }
.ema-parts { display: flex; flex-direction: column; gap: 6px; }
.ema-parts-title { margin: 0; font-size: 12px; font-weight: 700; }
.ema-part-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 7px;
  background: rgba(255, 246, 224, 0.35);
  border: 1px solid rgba(106, 69, 32, 0.25);
  font-size: 11.5px;
}
</style>
