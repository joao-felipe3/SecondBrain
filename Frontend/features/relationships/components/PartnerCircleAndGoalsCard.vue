<template>
  <div class="profile-form">
    <!-- Quem é quem (Item 5) -->
    <article class="profile-card">
      <h3>👥 Quem é quem (família e amigos dela)</h3>
      <form class="review-form" @submit.prevent="submitCircle">
        <div class="editor-grid">
          <label>
            <span>Nome *</span>
            <input
              v-model="circleForm.name"
              type="text"
              class="kitchen-input"
              data-input="circle-name"
              required
            />
          </label>
          <label>
            <span>Parentesco / vínculo *</span>
            <input
              v-model="circleForm.relation"
              type="text"
              class="kitchen-input"
              data-input="circle-relation"
              placeholder="Ex.: Irmã, melhor amiga"
              required
            />
          </label>
          <label>
            <span>Último assunto</span>
            <input
              v-model="circleForm.lastTopic"
              type="text"
              class="kitchen-input"
              data-input="circle-topic"
              placeholder="Ex.: Mudança de apartamento"
            />
          </label>
        </div>
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="add-circle"
        >
          + Adicionar ao círculo
        </button>
      </form>
      <ul v-if="person.circle.length > 0" class="peri-workout-list">
        <li v-for="m in person.circle" :key="m.id" class="peri-workout-item">
          <div>
            <strong>{{ m.name }}</strong> <span class="kitchen-muted">({{ m.relation }})</span>
            <p v-if="m.lastTopic" class="kitchen-muted">Último assunto: {{ m.lastTopic }}</p>
          </div>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            @click="emit('remove-circle', person.id, m.id)"
          >
            Remover
          </button>
        </li>
      </ul>
    </article>

    <!-- Objetivos dela (Item 6 — SEM barra de progresso) -->
    <article class="profile-card">
      <h3>🌱 Objetivos dela (sem barra de progresso nem cobrança)</h3>
      <p class="kitchen-muted">
        O objetivo é dela — anotar o próximo marco cria um fio aberto para você lembrar de apoiar.
      </p>
      <form class="review-form" @submit.prevent="submitGoal">
        <div class="editor-grid">
          <label>
            <span>O que ela quer *</span>
            <input
              v-model="goalForm.title"
              type="text"
              class="kitchen-input"
              data-input="goal-title"
              required
              placeholder="Ex.: Passar na residência"
            />
          </label>
          <label>
            <span>Por que importa</span>
            <input v-model="goalForm.whyItMatters" type="text" class="kitchen-input" />
          </label>
          <label>
            <span>Próximo marco (vira fio aberto)</span>
            <input
              v-model="goalForm.nextMilestone"
              type="text"
              class="kitchen-input"
              data-input="goal-milestone"
              placeholder="Ex.: Prova escrita"
            />
          </label>
          <label>
            <span>Data do marco (opcional)</span>
            <input v-model="goalForm.milestoneDate" type="date" class="kitchen-input" />
          </label>
          <label>
            <span>Como ela quer ser apoiada</span>
            <input
              v-model="goalForm.howToSupport"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: Jantar pronto na véspera"
            />
          </label>
        </div>
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="add-goal"
        >
          + Guardar objetivo
        </button>
      </form>
      <ul v-if="person.goals.length > 0" class="peri-workout-list">
        <li v-for="g in person.goals" :key="g.id" class="peri-workout-item">
          <div>
            <strong>{{ g.title }}</strong>
            <p v-if="g.whyItMatters" class="kitchen-muted">Por que importa: {{ g.whyItMatters }}</p>
            <p v-if="g.nextMilestone" class="kitchen-muted">
              Próximo marco: {{ g.nextMilestone }}
              <template v-if="g.milestoneDate"> ({{ formatShortDate(g.milestoneDate) }})</template>
            </p>
            <p v-if="g.howToSupport" class="kitchen-muted">Como apoiar: {{ g.howToSupport }}</p>
          </div>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            @click="emit('remove-goal', person.id, g.id)"
          >
            Remover
          </button>
        </li>
      </ul>
    </article>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import { useAfterSave } from '../composables/useAfterSave';
import type { RelationshipPersonItem } from '../relationships.types';

const props = defineProps<{
  person: RelationshipPersonItem;
  busy: boolean;
}>();

const emit = defineEmits<{
  'add-circle': [personId: string, payload: { name: string; relation: string; lastTopic?: string }];
  'remove-circle': [personId: string, memberId: string];
  'add-goal': [
    personId: string,
    payload: {
      title: string;
      whyItMatters?: string;
      nextMilestone?: string;
      milestoneDate?: string | null;
      howToSupport?: string;
    },
  ];
  'remove-goal': [personId: string, goalId: string];
}>();

const afterSave = useAfterSave();
const circleForm = reactive({ name: '', relation: '', lastTopic: '' });
const goalForm = reactive({
  title: '',
  whyItMatters: '',
  nextMilestone: '',
  milestoneDate: '',
  howToSupport: '',
});

function submitCircle() {
  if (!circleForm.name.trim() || !circleForm.relation.trim()) return;
  emit('add-circle', props.person.id, {
    name: circleForm.name.trim(),
    relation: circleForm.relation.trim(),
    lastTopic: circleForm.lastTopic.trim(),
  });
  afterSave(() => {
    circleForm.name = '';
    circleForm.relation = '';
    circleForm.lastTopic = '';
  });
}

function submitGoal() {
  if (!goalForm.title.trim()) return;
  emit('add-goal', props.person.id, {
    title: goalForm.title.trim(),
    whyItMatters: goalForm.whyItMatters.trim(),
    nextMilestone: goalForm.nextMilestone.trim(),
    milestoneDate: goalForm.milestoneDate || null,
    howToSupport: goalForm.howToSupport.trim(),
  });
  afterSave(() => {
    goalForm.title = '';
    goalForm.whyItMatters = '';
    goalForm.nextMilestone = '';
    goalForm.milestoneDate = '';
    goalForm.howToSupport = '';
  });
}
</script>
