<!-- A página da pessoa: o essencial à vista, as anotações e, para o par, as pessoas e os objetivos dele. -->
<template>
  <PhoneAcademyPage
    :title="person.displayName"
    :sub="person.nickname || 'o que você já sabe'"
    art="room-person"
    back-label="Voltar ao Quarto"
    @close="$emit('close')"
  >
    <template #top>
      <PhoneAcademySeg v-model="part" :options="parts" :label="person.displayName" />
    </template>

    <template v-if="part === 'basics'">
      <dl class="facts">
        <div>
          <dt>Tamanhos</dt>
          <dd>{{ listText(person.essentials.sizes) }}</dd>
        </div>
        <div :class="{ 'is-warn': person.essentials.allergies.length }">
          <dt>Alergias</dt>
          <dd>{{ listText(person.essentials.allergies) }}</dd>
        </div>
        <div class="is-wide">
          <dt>Preferidos</dt>
          <dd>{{ listText(person.essentials.favorites) }}</dd>
        </div>
        <div class="is-wide">
          <dt>{{ isPartner ? 'Como gosta de apoio' : 'Contato e apoio' }}</dt>
          <dd>{{ person.essentials.supportStyle || 'Nada anotado' }}</dd>
        </div>
        <div v-if="!isPartner" class="is-wide">
          <dt>Mandar um oi</dt>
          <dd>{{ contactLine(person) }}</dd>
        </div>
      </dl>
      <template v-if="doubts.length">
        <h3 class="lf-heading">
          Vale confirmar<small v-if="doubts.length > 3">{{ doubts.length }}</small>
        </h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="note in doubts.slice(0, 3)"
            :key="note.id"
            :icon="note.needsReview ? 'again' : 'eye'"
            :title="note.text"
            :line="
              note.needsReview
                ? `Anotado em ${shortDate(note.observedDate)}/${note.observedDate.slice(0, 4)}`
                : 'Palpite seu'
            "
            @open="noteId = note.id"
          >
            <button type="button" class="lf-plain" :disabled="busy" @click="confirmNote(note)">
              {{ note.needsReview ? 'Continua' : 'É isso' }}
            </button>
          </PhoneRoomRow>
        </ul>
      </template>
    </template>

    <template v-else-if="part === 'notes'">
      <div class="lf-row">
        <input
          v-model="words"
          type="search"
          class="lf-input"
          placeholder="Procurar"
          aria-label="Procurar nas anotações"
        />
        <div class="lf-pick">
          <label>
            <strong>{{ category === 'all' ? 'Todas' : NOTE_CATEGORY_LABELS[category] }}</strong>
            <span aria-hidden="true">▾</span>
            <select v-model="category" aria-label="Que anotações mostrar">
              <option value="all">Todas</option>
              <option v-for="item in CATEGORIES" :key="item.id" :value="item.id">
                {{ item.label }}
              </option>
            </select>
          </label>
        </div>
      </div>
      <ul v-if="found.length" class="rp-list">
        <PhoneRoomRow
          v-for="note in found"
          :key="note.id"
          :title="note.text"
          :tag="note.inInbox ? 'A organizar' : NOTE_CATEGORY_LABELS[note.category]"
          :line="`${originText(note.origin, person.displayName)} · ${shortDate(note.observedDate)}`"
          @open="noteId = note.id"
        />
      </ul>
      <div v-else class="lf-blank">
        <PhoneRoomMedal name="map" />
        <p v-if="notes.length"><strong>Nada encontrado</strong>Tente outra palavra ou veja todas.</p>
        <p v-else><strong>Nenhuma anotação</strong>Um gosto, um lugar, um sonho: comece por um.</p>
      </div>
    </template>

    <PhoneRoomWorld v-else :vault="vault" :person="person" />

    <template v-if="part !== 'world'" #foot>
      <button
        v-if="part === 'basics'"
        type="button"
        class="lf-go"
        data-action="edit-basics"
        @click="sheet = 'basics'"
      >
        Editar o essencial
      </button>
      <button v-else type="button" class="lf-go" @click="sheet = 'note'">Anotar</button>
    </template>

    <PhoneRoomBasicsSheet
      v-if="sheet === 'basics'"
      :vault="vault"
      :person="person"
      @close="sheet = ''"
    />
    <PhoneRoomNoteSheet
      v-else-if="sheet === 'note'"
      :vault="vault"
      :person="person"
      start=""
      @close="sheet = ''"
    />
    <PhoneRoomNoteEdit
      v-if="openNote"
      :key="openNote.id"
      :vault="vault"
      :person="person"
      :note="openNote"
      @close="noteId = null"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { contactLine, shortDate } from '../phoneRoom';
import { CATEGORIES, findNotes, originText, toConfirm } from '../phoneRoomPlaces';
import {
  NOTE_CATEGORY_LABELS,
  type NoteCategory,
  type RelationshipNoteItem,
  type RelationshipPersonItem,
} from '../relationships.types';
import PhoneRoomBasicsSheet from './PhoneRoomBasicsSheet.vue';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomNoteEdit from './PhoneRoomNoteEdit.vue';
import PhoneRoomNoteSheet from './PhoneRoomNoteSheet.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomWorld from './PhoneRoomWorld.vue';

type Part = 'basics' | 'notes' | 'world';
const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
defineEmits<{ close: [] }>();

const { notes, busy } = props.vault;
const isPartner = computed(() => props.person.role === 'partner');
const part = ref<Part>('basics');
const parts = computed<Array<{ id: Part; label: string }>>(() => [
  { id: 'basics', label: 'Essencial' },
  { id: 'notes', label: 'Anotações' },
  ...(isPartner.value ? [{ id: 'world' as const, label: 'Seu mundo' }] : []),
]);
const sheet = ref<'' | 'basics' | 'note'>('');

const listText = (items: string[]) => items.join(', ') || 'Nada anotado';
const doubts = computed(() => toConfirm(notes.value));
const confirmNote = (note: RelationshipNoteItem) =>
  props.vault.updateNote(note.id, note.needsReview ? { markReviewed: true } : { confirmed: true });

const words = ref('');
const category = ref<NoteCategory | 'all'>('all');
const found = computed(() => findNotes(notes.value, words.value, category.value));
const noteId = ref<string | null>(null);
const openNote = computed(() => notes.value.find((note) => note.id === noteId.value) ?? null);
</script>

<style scoped>
.facts {
  display: grid;
  flex: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
  margin: 0;
}
.facts > div {
  min-height: 70px;
  padding: 9px 12px 11px;
  border: 1.25px solid #c49a55;
  border-radius: 10px;
  background: #fffaf0;
}
.facts .is-wide {
  grid-column: 1 / -1;
  min-height: 62px;
}
.facts dt {
  margin-bottom: 2px;
  color: #7a4a1c;
  font-size: 0.73rem;
  font-weight: 600;
}
.facts dd {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
  line-height: 1.38;
  overflow-wrap: anywhere;
}
.facts .is-warn {
  border-color: #b9482f;
  background: #fbe6d6;
}
.facts .is-warn dt {
  color: #9a2413;
}

@media (max-height: 780px) {
  .facts > div,
  .facts .is-wide {
    min-height: 54px;
    padding-block: 6px 8px;
  }
}
</style>
