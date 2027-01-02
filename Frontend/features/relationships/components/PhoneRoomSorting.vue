<!-- A caixa a organizar: uma anotação por vez e a gaveta dela. -->
<template>
  <section v-if="note" class="rp-now">
    <p class="rp-kicker">
      {{ originText(note.origin, person.displayName) }}
      <span v-if="notes.length > 1">mais {{ notes.length - 1 }}</span>
    </p>
    <p class="rp-main">
      <strong>{{ note.text }}</strong>
    </p>
    <p class="lf-small">Onde guardar?</p>
    <PhoneRoomChips
      :model-value="drawer"
      :options="drawersFor(note, drawer, all)"
      label="Onde guardar"
      @pick="picked = $event"
    >
      <button v-if="!all" type="button" @click="all = true">Mais…</button>
    </PhoneRoomChips>
    <div class="lf-row">
      <button type="button" class="lf-plain is-danger" :disabled="busy" @click="erase">Apagar</button>
      <button type="button" class="lf-go" :disabled="busy" data-action="sort-note" @click="keep">
        Guardar em {{ NOTE_CATEGORY_LABELS[drawer] }}
      </button>
    </div>
  </section>
  <div v-else class="lf-blank">
    <PhoneRoomMedal name="map" />
    <p><strong>Tudo guardado</strong>O que você anotar depressa espera aqui até ganhar um lugar.</p>
  </div>
  <template v-if="rest.length">
    <h3 class="lf-heading">Depois desta</h3>
    <ul class="rp-list">
      <PhoneRoomRow
        v-for="item in rest"
        :key="item.id"
        :title="item.text"
        :line="
          item.suggestedCategory
            ? `Parece ${NOTE_CATEGORY_LABELS[item.suggestedCategory]}`
            : originText(item.origin, person.displayName)
        "
        @open="firstId = item.id"
      />
    </ul>
  </template>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { drawersFor, originText } from '../phoneRoomPlaces';
import {
  NOTE_CATEGORY_LABELS,
  type NoteCategory,
  type RelationshipNoteItem,
  type RelationshipPersonItem,
} from '../relationships.types';
import PhoneRoomChips from './PhoneRoomChips.vue';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  notes: RelationshipNoteItem[];
}>();
const { busy } = props.vault;

const firstId = ref<string | null>(null);
const note = computed(
  () => props.notes.find((item) => item.id === firstId.value) ?? props.notes[0] ?? null,
);
const rest = computed(() => props.notes.filter((item) => item !== note.value));

const picked = ref<NoteCategory | null>(null);
const all = ref(false);
const drawer = computed<NoteCategory>(() => picked.value ?? note.value?.suggestedCategory ?? 'general');
watch(
  () => note.value?.id,
  () => {
    picked.value = null;
    all.value = false;
  },
);

const keep = () => props.vault.updateNote(note.value!.id, { category: drawer.value, inInbox: false });
async function erase() {
  const { id } = note.value!;
  const sure = await askConfirm({
    title: 'Apagar anotação?',
    message: 'Não dá para desfazer.',
    confirmText: 'Apagar',
    danger: true,
  });
  if (sure) await props.vault.deleteNote(id);
}
</script>
