<!--
  Uma missão sem horário, como um contrato do mural: a tira picotada, o selo da prioridade, o nome e o tempo que pede.
-->
<template>
  <button type="button" class="ph-chip quest" :data-chip="chip.id" :aria-pressed="selected">
    <PhoneTaskSeal class="quest-seal" :label="`P${chip.priority || 1}`" :tone="tone" />
    <span class="quest-text">
      <span class="quest-name">
        <span v-if="chip.lockedBy" aria-hidden="true">🔒 </span>{{ chip.name }}
      </span>
      <span class="quest-min">
        {{ minutesText(chip.minutes)
        }}<template v-if="chip.lockedBy"> · disponível após {{ chip.lockedBy }}</template>
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { DayChip } from '~/composables/utils/dayAllocation';
import { priorityBucket } from '~/composables/utils/taskFilters';
import PhoneTaskSeal from '~/features/tasks/components/phone/PhoneTaskSeal.vue';
import { minutesText } from '~/features/tasks/composables/taskRow';

const props = defineProps<{ chip: DayChip; selected: boolean }>();

const TONES = { high: 'late', medium: 'soon', low: 'future' } as const;
const tone = computed(() => TONES[priorityBucket(props.chip.priority)]);
</script>

<style scoped>
.quest {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  box-sizing: border-box;
  width: 204px;
  padding: 7px 10px 7px 15px;
  border-color: #8a6436;
  border-radius: 7px;
  background: linear-gradient(#f7e9c9, #ead3a3);
  color: #2d1a0c;
  line-height: 1.25;
  text-align: left;
}

/* a tira picotada do contrato */
.quest::before {
  content: '';
  position: absolute;
  top: 5px;
  bottom: 5px;
  left: 8px;
  border-left: 1px dashed rgba(116, 76, 32, 0.6);
}

/* o selo do mural, menor */
.quest-seal {
  margin: 0 -6px -10px -5px;
  transform: scale(0.76);
  transform-origin: top center;
}

.quest-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

/* o nome em até duas linhas: numa só, quase toda missão era cortada */
.quest-name {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

.quest-min {
  font-size: 0.76rem;
  opacity: 0.85;
}

.quest[aria-pressed='true'] {
  border-color: #d4a454;
  background: linear-gradient(#9e271b, #68130b);
  box-shadow: 0 0 10px rgba(255, 190, 90, 0.35);
  color: #fff3da;
}

.quest[aria-pressed='true']::before {
  border-left-color: rgba(255, 230, 190, 0.45);
}
</style>
