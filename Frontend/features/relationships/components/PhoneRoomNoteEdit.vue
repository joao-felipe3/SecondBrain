<!-- Uma anotação aberta: mudar o texto, a gaveta e de onde veio; o que ela dizia antes continua guardado. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="Anotação"
    save="Salvar"
    remove="Apagar anotação"
    :ready="Boolean(text.trim())"
    :dirty="text !== note.text"
    @close="$emit('close')"
    @save="save"
    @remove="erase"
  >
    <textarea
      v-model="text"
      class="lf-input"
      rows="2"
      maxlength="1200"
      aria-label="O texto da anotação"
    />
    <div class="lf-field">
      Como você sabe
      <PhoneAcademySeg v-model="origin" :options="origins" label="Como você sabe" />
    </div>
    <label class="lf-field">
      Onde fica
      <select v-model="category" class="lf-input">
        <option v-if="note.inInbox" value="inbox">A organizar</option>
        <option v-for="item in CATEGORIES" :key="item.id" :value="item.id">{{ item.label }}</option>
      </select>
    </label>
    <div v-if="doubt" class="lf-box">
      <div>
        {{ note.needsReview ? 'É antiga. Ainda vale?' : 'Era um palpite. Você já tem certeza?' }}
      </div>
      <button type="button" class="lf-plain" :disabled="busy" @click="confirmNote">
        {{ note.needsReview ? 'Continua' : 'É isso' }}
      </button>
    </div>
    <details v-if="note.previousVersions.length" class="before">
      <summary>O que dizia antes ({{ note.previousVersions.length }})</summary>
      <p v-for="old in note.previousVersions" :key="old.updatedAt" class="lf-small">
        {{ shortDate(old.updatedAt) }} · {{ old.text }}
      </p>
    </details>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { shortDate } from '../phoneRoom';
import { CATEGORIES, toConfirm } from '../phoneRoomPlaces';
import type {
  NoteCategory,
  NoteOrigin,
  RelationshipNoteItem,
  RelationshipPersonItem,
} from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  note: RelationshipNoteItem;
}>();
const emit = defineEmits<{ close: [] }>();

const { busy } = props.vault;
const text = ref(props.note.text);
const origin = ref<NoteOrigin>(props.note.origin);
const category = ref<NoteCategory>(props.note.inInbox ? 'inbox' : props.note.category);
const { displayName } = props.person;
const origins: ReadonlyArray<{ id: NoteOrigin; label: string }> = [
  { id: 'she_told', label: displayName.length <= 8 ? `${displayName} contou` : 'Me contou' },
  { id: 'i_noticed', label: 'Eu percebi' },
  { id: 'guess', label: 'É palpite' },
];
const doubt = computed(() => toConfirm([props.note]).length > 0);

async function save() {
  const saved = await props.vault.updateNote(props.note.id, {
    text: text.value.trim(),
    origin: origin.value,
    // com uma gaveta escolhida, ela sai da caixa a organizar
    ...(category.value === 'inbox' ? {} : { category: category.value, inInbox: false }),
  });
  if (saved) emit('close');
}
const confirmNote = () =>
  props.vault.updateNote(
    props.note.id,
    props.note.needsReview ? { markReviewed: true } : { confirmed: true },
  );
async function erase() {
  if (await props.vault.deleteNote(props.note.id)) emit('close');
}
</script>

<style scoped>
.before summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  color: #7a2416;
  font-size: 0.8rem;
  font-weight: 600;
}
.before p {
  padding: 4px 0;
}
</style>
