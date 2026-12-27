<template>
  <!-- A Durabilidade aberta na aba Vitais: os três pilares e, quando a base cede, o aviso com a dispensa e a dívida -->
  <div v-if="state?.enabled" class="durability">
    <dl class="pillars">
      <div v-for="(name, key) in PILLARS" :key="key" class="pillar">
        <dt>
          {{ name }}
          <small v-if="state.pillars?.[key]?.calibrating">calibrando</small>
        </dt>
        <dd>
          <span class="track" aria-hidden="true"
            ><span class="fill" :style="{ width: `${percent(key)}%` }"></span
          ></span>
          {{ percent(key) }}
        </dd>
      </div>
    </dl>

    <div v-if="state.damaged" class="callout is-damaged" role="status">
      <p><strong>Armadura avariada</strong> (abaixo de 40%): missões profundas rendem metade do XP.</p>
      <span v-if="state.bypassToday">Penalidade dispensada hoje</span>
      <button v-else type="button" class="btn is-bypass" :disabled="busy" @click="bypass()">
        Dispensar penalidade hoje
      </button>
    </div>

    <div v-if="state.debt && !help" class="callout is-debt" role="status">
      <p>
        <strong>Dívida de manutenção: hora de reforçar a base.</strong>
        <span v-for="(item, index) in state.debt.suggestions" :key="index" class="debt">
          {{ PILLARS[item.pillar] }}: {{ item.title }}
        </span>
      </p>
    </div>
    <p v-else-if="!state.debt && state.noDataDays" class="note no-data-note" role="status">
      Sem dados há {{ state.noDataDays }} dias: registre seu sono ou conclua um Upkeep para calibrar os
      pilares.
    </p>

    <!-- a pergunta mora na aba Hoje; aqui só quando ela não aparece lá (jogo pausado) -->
    <div v-if="asksSleep" class="ask" role="group" aria-labelledby="hero-sleep-label">
      <p id="hero-sleep-label" class="ask-label">Como foi seu sono?</p>
      <div class="options">
        <button
          v-for="o in SLEEP_OPTIONS"
          :key="o.value"
          type="button"
          class="option"
          :disabled="busy"
          @click="recordSleep(o.value)"
        >
          {{ o.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useCharacter } from '~/composables/useCharacter';
import { useDurability, type DurabilityPillar } from '~/composables/useDurability';
import { useHelpOffer } from '~/composables/useHelpOffer';
import { SLEEP_OPTIONS, dayEnergyOf } from '~/composables/utils/dayEnergy';

const PILLARS: Record<DurabilityPillar, string> = {
  sleep: 'Sono',
  food: 'Alimentação',
  order: 'Ordem',
};

const { state, busy, recordSleep, bypass } = useDurability();
const { snapshot, isActive } = useCharacter();
/** Num dia ruim, uma ajuda por vez: a dívida espera a da vez. */
const { help } = useHelpOffer();

const percent = (key: DurabilityPillar) =>
  Math.min(100, Math.max(0, Math.round(state.value?.pillars?.[key]?.value ?? 70)));
const asksSleep = computed(
  () => !state.value?.sleepAnsweredToday && !(isActive.value && dayEnergyOf(snapshot.value)),
);
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.durability {
  display: grid;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.pillars {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem 1.5rem;
  margin: 0;
}

.pillar dt {
  font-size: 0.875rem;
  font-weight: 600;
}

.pillar dt small {
  font-size: 0.78rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.pillar dd {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.track {
  flex: 1;
  height: 0.5rem;
  overflow: hidden;
  background: color-mix(in srgb, var(--vital-durability) 22%, transparent);
  border-radius: 999px;
}

.fill {
  display: block;
  height: 100%;
  background: var(--vital-durability);
  border-radius: inherit;
}

.is-damaged {
  --tone: 4, 65%, 36%;
}

.debt {
  display: block;
}

html.is-phone .pillars {
  grid-template-columns: minmax(0, 1fr);
}
</style>
