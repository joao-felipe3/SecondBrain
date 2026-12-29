<template>
  <!-- Dados do Health Connect (ADR-049). Ligar é só no app Android; apagar, em qualquer aparelho. -->
  <section v-if="state?.available || nights" class="phone-health" aria-labelledby="phone-health-title">
    <h3 id="phone-health-title" class="title">Dados da pulseira</h3>

    <template v-if="state?.available">
      <p class="note">
        O app lê o que a pulseira gravou no Health Connect, já marca o sono no check-in e confere as
        quests de recuperação. O servidor guarda só uma nota de sono por dia; passos, batimentos e idade
        ficam no celular.
      </p>
      <template v-if="state.on">
        <div class="metrics">
          <label v-for="metric in metrics" :key="metric.id" class="metric">
            <input type="checkbox" :checked="chosen[metric.id]" @change="choose(metric.id, $event)" />
            {{ metric.label }}
          </label>
        </div>
        <template v-if="state.heart !== undefined && chosen.heart">
          <p v-if="state.heart" class="note">{{ heartNote(reading?.heart) }}</p>
          <button v-else type="button" class="action" @click="turn(true)">Permitir batimentos</button>
        </template>
        <label v-if="state.heart !== undefined && chosen.heart" class="metric">
          Sua idade, para a zona 1
          <input
            v-model="age"
            class="age"
            type="number"
            inputmode="numeric"
            min="10"
            max="100"
            @change="saveAge(String(age ?? ''))"
          />
        </label>
        <button type="button" class="action" @click="turn(false)">Parar de usar</button>
      </template>
      <button v-else type="button" class="action" @click="turn(true)">Usar os dados da pulseira</button>
    </template>

    <template v-if="nights">
      <p class="note">
        Guardado no servidor: sono da pulseira em {{ nights }} {{ nights === 1 ? 'dia' : 'dias' }}.
        <span v-if="state?.on && chosen.sleep">Com o sono ligado, o de hoje é enviado de novo.</span>
      </p>
      <button type="button" class="action" @click="drop">
        {{ confirming ? 'Toque de novo para apagar' : 'Apagar o sono enviado' }}
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  chooseMetric,
  forgetSent,
  heartNote,
  phoneHealth,
  usePhoneHealth,
  usesMetric,
  type PhoneHealthStatus,
  type PhoneMetric,
} from '~/composables/utils/phoneHealth';
import { readAge, saveAge } from '~/composables/utils/recoveryCheck';
import { useApiFetch } from '~/composables/useApiFetch';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';

const METRICS: { id: PhoneMetric; label: string }[] = [
  { id: 'sleep', label: 'Sono' },
  { id: 'steps', label: 'Passos' },
  { id: 'heart', label: 'Batimentos' },
];

const health = phoneHealth();
const { reading, sync } = usePhoneHealth();
const state = ref<PhoneHealthStatus | null>(null);
const chosen = reactive({
  sleep: usesMetric('sleep'),
  steps: usesMetric('steps'),
  heart: usesMetric('heart'),
});
const metrics = computed(() =>
  METRICS.filter(({ id }) => id !== 'heart' || state.value?.heart !== undefined),
);
const age = ref<number | string | null>(readAge());
const nights = ref(0);
const confirming = ref(false);

async function count() {
  try {
    const kept = await useApiFetch().get<{ nights: number }>('/durability/measured-sleep');
    nights.value = kept?.nights ?? 0;
  } catch {
    // sem rede não há o que apagar agora
  }
}

async function refresh() {
  await sync();
  await count();
}

async function turn(on: boolean) {
  if (!health) return;
  state.value = on ? await health.enable() : await health.disable();
  await refresh();
}

async function choose(metric: PhoneMetric, event: Event) {
  chosen[metric] = (event.target as HTMLInputElement).checked;
  chooseMetric(metric, chosen[metric]);
  await refresh();
}

async function drop() {
  if (!confirming.value) {
    confirming.value = true;
    return;
  }
  confirming.value = false;
  try {
    await useApiFetch().remove('/durability/measured-sleep');
    forgetSent();
    scheduleCharacterRefresh();
  } finally {
    await count();
  }
}

onMounted(async () => {
  if (health) state.value = await health.status();
  await count();
});
</script>

<style scoped>
.phone-health {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-top: 16px;
}
.title {
  font-size: 1.05rem;
  font-weight: 500;
}
.note {
  opacity: 0.8;
  font-size: 0.9rem;
}
.metrics {
  display: flex;
  flex-wrap: wrap;
  column-gap: 24px;
}
.metric {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
.metric input {
  width: 20px;
  height: 20px;
}
.metric .age {
  width: 72px;
  height: 36px;
  padding: 0 8px;
  color: inherit;
  border: 1px solid currentcolor;
  border-radius: 8px;
}
.action {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid currentcolor;
  border-radius: 8px;
}
</style>
