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
          <strong>{{
            isPartner ? '🤝 Como gosta de ser apoiada' : '🤝 Preferências de contato / apoio'
          }}</strong>
          <p class="kitchen-muted">
            {{ person.essentials.supportStyle || 'Ainda não preenchido' }}
          </p>
        </div>
      </div>

      <p v-if="!isPartner && (person.checkInIntervalDays || person.lastTopic)" class="kitchen-muted">
        <template v-if="person.checkInIntervalDays">
          💭 Lembrar de mandar um oi a cada {{ person.checkInIntervalDays }} dias
        </template>
        <template v-if="person.checkInIntervalDays && person.lastTopic"> · </template>
        <template v-if="person.lastTopic">Último assunto: {{ person.lastTopic }}</template>
      </p>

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
            <span>{{
              isPartner ? 'Como gosta de ser apoiada' : 'Preferências de contato / como apoiar'
            }}</span>
            <input
              v-model="editForm.supportStyle"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: ouvir sem tentar consertar primeiro"
            />
          </label>
          <label v-if="!isPartner">
            <span>Intervalo "Pensei em você" (dias)</span>
            <input
              v-model.number="editForm.checkInIntervalDays"
              type="number"
              min="3"
              max="365"
              class="kitchen-input"
              data-input="edit-checkin-days"
            />
          </label>
          <label v-if="!isPartner">
            <span>Último assunto</span>
            <input
              v-model="editForm.lastTopic"
              type="text"
              class="kitchen-input"
              data-input="edit-last-topic"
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

    <PartnerNotesCard
      :notes="notes"
      :busy="busy"
      @update-note="(id, payload) => emit('update-note', id, payload)"
      @delete-note="(id) => emit('delete-note', id)"
    />

    <PartnerCircleAndGoalsCard
      v-if="isPartner"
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
import type {
  PartnerEssentials,
  RelationshipNoteItem,
  RelationshipPersonItem,
} from '../relationships.types';
import { useAfterSave } from '../composables/useAfterSave';
import PartnerCircleAndGoalsCard from './PartnerCircleAndGoalsCard.vue';
import PartnerNotesCard from './PartnerNotesCard.vue';

const props = defineProps<{
  person: RelationshipPersonItem;
  notes: RelationshipNoteItem[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'save-person': [
    payload: {
      displayName: string;
      nickname?: string;
      essentials?: Partial<PartnerEssentials>;
      checkInIntervalDays?: number | null;
      lastTopic?: string;
    },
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

const afterSave = useAfterSave();
const editingProfile = ref(false);
const isPartner = computed(() => props.person.role === 'partner');

const editForm = reactive({
  displayName: '',
  nickname: '',
  sizesText: '',
  allergiesText: '',
  favoritesText: '',
  supportStyle: '',
  checkInIntervalDays: null as number | null,
  lastTopic: '',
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
    editForm.checkInIntervalDays = p.checkInIntervalDays ?? null;
    editForm.lastTopic = p.lastTopic ?? '';
  },
  { immediate: true },
);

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
      ...(!isPartner.value
        ? {
            checkInIntervalDays:
              typeof editForm.checkInIntervalDays === 'number' &&
              Number.isFinite(editForm.checkInIntervalDays) &&
              editForm.checkInIntervalDays >= 3
                ? editForm.checkInIntervalDays
                : null,
            lastTopic: editForm.lastTopic.trim(),
          }
        : {}),
    },
    props.person.id,
  );
  afterSave(() => {
    editingProfile.value = false;
  });
}
</script>
