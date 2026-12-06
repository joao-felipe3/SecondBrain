<template>
  <!-- Registrar o dia: peso, exercício e energia. Fica só neste navegador (ver stores/wellbeing.ts) -->
  <v-dialog
    :model-value="isOpen"
    max-width="560"
    :z-index="10050"
    content-class="wellbeing-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="onToggle"
  >
    <div v-if="isOpen" class="wb-scroll">
      <ScrollPanel
        title="Registrar o Dia"
        subtitle="Peso e exercício · só neste navegador"
        @close="close"
      >
        <form class="wb-form" @submit.prevent="save">
          <section class="wb-section" aria-labelledby="wb-exercise-title">
            <h3 id="wb-exercise-title"><span class="wb-seal" aria-hidden="true">⚔</span> Exercício</h3>
            <div class="wb-row">
              <TextField v-model="minutes" label="Minutos" />
              <Select v-model="activity" label="Atividade" :items="ACTIVITIES" />
            </div>
          </section>

          <section class="wb-section" aria-labelledby="wb-weight-title">
            <h3 id="wb-weight-title"><span class="wb-seal" aria-hidden="true">⚖</span> Peso</h3>
            <TextField v-model="weight" label="Peso em kg (opcional)" />
            <p class="wb-note">
              <template v-if="store.baseline">Base: {{ fmtKg(store.baseline) }}.</template>
              <template v-else>A primeira pesagem vira a base.</template>
              O corpo do herói só muda com "Corpo segue meus registros" ligado na ficha.
            </p>
          </section>

          <p v-if="error" class="wb-error" role="alert">{{ error }}</p>
          <div class="wb-actions">
            <button type="submit" class="wb-btn">Registrar</button>
          </div>
        </form>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import TextField from '~/components/shared/fields/TextField.vue';
import Select from '~/components/shared/fields/Select.vue';
import { notify } from '~/composables/ui/useNotice';
import { closeWellbeingLog, useWellbeingDialog } from '~/composables/ui/useWellbeingDialog';
import { useWellbeingStore } from '~/stores/wellbeing';

const ACTIVITIES = [
  'Caminhada',
  'Corrida',
  'Musculação',
  'Bicicleta',
  'Natação',
  'Esporte',
  'Alongamento',
  'Outra',
];

const store = useWellbeingStore();
const { isOpen } = useWellbeingDialog();

const minutes = ref<string | number>('');
const activity = ref<string | null>(null);
const weight = ref<string | number>('');
const error = ref('');

watch(isOpen, (open) => {
  if (!open) return;
  store.load();
  minutes.value = '';
  activity.value = null;
  weight.value = '';
  error.value = '';
});

/** aceita vírgula decimal ("82,5") */
const parseNum = (v: string | number) => {
  const s = String(v ?? '')
    .trim()
    .replace(',', '.');
  return s === '' ? null : Number(s);
};
const fmtKg = (kg: number) => `${kg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;

function save() {
  const kg = parseNum(weight.value);
  const min = parseNum(minutes.value);
  if (kg !== null && !(kg >= 20 && kg <= 400)) {
    error.value = 'Peso fora do esperado (20 a 400 kg).';
    return;
  }
  if (min !== null && !(min > 0 && min <= 1440)) {
    error.value = 'Minutos de exercício entre 1 e 1440.';
    return;
  }
  const added = store.log({
    weightKg: kg,
    exerciseMinutes: min,
    activity: activity.value,
  });
  if (!added) {
    error.value = 'Preencha ao menos um campo.';
    return;
  }
  notify('Dia registrado.', 'success');
  close();
}

const close = () => closeWellbeingLog();
const onToggle = (open: boolean) => {
  if (!open) close();
};
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.wellbeing-dialog-content {
  height: min(92vh, 760px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .wellbeing-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped>
.wb-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  font-family: 'IM Fell English', Georgia, serif;
}

.wb-section {
  margin-bottom: 1rem;
}

.wb-section h3 {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin: 0 0 0.45rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.35rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.wb-section h3::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, var(--ink-soft), transparent);
}

.wb-seal {
  display: inline-grid;
  place-items: center;
  width: 1.6rem;
  height: 1.6rem;
  border-radius: 47% 53% 45% 55% / 52% 46% 54% 48%;
  font-size: 0.85rem;
  color: #f8e7c8;
  background: radial-gradient(circle at 36% 30%, #d25540, #96241a 55%, #5c0f0a);
}

.wb-btn:focus-visible {
  outline: 2px solid #b8860b;
  outline-offset: 2px;
}

.wb-row {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 0.6rem;
}

.wb-note {
  margin: 0.2rem 0 0;
  font-size: 0.9rem;
  color: var(--ink-soft);
}

.wb-error {
  margin: 0 0 0.5rem;
  color: #8e1408;
}

.wb-actions {
  display: flex;
  justify-content: flex-end;
}

.wb-btn {
  padding: 0.4rem 1.2rem;
  border-radius: 6px;
  font: inherit;
  font-size: 1.05rem;
  color: #241002;
  background: linear-gradient(180deg, #f0cf72, #c9962e);
  border: 1px solid #7a5512;
  cursor: pointer;
}

@media (max-width: 600px) {
  .wb-row {
    grid-template-columns: 1fr;
  }
}
</style>
