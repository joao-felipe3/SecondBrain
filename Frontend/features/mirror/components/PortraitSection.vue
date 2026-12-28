<template>
  <!-- o que o app observou e, se a pessoa quiser, o que ela conta de si (Fase 15B, item 27) -->
  <EvolutionPanel v-if="view && text" title="O que o app já sabe de mim?" state="ready">
    <div class="block">
      <ul v-if="text.known.length">
        <li v-for="line in text.known" :key="line">{{ line }}</li>
      </ul>
      <details v-if="text.missing.length">
        <summary>O que ele ainda não sabe</summary>
        <ul>
          <li v-for="line in text.missing" :key="line" class="hint">{{ line }}</li>
        </ul>
      </details>

      <form v-if="editing" class="card questions" @submit.prevent="save">
        <p class="hint">Três perguntas, todas opcionais. As respostas não vão para a IA.</p>
        <label class="question">
          O que você mais quer conquistar nos próximos meses?
          <input v-model="goal" :maxlength="GOAL_MAX" placeholder="Ex.: terminar o TCC" />
        </label>
        <div class="question" role="group" aria-label="O que mais atrapalha a sua rotina?">
          O que mais atrapalha a sua rotina?
          <div class="chips">
            <button
              v-for="(label, limit) in LIMIT_LABELS"
              :key="limit"
              type="button"
              class="chip"
              :aria-pressed="limits.includes(limit)"
              @click="toggle(limit)"
            >
              {{ label }}
            </button>
          </div>
        </div>
        <div class="question" role="group" aria-label="Quando você acha que rende mais?">
          Quando você acha que rende mais?
          <div class="chips">
            <button
              v-for="(label, time) in TIME_LABELS"
              :key="time"
              type="button"
              class="chip"
              :aria-pressed="bestTime === time"
              @click="bestTime = bestTime === time ? null : time"
            >
              {{ label }}
            </button>
          </div>
        </div>
        <div class="actions">
          <button type="submit" class="btn" :disabled="busy">Guardar</button>
          <button type="button" class="link" @click="editing = false">Cancelar</button>
        </div>
        <p v-if="failed" class="hint" role="status">Não foi possível guardar agora.</p>
      </form>
      <template v-else>
        <template v-if="said.length">
          <h4>O que você contou</h4>
          <ul>
            <li v-for="line in said" :key="line">{{ line }}</li>
          </ul>
        </template>
        <div class="actions">
          <button v-if="!isComplete(view.said)" type="button" class="btn" @click="edit">
            Completar
          </button>
          <button v-else type="button" class="link" @click="edit">Mudar</button>
        </div>
      </template>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import {
  GOAL_MAX,
  LIMIT_LABELS,
  TIME_LABELS,
  isComplete,
  saidText,
  type BestTime,
  type Limit,
  type SelfProfile,
} from '~/features/mirror/utils/selfProfile';
import { portraitText, type PortraitView } from '~/features/mirror/utils/techniques';

const view = ref<PortraitView | null>(null);
const text = computed(() => (view.value ? portraitText(view.value) : null));
const said = computed(() => saidText(view.value?.said ?? null, view.value?.bestPeriod?.period ?? null));

const editing = ref(false);
const busy = ref(false);
const failed = ref(false);
const goal = ref('');
const limits = ref<Limit[]>([]);
const bestTime = ref<BestTime | null>(null);

onMounted(async () => {
  const { data, error } = await useApi('/mirror/portrait').get<PortraitView>();
  if (!error && data?.windowDays) view.value = data;
});

function edit() {
  const saved = view.value?.said;
  goal.value = saved?.goal ?? '';
  limits.value = [...(saved?.limits ?? [])];
  bestTime.value = saved?.bestTime ?? null;
  failed.value = false;
  editing.value = true;
}

const toggle = (limit: Limit) => {
  limits.value = limits.value.includes(limit)
    ? limits.value.filter((other) => other !== limit)
    : [...limits.value, limit];
};

async function save() {
  busy.value = true;
  const { data, error } = await useApi('/mirror/portrait').post({
    goal: goal.value,
    limits: limits.value,
    bestTime: bestTime.value,
  });
  busy.value = false;
  failed.value = !!error || !data;
  if (failed.value || !view.value) return;
  view.value = { ...view.value, said: (data as { said: SelfProfile | null }).said };
  editing.value = false;
}
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  color: var(--evo-accent, #ffe19a);
  font-size: 0.94rem;
  cursor: pointer;
}
summary::before {
  content: '▸';
  margin-right: 0.5rem;
}
details[open] summary::before {
  content: '▾';
}
.questions {
  gap: 0.8rem;
}
.question {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
</style>
