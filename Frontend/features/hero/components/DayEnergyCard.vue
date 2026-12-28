<template>
  <!-- Energia do dia (Fase 14, itens 8 a 10): dois toques de manhã dão o orçamento e o modo do dia -->
  <section v-if="view && isActive" class="day-energy" aria-labelledby="day-energy-title">
    <div class="section-head">
      <h3 id="day-energy-title" class="section-title">Energia do dia</h3>
      <button v-if="asking && view.checkedIn" type="button" class="link" @click="editing = false">
        Cancelar
      </button>
      <span v-else-if="asking" class="note">ou marque só a energia, logo abaixo</span>
      <button v-else-if="view.level !== null" type="button" class="link" @click="edit">
        {{ view.source === 'slider' ? 'Fazer o check-in completo' : 'Corrigir' }}
      </button>
    </div>

    <p v-if="measured" class="note measured">{{ measured }}</p>

    <template v-if="asking">
      <div class="ask" role="group" aria-labelledby="day-sleep-label">
        <p id="day-sleep-label" class="ask-label">Como foi o sono?</p>
        <div class="options">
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
      </div>
      <div class="ask" role="group" aria-labelledby="day-disposition-label">
        <p id="day-disposition-label" class="ask-label">E a disposição?</p>
        <div class="options">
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
      </div>
    </template>

    <p v-else-if="view.level === null" class="summary" role="status">
      Respostas guardadas neste aparelho. A Energia de hoje aparece quando a conexão voltar.
    </p>
    <div
      v-else-if="mode"
      class="callout"
      :class="{ 'is-survival': view.mode === 'survival' }"
      role="status"
    >
      <p>
        <strong>{{ mode.name }}.</strong> {{ started }} {{ mode.text }}
      </p>
      <div class="callout-actions">
        <button v-if="mode.offered" type="button" class="btn" :disabled="busy" @click="choose('accept')">
          Usar
        </button>
        <button
          type="button"
          class="btn"
          :class="{ 'is-quiet': view.mode === 'berserk' }"
          :disabled="busy"
          @click="choose('dismiss')"
        >
          {{ mode.dismiss }}
        </button>
      </div>
    </div>
    <p v-else class="summary" role="status">
      {{ started }}
      <template v-if="view.mode === 'survival'">
        Survival dispensado: hoje vale a capacidade cheia.
      </template>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useCharacter } from '~/composables/useCharacter';
import { measuredNote, usePhoneHealth } from '~/composables/utils/phoneHealth';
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
const { state: durability, recordSleep, fetchDurability } = useDurability();
const view = computed(() => dayEnergyOf(snapshot.value));
const { reading } = usePhoneHealth();
const measured = computed(() => measuredNote(reading.value));

const editing = ref(false);
const busy = ref(false);
const sleep = ref<SleepReply | null>(null);
const disposition = ref<Disposition | null>(null);
const asking = computed(() => editing.value || !view.value?.checkedIn);

/** "Começou em 74/100, média recente 66, +5 da base firme. Descansado: +50% de XP hoje." */
const started = computed(() => {
  const v = view.value;
  if (!v || v.level === null) return '';
  const average = v.average === null ? 'ainda aprendendo a sua média' : `média recente ${v.average}`;
  const bonus = v.durabilityBonus ? `, +${v.durabilityBonus} da base firme` : '';
  const rested = v.rested ? ' Descansado: +50% de XP hoje.' : '';
  return `Começou em ${v.level}/100, ${average}${bonus}.${rested}`;
});

/** O modo do dia que muda o plano ou pede resposta. Dispensado, sobra só a leitura do dia. */
const mode = computed(() => {
  const v = view.value;
  if (!v || v.choice === 'dismiss') return null;
  if (v.mode === 'survival')
    return {
      name: 'Survival',
      text: 'O plano de hoje usa 60% da capacidade.',
      dismiss: 'Dispensar hoje',
    };
  if (v.mode !== 'berserk') return null;
  return v.choice === 'accept'
    ? {
        name: 'Berserk',
        text: 'O plano de hoje usa 120% da capacidade.',
        dismiss: 'Voltar ao normal',
      }
    : {
        name: 'Dia forte',
        text: 'Quer usar 120% da capacidade (Berserk)?',
        dismiss: 'Hoje não',
        offered: true,
      };
});

// o sono já respondido no Gabinete chega marcado; num dia novo, tudo recomeça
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
  if (!sleep.value || busy.value) return;
  if (!disposition.value) return void noteSleep(sleep.value);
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
  if (durability.value?.enabled) void fetchDurability();
}

/** Só o sono já vale para a Durabilidade: quem para aí não perde a resposta. Ao corrigir, ela espera a outra. */
async function noteSleep(answer: SleepReply) {
  if (!durability.value?.enabled || view.value?.checkedIn) return;
  try {
    await recordSleep(answer);
  } catch {
    // vai junto com a disposição
  }
}

async function choose(choice: DayChoice) {
  busy.value = true;
  await chooseDayMode(choice);
  busy.value = false;
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.summary {
  margin: 0;
  font-size: 0.92rem;
}

.measured {
  margin: 0 0 8px;
}

.is-survival {
  --tone: 205, 55%, 32%;
}
</style>
