<template>
  <!-- Objetivos de curto, médio e longo prazo: contexto que a IA usa no planejamento -->
  <div class="goals-section">
    <template v-if="editing">
      <h3 class="page-title">🖋️ Objetivos por prazo</h3>
      <p class="goals-hint">A IA usa estes três textos ao planejar o objetivo SMART.</p>
    </template>

    <div v-for="goal in GOALS" :key="goal.field" class="goal">
      <template v-if="editing">
        <label class="goal-label" :for="`goal-${goal.field}`">{{ goal.title }}</label>
        <textarea
          :id="`goal-${goal.field}`"
          class="goal-input"
          rows="3"
          :placeholder="goal.example"
          :value="values[goal.field]"
          @input="update(goal.field, $event)"
        />
      </template>
      <template v-else>
        <h4 class="goal-label">{{ goal.title }}</h4>
        <p class="goal-content">{{ values[goal.field]?.trim() || 'Não definido' }}</p>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

type GoalField = 'shortTermGoal' | 'midTermGoal' | 'longTermGoal';

const GOALS: ReadonlyArray<{ field: GoalField; title: string; example: string }> = [
  { field: 'shortTermGoal', title: 'Curto prazo', example: 'Ex.: dominar a pronúncia' },
  { field: 'midTermGoal', title: 'Médio prazo', example: 'Ex.: passar na primeira prova' },
  { field: 'longTermGoal', title: 'Longo prazo', example: 'Ex.: conversar com fluência' },
];

const props = defineProps<{
  editing: boolean;
  shortTermGoal?: string;
  midTermGoal?: string;
  longTermGoal?: string;
}>();

const emit = defineEmits<{
  'update:shortTermGoal': [value: string];
  'update:midTermGoal': [value: string];
  'update:longTermGoal': [value: string];
}>();

const values = computed<Record<GoalField, string | undefined>>(() => ({
  shortTermGoal: props.shortTermGoal,
  midTermGoal: props.midTermGoal,
  longTermGoal: props.longTermGoal,
}));

function update(field: GoalField, event: Event) {
  const value = (event.target as HTMLTextAreaElement).value;
  if (field === 'shortTermGoal') emit('update:shortTermGoal', value);
  else if (field === 'midTermGoal') emit('update:midTermGoal', value);
  else emit('update:longTermGoal', value);
}
</script>

<style scoped>
.goals-section {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  width: 100%;
}

.page-title {
  margin-bottom: 0 !important;
}

.goals-hint {
  margin: 0;
  font-size: 0.82rem;
  color: #6b4f3a;
}

.goal {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.goal-label {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.92rem;
  font-weight: 400;
  color: #5a3416;
  text-align: left;
}

.goal-input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.45rem 0.6rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font: inherit;
  font-size: 0.9rem;
  color: #2f1f10;
  resize: vertical;
}

.goal-content {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.45;
  color: #3d2814;
  overflow-wrap: break-word;
}
</style>
