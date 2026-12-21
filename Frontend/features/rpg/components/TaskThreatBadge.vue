<template>
  <span
    v-if="threat.inFury"
    class="task-threat-badge"
    :title="`O Golem está em fúria! Defenda-se! (${threat.threatLevel}×)`"
  >
    🔥 Fúria {{ threat.threatLevel }}×
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  dueDate?: string | Date | null;
  status?: string;
  kind?: string;
}>();

const threat = computed(() => {
  if (!props.dueDate || props.status === 'completed' || props.status === 'done' || props.kind === 'upkeep') {
    return { inFury: false, threatLevel: 0 };
  }
  const dueMs = new Date(props.dueDate).getTime();
  if (!Number.isFinite(dueMs)) return { inFury: false, threatLevel: 0 };
  const hours = (dueMs - Date.now()) / 3_600_000;
  const days = Math.max(0.05, hours / 24);
  const threatLevel = Number(Math.min(20, 1 / days).toFixed(1));
  return {
    inFury: hours < 24,
    threatLevel,
  };
});
</script>

<style scoped>
.task-threat-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 0.7rem;
  font-weight: 700;
  background: rgba(220, 38, 38, 0.14);
  color: #fca5a5;
  border: 1px solid rgba(220, 38, 38, 0.4);
}
</style>
