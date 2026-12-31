<template>
  <section class="profile-form" aria-label="Família, amigos e sugestões Pensei em você">
    <!-- "Pensei em você" (Item 35 — SEM contador de dias em atraso à vista) -->
    <article class="profile-card">
      <h3>💭 Pensei em você (Item 35)</h3>
      <p class="kitchen-muted">
        Sugestão calma de mandar um oi no intervalo escolhido por pessoa, com o último assunto — sem
        contador de atraso nem cobrança.
      </p>

      <ul v-if="thoughtOfYou.length > 0" class="peri-workout-list" data-thought-of-you="true">
        <li v-for="item in thoughtOfYou" :key="item.personId" class="peri-workout-item">
          <div>
            <strong>{{ item.displayName }}</strong>
            <span class="kitchen-muted"> · {{ PERSON_ROLE_LABELS[item.role] }}</span>
            <p class="slot-active-meal">{{ item.prompt }}</p>
          </div>
          <div class="slot-quick-actions">
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-touch-person="item.personId"
              @click="emit('touch-person', item.personId)"
            >
              👋 Mandei um oi
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              @click="emit('select-person', item.personId)"
            >
              Abrir página
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="kitchen-muted">
        Tudo tranquilo por aqui — ninguém aguardando um oi no intervalo configurado.
      </p>
    </article>

    <!-- Versão leve para família e amigos (Item 34) -->
    <article class="profile-card">
      <h3>👥 Pessoas no Quarto ({{ people.length }})</h3>
      <p class="kitchen-muted">
        Família e amigos usam uma versão leve: notas, datas, presentes, fios abertos, exportação e
        exclusão individual.
      </p>

      <ul v-if="people.length > 0" class="peri-workout-list" data-people-list="true">
        <li v-for="p in people" :key="p.id" class="peri-workout-item">
          <div>
            <strong>{{ p.displayName }}</strong>
            <span class="kitchen-muted">
              · {{ PERSON_ROLE_LABELS[p.role] }}
              <template v-if="p.checkInIntervalDays">
                · lembrar a cada {{ p.checkInIntervalDays }} dias
              </template>
            </span>
            <p v-if="p.lastTopic" class="kitchen-muted">Último assunto: {{ p.lastTopic }}</p>
          </div>
          <div class="slot-quick-actions">
            <button
              type="button"
              class="kitchen-btn is-xs"
              :class="p.id === activePersonId ? 'is-primary' : 'is-secondary'"
              :data-select-person="p.id"
              @click="emit('select-person', p.id)"
            >
              {{ p.id === activePersonId ? 'Em foco' : 'Abrir' }}
            </button>
          </div>
        </li>
      </ul>

      <form class="review-form" @submit.prevent="submitNewPerson">
        <h4>+ Adicionar pessoa (família ou amigo)</h4>
        <div class="editor-grid">
          <label>
            <span>Nome *</span>
            <input
              v-model="form.displayName"
              type="text"
              class="kitchen-input"
              required
              data-input="new-person-name"
              placeholder="Ex.: Mãe / Lucas"
            />
          </label>
          <label>
            <span>Vínculo</span>
            <select v-model="form.role" class="kitchen-select" data-select="new-person-role">
              <option value="family">Família</option>
              <option value="friend">Amigo(a)</option>
              <option value="other">Outra pessoa</option>
            </select>
          </label>
          <label>
            <span>Intervalo "Pensei em você" (dias)</span>
            <input
              v-model.number="form.checkInIntervalDays"
              type="number"
              min="3"
              max="365"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Último assunto (opcional)</span>
            <input
              v-model="form.lastTopic"
              type="text"
              class="kitchen-input"
              data-input="new-person-topic"
              placeholder="Ex.: Projeto novo / viagem em julho"
            />
          </label>
        </div>
        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy || !form.displayName.trim()"
          data-action="add-family-friend"
        >
          + Adicionar pessoa (versão leve)
        </button>
      </form>
    </article>
  </section>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import {
  PERSON_ROLE_LABELS,
  type PersonRole,
  type RelationshipPersonItem,
  type ThoughtOfYouSuggestion,
} from '../relationships.types';

defineProps<{
  people: RelationshipPersonItem[];
  activePersonId: string | null;
  thoughtOfYou: ThoughtOfYouSuggestion[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'select-person': [personId: string];
  'touch-person': [personId: string];
  'create-person': [
    payload: {
      displayName: string;
      role: PersonRole;
      isPrimaryPartner: boolean;
      checkInIntervalDays: number | null;
      lastTopic: string;
    },
  ];
}>();

const form = reactive({
  displayName: '',
  role: 'friend' as PersonRole,
  checkInIntervalDays: 21,
  lastTopic: '',
});

function submitNewPerson() {
  if (!form.displayName.trim()) return;
  emit('create-person', {
    displayName: form.displayName.trim(),
    role: form.role,
    isPrimaryPartner: false,
    checkInIntervalDays:
      Number.isFinite(form.checkInIntervalDays) && form.checkInIntervalDays >= 3
        ? form.checkInIntervalDays
        : null,
    lastTopic: form.lastTopic.trim(),
  });
  form.displayName = '';
  form.lastTopic = '';
}
</script>
