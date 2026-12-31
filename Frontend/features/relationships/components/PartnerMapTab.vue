<template>
  <section class="profile-form" aria-label="Mapa da pessoa">
    <!-- Essencial visível de imediato (Item 4) -->
    <article class="profile-card">
      <div class="cycle-impact-head">
        <h3>
          💛 {{ person.displayName }} <span v-if="person.nickname">({{ person.nickname }})</span>
        </h3>
        <button
          type="button"
          class="kitchen-btn is-ghost is-sm"
          @click="editingProfile = !editingProfile"
        >
          {{ editingProfile ? 'Fechar edição' : 'Editar essencial' }}
        </button>
      </div>

      <div class="essentials-grid" data-essentials="true">
        <div class="trend-chip-card">
          <strong>👗 Tamanhos</strong>
          <p class="kitchen-muted">
            {{ person.essentials.sizes.length ? person.essentials.sizes.join(' · ') : 'Nenhum anotado' }}
          </p>
        </div>
        <div class="trend-chip-card">
          <strong>⚠️ Alergias</strong>
          <p class="kitchen-muted">
            {{
              person.essentials.allergies.length
                ? person.essentials.allergies.join(' · ')
                : 'Nenhuma anotada'
            }}
          </p>
        </div>
        <div class="trend-chip-card">
          <strong>✨ Preferidos</strong>
          <p class="kitchen-muted">
            {{
              person.essentials.favorites.length
                ? person.essentials.favorites.join(' · ')
                : 'Nenhum anotado'
            }}
          </p>
        </div>
        <div class="trend-chip-card">
          <strong>🤝 Como gosta de ser apoiada</strong>
          <p class="kitchen-muted">
            {{ person.essentials.supportStyle || 'Ainda não preenchido' }}
          </p>
        </div>
      </div>

      <form v-if="editingProfile" class="review-form" @submit.prevent="saveEssentials">
        <div class="editor-grid">
          <label>
            <span>Nome *</span>
            <input v-model="editForm.displayName" type="text" class="kitchen-input" required />
          </label>
          <label>
            <span>Apelido</span>
            <input v-model="editForm.nickname" type="text" class="kitchen-input" />
          </label>
          <label>
            <span>Tamanhos (separados por vírgula)</span>
            <input
              v-model="editForm.sizesText"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: sapato 37, blusa P"
            />
          </label>
          <label>
            <span>Alergias (separadas por vírgula)</span>
            <input
              v-model="editForm.allergiesText"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: camarão, níquel"
            />
          </label>
          <label>
            <span>Preferidos (separados por vírgula)</span>
            <input
              v-model="editForm.favoritesText"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: peônias, café coado"
            />
          </label>
          <label>
            <span>Como gosta de ser apoiada</span>
            <input
              v-model="editForm.supportStyle"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: ouvir sem tentar consertar primeiro"
            />
          </label>
        </div>
        <div class="editor-footer">
          <button type="submit" class="kitchen-btn is-primary is-sm" :disabled="busy">
            Salvar essencial
          </button>
        </div>
      </form>
    </article>

    <!-- Busca e Notas com Origem e Revisão (Itens 1–4) -->
    <article class="profile-card">
      <h3>📝 Notas do Mapa ({{ filteredNotes.length }})</h3>
      <div class="editor-grid">
        <label>
          <span>Buscar nas notas</span>
          <input
            v-model="searchQuery"
            type="search"
            class="kitchen-input"
            data-input="notes-search"
            placeholder="Filtrar por texto..."
          />
        </label>
        <label>
          <span>Categoria</span>
          <select v-model="categoryFilter" class="kitchen-select" data-select="notes-category">
            <option value="all">Todas</option>
            <option v-for="(label, key) in NOTE_CATEGORY_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
      </div>

      <ul v-if="filteredNotes.length > 0" class="peri-workout-list">
        <li v-for="n in filteredNotes" :key="n.id" class="peri-workout-item">
          <div>
            <p class="slot-active-meal">{{ n.text }}</p>
            <p class="kitchen-muted">
              {{ NOTE_CATEGORY_LABELS[n.category] }} · {{ NOTE_ORIGIN_LABELS[n.origin] }}
              <template v-if="n.origin === 'guess' && !n.confirmed"> (palpite por confirmar)</template>
              · {{ formatShortDate(n.observedDate) }}
              <template v-if="n.previousVersions.length > 0">
                · {{ n.previousVersions.length }} versão(ões) no histórico
              </template>
            </p>
            <p v-if="n.needsReview" class="slot-routine-hint">
              🔄 Nota antiga de gosto/tamanho — vale confirmar se ainda é atual (histórico preservado).
            </p>
          </div>
          <div class="slot-quick-actions">
            <button
              v-if="n.origin === 'guess' && !n.confirmed"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-confirm-guess="n.id"
              @click="emit('update-note', n.id, { confirmed: true })"
            >
              Confirmar palpite
            </button>
            <button
              v-if="n.needsReview"
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('update-note', n.id, { markReviewed: true })"
            >
              Continua atual
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('delete-note', n.id)"
            >
              Remover
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="kitchen-muted">Nenhuma nota encontrada neste filtro.</p>
    </article>

    <PartnerCircleAndGoalsCard
      :person="person"
      :busy="busy"
      @add-circle="(pid, payload) => emit('add-circle', pid, payload)"
      @remove-circle="(pid, mid) => emit('remove-circle', pid, mid)"
      @add-goal="(pid, payload) => emit('add-goal', pid, payload)"
      @remove-goal="(pid, gid) => emit('remove-goal', pid, gid)"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import {
  NOTE_CATEGORY_LABELS,
  NOTE_ORIGIN_LABELS,
  type NoteCategory,
  type PartnerEssentials,
  type RelationshipNoteItem,
  type RelationshipPersonItem,
} from '../relationships.types';
import PartnerCircleAndGoalsCard from './PartnerCircleAndGoalsCard.vue';

