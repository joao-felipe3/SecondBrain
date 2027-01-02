<template>
  <div class="academy-deck">
    <div class="academy-deck-toolbar">
      <select v-model="selectedModuleId" class="academy-status-select" aria-label="Filtrar por módulo">
        <option value="">Todos os módulos</option>
        <option v-for="(mod, idx) in track.modules" :key="mod.id" :value="mod.id">
          {{ idx + 1 }}. {{ mod.title }}
        </option>
      </select>

      <div v-if="track.modules.length" class="academy-inline-row">
        <input
          v-model.number="genCount"
          type="number"
          min="4"
          max="12"
          aria-label="Quantidade de flashcards para gerar"
          class="academy-num-input"
        />
        <button
          type="button"
          class="academy-btn primary"
          :disabled="generating || !genModuleId"
          @click="emit('generate', genModuleId, withinSize(genCount, CARD_BATCH))"
        >
          {{ generating ? 'Gerando…' : '✨ Gerar flashcards do módulo' }}
        </button>
      </div>

      <button type="button" class="academy-btn" @click="showManualForm = !showManualForm">
        {{ showManualForm ? 'Fechar' : '+ Novo cartão' }}
      </button>
    </div>

    <form v-if="showManualForm" class="academy-inline-form" @submit.prevent="submitManual">
      <input
        v-model="draft.front"
        type="text"
        required
        maxlength="300"
        placeholder="Frente (pergunta curta de evocação ativa)"
      />
      <textarea
        v-model="draft.back"
        rows="2"
        required
        maxlength="800"
        placeholder="Verso (resposta objetiva)"
      />
      <div class="academy-inline-row">
        <select v-model="draft.moduleId" aria-label="Módulo do cartão">
          <option value="">Geral da trilha</option>
          <option v-for="(mod, idx) in track.modules" :key="mod.id" :value="mod.id">
            {{ idx + 1 }}. {{ mod.title }}
          </option>
        </select>
        <button
          type="submit"
          class="academy-btn primary"
          :disabled="saving || !draft.front.trim() || !draft.back.trim()"
        >
          Salvar cartão
        </button>
      </div>
    </form>

    <p v-if="!filteredCards.length" class="academy-empty-inline">
      Nenhum flashcard encontrado aqui. Gere automaticamente para um módulo ou crie seu primeiro cartão.
    </p>

    <ul v-else class="academy-deck-list">
      <li v-for="card in filteredCards" :key="card.id" class="academy-deck-card">
        <template v-if="editingId === card.id">
          <form class="academy-inline-form" @submit.prevent="saveEdit(card.id)">
            <input v-model="editDraft.front" type="text" required maxlength="300" />
            <textarea v-model="editDraft.back" rows="2" required maxlength="800" />
            <div class="academy-inline-row">
              <button type="submit" class="academy-btn primary" :disabled="saving">Salvar</button>
              <button type="button" class="academy-btn" @click="editingId = null">Cancelar</button>
            </div>
          </form>
        </template>

        <template v-else>
          <div class="academy-deck-card-copy">
            <div class="academy-badges">
              <span class="academy-kind-tag">{{ FLASHCARD_SOURCE_LABELS[card.source] }}</span>
              <span class="academy-badge">
                {{ card.srs.repetitions > 0 ? `Revisão: ${formatNextDueLabel(card.dueAt)}` : 'Novo' }}
              </span>
            </div>
            <strong>{{ card.front }}</strong>
            <p class="academy-module-summary">{{ card.back }}</p>
            <AcademyCardOrigin :note-id="card.noteId" />
          </div>

          <div class="academy-deck-card-actions">
            <button
              type="button"
              class="academy-icon-btn"
              title="Editar"
              aria-label="Editar flashcard"
              @click="startEdit(card)"
            >
              ✎
            </button>
            <button
              type="button"
              class="academy-icon-btn danger"
              title="Excluir"
              aria-label="Excluir flashcard"
              :disabled="saving"
              @click="emit('remove', card.id)"
            >
              ✕
            </button>
          </div>
        </template>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import type { StudyTrack } from '../academy.types';
import { FLASHCARD_SOURCE_LABELS, formatNextDueLabel, type Flashcard } from '../academy-practice.types';
import { CARD_BATCH, withinSize } from '../composables/useAcademyDesks';
import AcademyCardOrigin from './AcademyCardOrigin.vue';

const props = defineProps<{
  track: StudyTrack;
  cards: Flashcard[];
  generating: boolean;
  saving: boolean;
}>();

const emit = defineEmits<{
  generate: [moduleId: string, count: number];
  create: [payload: { front: string; back: string; moduleId: string | null }];
  update: [cardId: string, payload: { front: string; back: string }];
  remove: [cardId: string];
}>();

const selectedModuleId = ref('');
const genCount = ref<number>(CARD_BATCH.usual);
const showManualForm = ref(false);
const editingId = ref<string | null>(null);

const draft = reactive({
  front: '',
  back: '',
  moduleId: props.track.modules[0]?.id ?? '',
});

const editDraft = reactive({ front: '', back: '' });

const genModuleId = computed(() => selectedModuleId.value || props.track.modules[0]?.id || '');

const filteredCards = computed(() => {
  if (!selectedModuleId.value) return props.cards;
  return props.cards.filter((card) => card.moduleId === selectedModuleId.value);
});

function submitManual() {
  if (!draft.front.trim() || !draft.back.trim()) return;
  emit('create', {
    front: draft.front.trim(),
    back: draft.back.trim(),
    moduleId: draft.moduleId || null,
  });
  draft.front = '';
  draft.back = '';
  showManualForm.value = false;
}

function startEdit(card: Flashcard) {
  editingId.value = card.id;
  editDraft.front = card.front;
  editDraft.back = card.back;
}

function saveEdit(cardId: string) {
  if (!editDraft.front.trim() || !editDraft.back.trim()) return;
  emit('update', cardId, { front: editDraft.front.trim(), back: editDraft.back.trim() });
  editingId.value = null;
}
</script>
