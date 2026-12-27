<template>
  <aside
    v-if="!dismissed && (nextStep || zeigarnikItems.length || projectChunks.length)"
    class="cog-bar"
    :class="{ 'is-collapsed': collapsed, 'is-scene-dock': sceneDock }"
    aria-label="Próximo passo e pendências em aberto"
  >
    <div class="cog-header" @click="collapsed = !collapsed">
      <span class="cog-header-title">
        <PhoneIcon name="review" :size="15" tone="amber" />
        <span>Guia Cognitivo</span>
      </span>
      <button
        type="button"
        class="cog-toggle"
        :class="{ 'is-open': !collapsed }"
        :aria-expanded="!collapsed"
        :title="collapsed ? 'Expandir guia cognitivo' : 'Recolher guia cognitivo'"
        @click.stop="collapsed = !collapsed"
      >
        <svg class="cog-chevron" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M3.5 6 8 10.5 12.5 6"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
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
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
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
  gap: 0.5rem;
  padding: 0.52rem 0.78rem;
  margin-bottom: 0.65rem;
  border-radius: 7px;
  border: 1.25px solid rgba(212, 166, 86, 0.62);
  background:
    radial-gradient(circle at 7px 7px, #e8c272 0 1.2px, transparent 1.6px),
    radial-gradient(circle at calc(100% - 7px) 7px, #e8c272 0 1.2px, transparent 1.6px),
    radial-gradient(circle at 7px calc(100% - 7px), #e8c272 0 1.2px, transparent 1.6px),
    radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #e8c272 0 1.2px, transparent 1.6px),
    linear-gradient(180deg, rgba(44, 21, 9, 0.64) 0%, rgba(20, 9, 4, 0.82) 100%),
    url(/imagens/phone/plank.webp) center / 340px auto;
  color: #f4e4bc;
  font-size: 0.84rem;
  box-shadow:
    inset 0 1px 0 rgba(255, 236, 192, 0.26),
    0 4px 12px rgba(0, 0, 0, 0.45);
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
  gap: 0.5rem;
  cursor: pointer;
}
.cog-header-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.78rem;
  font-weight: 700;
  color: #f9dc94;
  letter-spacing: 0.03em;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.72);
}
.cog-toggle {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid rgba(212, 166, 86, 0.55);
  border-radius: 6px;
  background: linear-gradient(180deg, rgba(84, 48, 22, 0.72), rgba(38, 19, 8, 0.88));
  box-shadow: inset 0 1px 0 rgba(255, 234, 186, 0.24);
  color: #f9dc94;
  cursor: pointer;
}
.cog-chevron {
  width: 15px;
  height: 15px;
  transition: transform 0.2s ease;
}
.cog-toggle.is-open .cog-chevron {
  transform: rotate(180deg);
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
