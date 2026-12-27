<template>
  <div v-if="emaEnabled" class="ema-quick">
    <p class="ema-quick-title">Check-in rápido (2 cliques)</p>
    <div v-for="dim in questions" :key="dim" class="ema-quick-row">
      <span class="ema-quick-label">{{ labels[dim] }}:</span>
      <div class="ema-quick-scale" role="group" :aria-label="`Avaliar ${labels[dim]}`">
        <button
          v-for="score in [1, 2, 3, 4, 5]"
          :key="score"
          type="button"
          class="ema-score-btn"
          :class="{ 'is-picked': picked[dim] === score }"
          :disabled="saving"
          @click="pick(dim, score)"
        >
          {{ score }}
        </button>
      </div>
    </div>
    <p v-if="savedMsg" class="ema-saved">{{ savedMsg }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useMonitoring } from '~/composables/useMonitoring';
import { useSettings, type EmaQuestionKey } from '~/composables/useSettings';

const { effective } = useSettings();
const { submitEma } = useMonitoring();

const labels: Record<EmaQuestionKey, string> = {
  energy: 'Energia',
  mood: 'Humor',
  anxiety: 'Ansiedade',
  clarity: 'Clareza',
};

const emaEnabled = computed(() => effective.value.emaEnabled === true);
const questions = computed<EmaQuestionKey[]>(() => {
  const raw = effective.value.emaQuestions;
  return Array.isArray(raw) && raw.length ? raw.slice(0, 2) : ['energy', 'anxiety'];
});

const picked = reactive<Partial<Record<EmaQuestionKey, number>>>({});
const saving = ref(false);
const savedMsg = ref('');

async function pick(dim: EmaQuestionKey, score: number) {
  picked[dim] = score;
  const allAnswered = questions.value.every((q) => typeof picked[q] === 'number');
  if (!allAnswered) return;

  saving.value = true;
  try {
    const payload: Partial<Record<EmaQuestionKey, number>> = {};
    for (const q of questions.value) {
      payload[q] = picked[q];
    }
    await submitEma(payload);
    savedMsg.value = 'Check-in EMA salvo!';
    for (const q of questions.value) {
      delete picked[q];
    }
    setTimeout(() => {
      savedMsg.value = '';
    }, 2200);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.ema-quick {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(212, 165, 55, 0.25);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.ema-quick-title {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 700;
  opacity: 0.9;
}
.ema-quick-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.ema-quick-label {
  font-size: 0.72rem;
}
.ema-quick-scale {
  display: flex;
  gap: 4px;
}
.ema-score-btn {
  width: 22px;
  height: 22px;
  border-radius: 5px;
  border: 1px solid rgba(212, 165, 55, 0.35);
  background: rgba(255, 255, 255, 0.06);
  color: inherit;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
}
.ema-score-btn.is-picked {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.28);
}
.ema-saved {
  margin: 2px 0 0;
  font-size: 0.7rem;
  color: #86efac;
}
html.is-phone .ema-score-btn {
  min-width: 44px;
  min-height: 44px;
  font-size: 0.9rem;
}
</style>
