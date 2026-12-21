<template>
  <div class="unified-tab">
    <div class="subtab-bar" role="tablist" aria-label="Histórico e foco">
      <button
        type="button"
        class="subtab-pill"
        :class="{ 'is-active': section === 'feedback' }"
        @click="section = 'feedback'"
      >
        💬 Feedback
      </button>
      <button
        type="button"
        class="subtab-pill"
        :class="{ 'is-active': section === 'woop' }"
        @click="section = 'woop'"
      >
        🧠 WOOP
      </button>
      <button
        type="button"
        class="subtab-pill"
        :class="{ 'is-active': section === 'historico' }"
        @click="section = 'historico'"
      >
        🕐 Histórico
      </button>
    </div>

    <div class="subtab-body">
      <FeedbackTab v-if="section === 'feedback'" :task="props.task" :projects="props.projects" />
      <WoopTab v-else-if="section === 'woop'" :task="props.task" :projects="props.projects" />
      <HistoryTab v-else :task="props.task" :projects="props.projects" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import FeedbackTab from '~/features/tasks/components/tabs/FeedbackTab.vue';
import WoopTab from '~/features/tasks/components/tabs/WoopTab.vue';
import HistoryTab from '~/features/tasks/components/tabs/HistoryTab.vue';

interface Props {
  task?: any;
  projects?: any[];
}

const props = withDefaults(defineProps<Props>(), {
  task: () => null,
  projects: () => [],
});

const section = ref<'feedback' | 'woop' | 'historico'>('feedback');
</script>

<style scoped>
.unified-tab {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-family: 'Irish Grover', cursive;
  color: #3e2723;
}

.subtab-bar {
  display: inline-flex;
  align-self: center;
  gap: 4px;
  padding: 3px;
  margin-bottom: 0.75rem;
  border-radius: 9px;
  border: 1.5px solid rgba(92, 58, 30, 0.38);
  background: rgba(92, 58, 30, 0.12);
}

.subtab-pill {
  padding: 5px 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #4a2810;
  font-family: 'Irish Grover', cursive;
  font-size: 0.82rem;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.subtab-pill.is-active {
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
}

.subtab-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
</style>
