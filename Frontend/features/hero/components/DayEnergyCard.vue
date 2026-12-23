<template>
  <!-- Energia do dia (Fase 14, itens 8 a 10): dois toques de manhã dão o orçamento e o modo do dia -->
  <section v-if="view && isActive" class="day-energy" aria-labelledby="day-energy-title">
    <h3 id="day-energy-title" class="section-title">Energia do dia</h3>

    <template v-if="asking">
      <p id="day-sleep-label" class="row-label">Como foi o sono?</p>
      <div class="options" role="group" aria-labelledby="day-sleep-label">
        <button
          v-for="o in SLEEP_OPTIONS"
          :key="o.value"
          type="button"
          class="option"
          :class="{ 'is-current': sleep === o.value }"
          :aria-pressed="sleep === o.value"
          :disabled="busy"
          @click="pickSleep(o.value)"
        >
          {{ o.label }}
        </button>
      </div>
      <p id="day-disposition-label" class="row-label">E a disposição?</p>
      <div class="options" role="group" aria-labelledby="day-disposition-label">
        <button
          v-for="o in DISPOSITION_OPTIONS"
          :key="o.value"
          type="button"
          class="option"
          :class="{ 'is-current': disposition === o.value }"
          :aria-pressed="disposition === o.value"
          :disabled="busy"
          @click="pickDisposition(o.value)"
        >
          {{ o.label }}
        </button>
      </div>
      <p class="note">
        {{
          view.checkedIn
            ? 'Responda as duas para refazer o check-in.'
            : 'Se preferir, marque só a energia, logo abaixo.'
        }}
        <button v-if="view.checkedIn" type="button" class="link" @click="editing = false">
          Cancelar
        </button>
      </p>
    </template>

    <template v-else>
      <p v-if="view.level === null" class="summary" role="status">
        Respostas guardadas neste aparelho. A Energia de hoje aparece quando a conexão voltar.
      </p>
      <p v-else class="summary" role="status">
        Começou em <strong>{{ view.level }}/100</strong>
        <template v-if="view.average !== null"> · média recente {{ view.average }}</template>
        <template v-else> · ainda aprendendo a sua média</template>
        <template v-if="view.durabilityBonus"> · +{{ view.durabilityBonus }} da base firme</template>
      </p>

      <div v-if="view.mode === 'survival'" class="mode is-survival">
        <p v-if="view.choice === 'dismiss'">Survival dispensado: hoje vale a capacidade cheia.</p>
        <template v-else>
          <p>
            <strong>Survival.</strong> Energia bem abaixo do seu normal: o plano de hoje usa 60% da
            capacidade.
          </p>
          <button type="button" class="option" :disabled="busy" @click="choose('dismiss')">
            Dispensar hoje
          </button>
        </template>
      </div>

      <div v-else-if="view.mode === 'berserk' && view.choice !== 'dismiss'" class="mode is-berserk">
        <p v-if="view.choice === 'accept'">
          <strong>Berserk.</strong> O plano de hoje usa 120% da capacidade.
        </p>
        <p v-else><strong>Dia forte.</strong> Hoje cabe mais: quer usar 120% da capacidade (Berserk)?</p>
        <div class="options">
          <button
            v-if="view.choice !== 'accept'"
            type="button"
            class="option"
            :disabled="busy"
            @click="choose('accept')"
          >
            Usar
          </button>
          <button type="button" class="option" :disabled="busy" @click="choose('dismiss')">
            {{ view.choice === 'accept' ? 'Voltar ao normal' : 'Hoje não' }}
          </button>
        </div>
      </div>

      <p v-if="view.level !== null" class="note">
        <template v-if="view.rested">Descansado: +50% de XP hoje. </template>
        <button type="button" class="link" @click="edit">
          {{ view.source === 'slider' ? 'Fazer o check-in completo' : 'Corrigir' }}
        </button>
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useCharacter } from '~/composables/useCharacter';
import { useDurability } from '~/composables/useDurability';
import {
  DISPOSITION_OPTIONS,
  SLEEP_OPTIONS,
  dayEnergyOf,
  type DayChoice,
  type Disposition,
  type SleepReply,
} from '~/composables/utils/dayEnergy';
import { useWellbeingStore } from '~/stores/wellbeing';

const { snapshot, isActive, dayCheckIn, chooseDayMode } = useCharacter();
const view = computed(() => dayEnergyOf(snapshot.value));

const editing = ref(false);
const busy = ref(false);
const sleep = ref<SleepReply | null>(null);
const disposition = ref<Disposition | null>(null);
const asking = computed(() => editing.value || !view.value?.checkedIn);

// o sono já respondido no painel da Durabilidade chega marcado; num dia novo, tudo recomeça
watch(
  () => [view.value?.day, view.value?.sleep] as const,
  ([day, answered], previous) => {
    if (day !== previous?.[0]) disposition.value = null;
    sleep.value = answered ?? null;
  },
  { immediate: true },
);

function edit() {
  disposition.value = null;
  editing.value = true;
}

function pickSleep(value: SleepReply) {
  sleep.value = value;
  void submit();
}

function pickDisposition(value: Disposition) {
  disposition.value = value;
  void submit();
}

/** Manda quando as duas respostas estão dadas, em qualquer ordem. */
async function submit() {
  if (!sleep.value || !disposition.value || busy.value) return;
  busy.value = true;
  const ok = await dayCheckIn(sleep.value, disposition.value);
  busy.value = false;
  if (!ok) {
    disposition.value = null;
    return;
  }
  editing.value = false;
  const level = view.value?.level;
  if (typeof level === 'number') useWellbeingStore().log({ energy: level, energySource: 'manual' });
  const { state, fetchDurability } = useDurability();
  if (state.value?.enabled) void fetchDurability();
}

async function choose(choice: DayChoice) {
  busy.value = true;
  await chooseDayMode(choice);
  busy.value = false;
}
</script>

<style scoped>
.day-energy {
  margin-bottom: 1rem;
}

.row-label {
  margin: 0.55rem 0 0.25rem;
  font-size: 0.72rem;
  color: var(--ink-soft);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.option {
  min-height: 2.25rem;
  padding: 0.3rem 0.85rem;
  font: inherit;
  font-size: 0.85rem;
  color: var(--ink);
  background: hsla(35, 50%, 70%, 0.35);
  border: 1px dashed rgba(92, 58, 30, 0.5);
  border-radius: 999px;
  cursor: pointer;
}

.option:hover:not(:disabled) {
  background: hsla(35, 60%, 65%, 0.65);
}

.option:disabled {
  cursor: progress;
  opacity: 0.7;
}

.option.is-current {
  font-weight: 700;
  background: linear-gradient(180deg, hsl(45, 85%, 72%), hsl(40, 75%, 58%));
  border-color: hsl(38, 70%, 35%);
  border-style: solid;
}

.summary,
.mode p {
  margin: 0 0 0.35rem;
  font-size: 0.9rem;
}

.mode {
  padding: 0.5rem 0.7rem;
  margin: 0.4rem 0;
  border-left: 3px solid hsl(38, 70%, 35%);
}

.mode.is-survival {
  border-left-color: hsl(205, 35%, 38%);
}

.note {
  margin: 0.4rem 0 0;
  font-size: 0.82rem;
  color: var(--ink-soft);
}

.link {
  padding: 0;
  font: inherit;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
  background: none;
  border: none;
}

.option:focus-visible,
.link:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}
</style>
