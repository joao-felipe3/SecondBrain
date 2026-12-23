<template>
  <aside
    v-if="!dismissed && (nextStep || zeigarnikItems.length || projectChunks.length)"
    class="cog-bar"
    :class="{ 'is-collapsed': collapsed, 'is-scene-dock': sceneDock }"
    aria-label="Próximo passo e pendências em aberto"
  >
    <div class="cog-header">
      <span class="cog-header-title">🧭 Guia Cognitivo</span>
      <button
        type="button"
        class="cog-toggle"
        :aria-expanded="!collapsed"
        :title="collapsed ? 'Expandir guia cognitivo' : 'Recolher guia cognitivo'"
        @click="collapsed = !collapsed"
      >
        {{ collapsed ? '▾' : '▴' }}
      </button>
    </div>

    <template v-if="!collapsed">
      <div v-if="nextStep" class="cog-next">
        <span class="cog-badge">Próximo Passo</span>
        <strong class="cog-name">{{ nextStep.name }}</strong>
        <span class="cog-reason">{{ nextStep.reason }}</span>
        <WhyLink id="next-step" :detail="`${nextStep.name}: ${nextStep.reason}.`" />
        <div class="cog-actions">
          <button
            type="button"
            class="cog-btn cog-btn--primary"
            @click="emit('open-task', nextStep.task)"
          >
            Abrir
          </button>
          <button type="button" class="cog-btn" @click="emit('dismiss', 'next-step-bar')">Adiar</button>
        </div>
      </div>

      <div v-if="zeigarnikItems.length" class="cog-row">
        <span class="cog-label">Em Aberto (Zeigarnik):</span>
        <button
          v-for="item in zeigarnikItems.slice(0, 4)"
          :key="item.taskId"
          type="button"
          class="cog-chip"
          :title="item.reason"
          @click="emit('open-task', item.task)"
        >
          {{ item.name }} · <em>{{ item.reason }}</em>
        </button>
      </div>

      <div v-if="projectChunks[0]" class="cog-row">
        <span class="cog-label">Chunks ({{ projectChunks[0].projectName }}):</span>
        <button
          type="button"
          class="cog-chip"
          :class="{ 'is-active': !activeChunkKey }"
          @click="emit('select-chunk', null)"
        >
          Todos
        </button>
        <button
          v-for="chunk in projectChunks[0].chunks"
          :key="chunk.chunkKey"
          type="button"
          class="cog-chip"
          :class="{ 'is-active': activeChunkKey === chunk.chunkKey }"
          @click="emit('select-chunk', chunk.chunkKey)"
        >
          {{ chunk.label }} ({{ chunk.count }})
        </button>
      </div>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import type { Task } from '~/models/Task';
import type {
  CognitiveTaskItem,
  ProjectChunkGroup,
} from '~/features/tasks/composables/useCognitiveSummary';

const props = defineProps<{
  nextStep: CognitiveTaskItem | null;
  zeigarnikItems: CognitiveTaskItem[];
  projectChunks: ProjectChunkGroup[];
  activeChunkKey: string | null;
  dismissed: boolean;
  sceneDock?: boolean;
  startCollapsed?: boolean;
}>();

const emit = defineEmits<{
  (e: 'open-task', task: Task): void;
  (e: 'select-chunk', chunkKey: string | null): void;
  (e: 'dismiss', key: string): void;
}>();

const collapsed = ref(Boolean(props.sceneDock || props.startCollapsed));
</script>

<style scoped>
.cog-bar {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.65rem 0.85rem;
  margin-bottom: 0.4rem;
  border-radius: 10px;
  border: 1px solid rgba(212, 175, 55, 0.38);
  background: rgba(24, 14, 8, 0.92);
  color: #f4e4bc;
  font-size: 0.84rem;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
}
.cog-bar.is-scene-dock {
  position: fixed;
  right: 16px;
  bottom: 16px;
  width: clamp(280px, 23vw, 400px);
  max-height: 76dvh;
  overflow-y: auto;
  z-index: 20;
  margin-bottom: 0;
}
.cog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}
.cog-header-title {
  font-size: 0.72rem;
  font-weight: 700;
  color: #ffd66b;
  letter-spacing: 0.02em;
}
.cog-toggle {
  border: 1px solid rgba(212, 175, 55, 0.3);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.06);
  color: #f4e4bc;
  font-size: 0.72rem;
  line-height: 1;
  padding: 0.14rem 0.38rem;
  cursor: pointer;
}
.cog-next {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.cog-badge {
  padding: 0.12rem 0.45rem;
  border-radius: 4px;
  background: #8b4513;
  color: #fff3d6;
  font-weight: 700;
  font-size: 0.7rem;
}
.cog-name {
  color: #ffd66b;
}
.cog-reason {
  color: rgba(244, 228, 188, 0.75);
}
.cog-actions {
  margin-left: auto;
  display: flex;
  gap: 0.3rem;
}
.cog-btn {
  padding: 0.15rem 0.5rem;
  border-radius: 4px;
  border: 1px solid rgba(212, 175, 55, 0.35);
  background: transparent;
  color: #f4e4bc;
  cursor: pointer;
}
.cog-btn--primary {
  background: #a0522d;
  border-color: #d4af37;
}
.cog-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.cog-label {
  color: rgba(244, 228, 188, 0.75);
  font-weight: 600;
}
.cog-chip {
  padding: 0.22rem 0.55rem;
  border-radius: 8px;
  border: 1px solid rgba(212, 175, 55, 0.3);
  background: rgba(255, 255, 255, 0.05);
  color: #f4e4bc;
  font-size: 0.76rem;
  line-height: 1.3;
  text-align: left;
  max-width: 100%;
  cursor: pointer;
}
.cog-chip.is-active {
  background: #8b4513;
  border-color: #ffd66b;
}
</style>
