<template>
  <article class="profile-card" aria-label="Revisão semanal em 5 minutos">
    <h3>🧭 Revisão da semana em 5 minutos (Item 34)</h3>
    <p class="kitchen-muted">
      Sem culpa e sem textão: marque o que atrapalhou nesta semana ({{ formatShortDate(weekStart) }}) e
      defina <strong>1 único ajuste prático</strong> para a próxima.
    </p>

    <form class="review-form" @submit.prevent="handleSave">
      <div class="training-days-block">
        <span>O que mais atrapalhou esta semana?</span>
        <div class="training-days-pills">
          <button
            v-for="(label, key) in WEEKLY_BLOCKER_LABELS"
            :key="key"
            type="button"
            class="filter-pill"
            :class="{ 'is-active': selectedBlockers.includes(key) }"
            :data-blocker="key"
            @click="toggleBlocker(key)"
          >
            {{ label }}
          </button>
        </div>
      </div>

      <label>
        <span>O que funcionou bem? (opcional)</span>
        <input
          v-model="whatWorked"
          type="text"
          class="kitchen-input"
          maxlength="400"
          placeholder="Ex.: Marmitas de domingo salvaram segunda e terça"
        />
      </label>

      <label>
        <span>1 ajuste para a próxima semana *</span>
        <input
          v-model="oneAdjustment"
          type="text"
          class="kitchen-input"
          required
          maxlength="300"
          data-input="one-adjustment"
          placeholder="Ex.: Deixar lanche portátil pronto para os dias fora de casa"
        />
      </label>

      <div class="editor-footer">
        <button
          type="submit"
          class="kitchen-btn is-primary"
          :disabled="busy || !oneAdjustment.trim()"
          data-action="save-weekly-review"
        >
          Salvar revisão da semana
        </button>
      </div>
    </form>

    <div v-if="reviews.length > 0" class="review-history">
      <h4>Últimos ajustes</h4>
      <ul class="peri-workout-list">
        <li v-for="rev in reviews.slice(0, 4)" :key="rev.id" class="peri-workout-item">
          <div>
            <strong>Semana de {{ formatShortDate(rev.weekStart) }}</strong>
            <p>Ajuste: {{ rev.oneAdjustment }}</p>
            <p v-if="rev.blockers.length > 0" class="kitchen-muted">
              Pontos de atrito:
              {{ rev.blockers.map((b) => WEEKLY_BLOCKER_LABELS[b]).join(', ') }}
            </p>
          </div>
        </li>
      </ul>
    </div>
  </article>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { formatShortDate } from '../kitchen.types';
import {
  WEEKLY_BLOCKER_LABELS,
  type WeeklyHealthBlocker,
  type WeeklyHealthReview,
} from '../health-review.types';
import type { SaveWeeklyReviewPayload } from '../composables/useHealthReview';

const props = defineProps<{
  weekStart: string;
  reviews: WeeklyHealthReview[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'save-review': [weekStart: string, payload: SaveWeeklyReviewPayload];
}>();

const selectedBlockers = ref<WeeklyHealthBlocker[]>([]);
const whatWorked = ref('');
const oneAdjustment = ref('');

watch(
  () => [props.weekStart, props.reviews] as const,
  ([ws, list]) => {
    const existing = list.find((r) => r.weekStart === ws);
    selectedBlockers.value = existing ? [...existing.blockers] : [];
    whatWorked.value = existing?.whatWorked ?? '';
    oneAdjustment.value = existing?.oneAdjustment ?? '';
  },
  { immediate: true },
);

function toggleBlocker(key: WeeklyHealthBlocker) {
  if (selectedBlockers.value.includes(key)) {
    selectedBlockers.value = selectedBlockers.value.filter((b) => b !== key);
  } else {
    selectedBlockers.value = [...selectedBlockers.value, key];
  }
}

function handleSave() {
  if (!oneAdjustment.value.trim()) return;
  emit('save-review', props.weekStart, {
    blockers: selectedBlockers.value,
    whatWorked: whatWorked.value.trim(),
    oneAdjustment: oneAdjustment.value.trim(),
  });
}
</script>
