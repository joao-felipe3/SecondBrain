<template>
  <!-- Aviso leve de vital crítico (Fase 14, item 7). Com a Vigília ligada, quem mostra é o cartão dela -->
  <aside v-if="current" class="vital-alert" role="status" aria-live="polite" aria-label="Aviso do herói">
    <strong class="title">{{ current.title }}</strong>
    <p class="message">{{ current.message }}</p>
    <div class="actions">
      <button type="button" class="btn is-primary" @click="acceptIntervention(current._id)">
        Entendido
      </button>
      <button type="button" class="btn" @click="snoozeIntervention(current._id, 60)">Adiar 1h</button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { useEffortPrompt } from '~/composables/useEffortPrompt';
import { useMonitoring } from '~/composables/useMonitoring';
import { criticalVitals } from '~/composables/utils/vitals';

/** O aviso nasce num ouvinte do servidor, logo depois da mudança. */
const ALERT_DELAY_MS = 1500;

const { isEnabled, isPaused, interventions, loadInterventions, acceptIntervention, snoozeIntervention } =
  useMonitoring();

const { prompt } = useEffortPrompt();
/** A pergunta do esforço usa o mesmo canto no celular: o aviso espera por ela. */
const current = computed(() =>
  prompt.value || (isEnabled.value && !isPaused.value)
    ? null
    : (interventions.value.find((i) => i.origin === 'vitals') ?? null),
);

let timer: ReturnType<typeof setTimeout> | null = null;
const stop = () => {
  if (timer) clearTimeout(timer);
  timer = null;
};
// só pergunta ao servidor quando um vital acaba de ficar crítico (ou já estava ao abrir o app)
watch(
  () => criticalVitals(currentCharacter.value).join(),
  (now, before = '') => {
    const known = before.split(',');
    if (!now || now.split(',').every((v) => known.includes(v))) return;
    stop();
    timer = setTimeout(() => void loadInterventions(), ALERT_DELAY_MS);
  },
  { immediate: true },
);
onBeforeUnmount(stop);
</script>

<style scoped>
.vital-alert {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 960;
  width: min(350px, calc(100vw - 32px));
  padding: 12px 14px;
  color: #35190a;
  background: radial-gradient(ellipse at top left, #f7dfae 0%, #e7c582 100%);
  border: 2.5px solid #6a4520;
  border-radius: 12px;
  box-shadow: 0 12px 30px rgba(10, 4, 0, 0.45);
}

.title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
}

.message {
  margin: 6px 0 10px;
  font-size: 0.85rem;
  line-height: 1.4;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.btn {
  min-height: 2.25rem;
  padding: 4px 14px;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  color: #35190a;
  background: rgba(255, 248, 228, 0.55);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 7px;
  cursor: pointer;
}

.btn.is-primary {
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
  border: 1.5px solid #6a4520;
}

.btn:focus-visible {
  outline: 2px solid #6a4520;
  outline-offset: 2px;
}
</style>
