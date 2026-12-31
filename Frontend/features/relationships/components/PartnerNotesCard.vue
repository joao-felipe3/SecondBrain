<template>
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
        <div style="flex: 1 1 240px">
          <template v-if="editingNoteId === n.id">
            <form class="review-form" @submit.prevent="saveNoteEdit(n.id)">
              <input
                v-model="noteEditForm.text"
                type="text"
                class="kitchen-input"
                required
                maxlength="1200"
                :data-edit-note-input="n.id"
              />
              <div class="editor-grid">
                <select v-model="noteEditForm.category" class="kitchen-select is-xs">
                  <option v-for="(label, key) in NOTE_CATEGORY_LABELS" :key="key" :value="key">
                    {{ label }}
                  </option>
                </select>
                <select v-model="noteEditForm.origin" class="kitchen-select is-xs">
                  <option v-for="(label, key) in NOTE_ORIGIN_LABELS" :key="key" :value="key">
                    {{ label }}
                  </option>
                </select>
              </div>
              <div class="slot-quick-actions">
                <button
                  type="submit"
                  class="kitchen-btn is-primary is-xs"
                  :disabled="busy || !noteEditForm.text.trim()"
                  :data-save-note-edit="n.id"
                >
                  Salvar (preserva histórico)
                </button>
                <button type="button" class="kitchen-btn is-ghost is-xs" @click="editingNoteId = null">
                  Cancelar
                </button>
              </div>
            </form>
          </template>
          <template v-else>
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
            <ul
              v-if="expandedHistoryIds[n.id] && n.previousVersions.length > 0"
              class="peri-workout-list"
              :data-note-history="n.id"
            >
              <li v-for="(v, idx) in n.previousVersions" :key="idx" class="kitchen-muted">
                Versão anterior ({{ formatShortDate(v.updatedAt.slice(0, 10)) }}): {{ v.text }}
              </li>
            </ul>
          </template>
        </div>
        <div v-if="editingNoteId !== n.id" class="slot-quick-actions">
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            :data-edit-note="n.id"
            @click="startNoteEdit(n)"
          >
            Editar
          </button>
          <button
            v-if="n.previousVersions.length > 0"
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :data-toggle-history="n.id"
            @click="expandedHistoryIds[n.id] = !expandedHistoryIds[n.id]"
          >
            {{
              expandedHistoryIds[n.id] ? 'Ocultar histórico' : `Histórico (${n.previousVersions.length})`
            }}
          </button>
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
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import { useAfterSave } from '../composables/useAfterSave';
import {
  NOTE_CATEGORY_LABELS,
  NOTE_ORIGIN_LABELS,
  type NoteCategory,
  type NoteOrigin,
  type RelationshipNoteItem,
} from '../relationships.types';

const props = defineProps<{
  notes: RelationshipNoteItem[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'update-note': [noteId: string, payload: Record<string, unknown>];
  'delete-note': [noteId: string];
}>();

const afterSave = useAfterSave();
const searchQuery = ref('');
const categoryFilter = ref<'all' | NoteCategory>('all');
const editingNoteId = ref<string | null>(null);
const expandedHistoryIds = reactive<Record<string, boolean>>({});
const noteEditForm = reactive<{ text: string; category: NoteCategory; origin: NoteOrigin }>({
  text: '',
  category: 'general',
  origin: 'she_told',
});

/** Sem acento nem maiúscula: "peonia" acha "Peônia". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const filteredNotes = computed(() => {
  const q = plain(searchQuery.value.trim());
  return props.notes.filter((n) => {
    if (categoryFilter.value !== 'all' && n.category !== categoryFilter.value) return false;
    if (q && !plain(n.text).includes(q)) return false;
    return true;
  });
});

function startNoteEdit(note: RelationshipNoteItem) {
  editingNoteId.value = note.id;
  noteEditForm.text = note.text;
  noteEditForm.category = note.category;
  noteEditForm.origin = note.origin;
}

function saveNoteEdit(noteId: string) {
  if (!noteEditForm.text.trim()) return;
  emit('update-note', noteId, {
    text: noteEditForm.text.trim(),
    category: noteEditForm.category,
    origin: noteEditForm.origin,
  });
  afterSave(() => {
    editingNoteId.value = null;
  });
}
</script>
