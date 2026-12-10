<template>
  <div v-if="kind !== 'upkeep' && (isConjurating || entity)" class="rpg-badge">
    <p v-if="isConjurating" class="rpg-loading" role="status">
      🧙 Mago conjurando o portal…
    </p>

    <template v-else-if="entity">
      <div class="rpg-head">
        <span class="rpg-title">{{ entity.narrativeTitle }}</span>
        <span v-if="entity.kind === 'boss'" class="boss-pill">Chefe de Fase</span>
      </div>

      <p v-if="!compact && entity.flavorText" class="rpg-flavor">{{ entity.flavorText }}</p>

      <div
        v-if="!compact && entity.gateStatus && !entity.gateStatus.unlocked"
        class="gate-box"
        role="status"
      >
        <p class="gate-title">Portão do Chefe trancado na arena:</p>
        <ul>
          <li v-for="(reason, idx) in entity.gateStatus.reasons" :key="idx">{{ reason }}</li>
        </ul>
      </div>

      <button
        v-if="!compact && entity.generationSource === 'procedural'"
        type="button"
        class="conjure-btn"
        :disabled="conjuringTaskId === taskId"
        @click="taskId && conjureWithAi(taskId)"
      >
        {{ conjuringTaskId === taskId ? 'Conjurando…' : 'Conjurar com IA' }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRpgEntities } from '~/composables/useRpgEntities';

const props = defineProps<{
  taskId?: string;
  kind?: 'quest' | 'upkeep';
  compact?: boolean;
}>();

const { entitiesByTaskId, jobsByTaskId, conjuringTaskId, conjureWithAi } = useRpgEntities();

const entity = computed(() => (props.taskId ? entitiesByTaskId.value[props.taskId] ?? null : null));
const job = computed(() => (props.taskId ? jobsByTaskId.value[props.taskId] ?? null : null));
const isConjurating = computed(
  () => job.value?.status === 'queued' || job.value?.status === 'running',
);
</script>

<style scoped>
.rpg-badge {
  margin-top: 4px;
  font-size: 0.74rem;
}

.rpg-loading {
  margin: 0;
  font-style: italic;
  color: #a78bfa;
}

.rpg-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.rpg-title {
  font-weight: 600;
  color: #7c3aed;
}

.boss-pill {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(220, 38, 38, 0.16);
  color: #b91c1c;
  font-size: 0.68rem;
  font-weight: 700;
}

.rpg-flavor {
  margin: 2px 0 4px;
  opacity: 0.82;
}

.gate-box {
  margin-top: 4px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(217, 119, 6, 0.14);
}

.gate-title {
  margin: 0 0 2px;
  font-weight: 600;
}

.gate-box ul {
  margin: 0;
  padding-left: 16px;
}

.conjure-btn {
  cursor: pointer;
  margin-top: 4px;
  border: 1px solid rgba(124, 58, 237, 0.45);
  background: rgba(124, 58, 237, 0.12);
  color: inherit;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 0.72rem;
}
</style>