const props = defineProps<{
  person: RelationshipPersonItem;
  notes: RelationshipNoteItem[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'save-person': [
    payload: { displayName: string; nickname?: string; essentials?: Partial<PartnerEssentials> },
    personId: string,
  ];
  'update-note': [noteId: string, payload: Record<string, unknown>];
  'delete-note': [noteId: string];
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

const editingProfile = ref(false);
const searchQuery = ref('');
const categoryFilter = ref<'all' | NoteCategory>('all');

const editForm = reactive({
  displayName: '',
  nickname: '',
  sizesText: '',
  allergiesText: '',
  favoritesText: '',
  supportStyle: '',
});

watch(
  () => props.person,
  (p) => {
    editForm.displayName = p.displayName;
    editForm.nickname = p.nickname;
    editForm.sizesText = p.essentials.sizes.join(', ');
    editForm.allergiesText = p.essentials.allergies.join(', ');
    editForm.favoritesText = p.essentials.favorites.join(', ');
    editForm.supportStyle = p.essentials.supportStyle;
  },
  { immediate: true },
);

const filteredNotes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return props.notes.filter((n) => {
    if (categoryFilter.value !== 'all' && n.category !== categoryFilter.value) return false;
    if (q && !n.text.toLowerCase().includes(q)) return false;
    return true;
  });
});

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function saveEssentials() {
  emit(
    'save-person',
    {
      displayName: editForm.displayName.trim(),
      nickname: editForm.nickname.trim(),
      essentials: {
        sizes: splitCsv(editForm.sizesText),
        allergies: splitCsv(editForm.allergiesText),
        favorites: splitCsv(editForm.favoritesText),
        supportStyle: editForm.supportStyle.trim(),
      },
    },
    props.person.id,
  );
  editingProfile.value = false;
}
</script>
