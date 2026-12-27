<!--
  Uma âncora na linha do dia, no celular. Respondida, encolhe para uma linha; a que está na hora fica em destaque.
-->
<template>
  <div class="anchor" :class="[`is-${anchor.status}`, answered ? 'is-answered' : 'ph-paper']">
    <span class="anchor-name">
      <span v-if="anchor.status === 'done'" aria-hidden="true">✓ </span>{{ anchor.name }}
    </span>
    <span class="anchor-state">{{ ANCHOR_STATUS_LABEL[anchor.status] }}</span>
    <div class="anchor-actions">
      <button
        v-if="!future && !answered"
        type="button"
        class="ph-btn anchor-done"
        :class="{ 'is-outline': anchor.status === 'upcoming' }"
        @click="$emit('complete')"
      >
        Aconteceu
      </button>
      <button
        v-if="!future && canSkipAnchor(anchor)"
        type="button"
        class="ph-btn is-outline"
        @click="$emit('skip')"
      >
        Pulei
      </button>
      <button type="button" class="ph-btn is-outline anchor-tasks" @click="$emit('open')">
        Tarefas{{ anchor.stack.length ? ` (${anchor.stack.length})` : '' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ANCHOR_STATUS_LABEL, canSkipAnchor, isAnsweredAnchor } from '~/composables/utils/anchorStack';
import type { AnchorDayItem } from '~/features/day/composables/useDay';

const props = defineProps<{
  anchor: AnchorDayItem;
  /** O dia ainda não chegou: dá para ver e preparar, mas não para responder. */
  future: boolean;
}>();
defineEmits<{ (e: 'complete' | 'skip' | 'open'): void }>();

const answered = computed(() => isAnsweredAnchor(props.anchor));
</script>

<style scoped>
.anchor {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
}

.anchor.ph-paper {
  padding: 8px 10px 10px;
}

.anchor-name {
  min-width: 0;
  font-size: 0.94rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.anchor-state {
  font-size: 0.8rem;
  opacity: 0.8;
}

.anchor.is-due .anchor-state {
  color: #8c1d10;
  font-weight: 600;
  opacity: 1;
}

.anchor-actions {
  display: flex;
  flex-basis: 100%;
  gap: 8px;
}

.anchor-actions .ph-btn {
  min-width: max-content;
  min-height: 44px;
  padding: 6px 8px;
  font-size: 0.86rem;
  white-space: nowrap;
}

/* respondida: uma linha só, sem folha */
.anchor.is-answered {
  padding: 0 2px 0 12px;
  border: 1px solid rgba(201, 151, 72, 0.28);
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.2);
  color: #dcc6a0;
}

.anchor.is-answered .anchor-name {
  flex: 1;
  font-weight: 500;
}

.anchor.is-answered .anchor-actions {
  flex-basis: auto;
}

.anchor.is-answered .anchor-tasks {
  width: auto;
  border-color: transparent;
  background: none;
  color: #ffd98a;
}
</style>
