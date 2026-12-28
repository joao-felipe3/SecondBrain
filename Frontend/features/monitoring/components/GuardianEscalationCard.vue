<!-- Escalada no dia (Fase 13, item 15; ADR-019): opt-in; reincidências endurecem até bloqueio duro e voltam ao padrão amanhã. -->
<template>
  <section class="escalation" aria-labelledby="escalation-title">
    <h4 id="escalation-title" class="sub-title">Escalada no dia</h4>
    <p class="note">
      Quando ligada, reincidências na mesma categoria endurecem a próxima intervenção (aviso → bloqueio
      suave → bloqueio duro) e o nível volta ao padrão no dia seguinte.
    </p>
    <label class="check">
      <input
        type="checkbox"
        :disabled="busy"
        :checked="escalation.enabled"
        @change="emit('change', { enabled: !escalation.enabled })"
      />
      Endurecer com reincidências no dia
    </label>

    <div v-if="escalation.enabled" class="details">
      <label class="pick">
        <span>No bloqueio duro, ao abrir um programa</span>
        <select class="field" :disabled="busy" :value="escalation.appAction" @change="onAppAction">
          <option value="minimize">Minimizar a janela (padrão)</option>
          <option value="close">Pedir fechamento normal (sem matar processo)</option>
        </select>
      </label>

      <p v-if="state?.releasedToday" class="note" role="status">
        Emergência usada hoje: a escalada está suspensa até amanhã.
      </p>
      <template v-else-if="activeCategories.length">
        <ul class="levels" aria-label="Nível da escalada hoje">
          <li v-for="item in activeCategories" :key="item.id">
            <strong>{{ LABELS[item.id] }}:</strong> {{ item.label }}
          </li>
        </ul>
        <div v-if="hasHard && warning" class="callout" role="status">
          <p>
            {{ warning }}. Quer suspender a escalada dura até amanhã? Libera na hora, sem penalidade.
          </p>
          <button type="button" class="btn" :disabled="busy" @click="emit('release', `${warning}.`)">
            Voltar ao modo gentil hoje
          </button>
        </div>
        <button
          v-if="hasHard"
          type="button"
          class="btn is-emergency"
          :disabled="busy"
          @click="emit('release', '')"
        >
          Emergência: liberar a escalada até amanhã
        </button>
      </template>
      <p v-else class="note">Nenhuma reincidência hoje: todas as categorias estão no nível de aviso.</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import {
  DOPAMINE_CATEGORY_LABELS as LABELS,
  type ContractAppAction,
  type DopamineCategoryId,
  type GuardianEscalationConfig,
  type GuardianEscalationState,
} from '~/composables/useMonitoring';
import { wellbeingWarning } from '~/composables/utils/vitals';

const props = defineProps<{
  escalation: GuardianEscalationConfig;
  state: GuardianEscalationState | null;
  busy?: boolean;
}>();

const emit = defineEmits<{
  change: [patch: Partial<GuardianEscalationConfig>];
  release: [reason: string];
}>();

const warning = computed(() => wellbeingWarning(currentCharacter.value));

const activeCategories = computed(() => {
  const hits = props.state?.hits ?? {};
  return (Object.keys(LABELS) as DopamineCategoryId[])
    .map((id) => ({ id, count: hits[id] ?? 0 }))
    .filter(({ count }) => count > 0)
    .map(({ id, count }) => ({
      id,
      count,
      label: count >= 2 ? 'Bloqueio duro' : 'Bloqueio suave',
    }));
});

const hasHard = computed(() => activeCategories.value.some((item) => item.count >= 2));

function onAppAction(event: Event) {
  const value = (event.target as HTMLSelectElement).value as ContractAppAction;
  emit('change', { appAction: value });
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.escalation {
  padding-top: 0.9rem;
  border-top: 1px solid rgba(92, 58, 30, 0.18);
}

.escalation > .check {
  margin-top: 0.55rem;
}

.details {
  display: grid;
  gap: 0.55rem;
  margin: 0.65rem 0 0 1.65rem;
}

.pick {
  display: grid;
  gap: 0.25rem;
  font-size: 0.9rem;
}

.levels {
  display: grid;
  gap: 0.2rem;
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.875rem;
}

html.is-phone .details {
  margin-left: 0;
}
</style>
