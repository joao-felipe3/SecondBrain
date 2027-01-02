<!-- A folha de anotar depressa: o texto, como a pessoa sabe daquilo e nada mais. Organizar fica para depois. -->
<template>
  <PhoneAcademyBottom
    :title="`Anotar sobre ${person.displayName}`"
    close-text=""
    @close="$emit('close')"
  >
    <form class="sheet-form" @submit.prevent="save">
      <p v-if="vault.error.value" class="lf-notice is-error" role="alert">{{ vault.error.value }}</p>
      <textarea
        v-model="text"
        class="lf-input"
        rows="3"
        maxlength="1200"
        aria-label="O que você quer lembrar"
        placeholder="Ex.: está de olho num caderno de capa verde"
        data-input="quick-capture"
      />
      <div class="lf-field">
        Como você sabe
        <PhoneAcademySeg v-model="origin" :options="origins" label="Como você sabe" />
      </div>
      <p class="lf-small">
        Vai para a caixa a organizar, em Assuntos.
        <template v-if="!voiceSupported">Para ditar, use o microfone do teclado.</template>
      </p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button
          v-if="voiceSupported"
          type="button"
          class="lf-plain"
          :aria-pressed="listening"
          @click="toggleVoice"
        >
          {{ listening ? 'Parar' : 'Ditar' }}
        </button>
        <button type="submit" class="lf-go" :disabled="vault.busy.value || !text.trim()">Guardar</button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useDictation } from '~/composables/ui/useDictation';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { NoteOrigin, RelationshipPersonItem } from '../relationships.types';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  /** o que a captura de fora trouxe */
  start: string;
}>();
const emit = defineEmits<{ close: [] }>();

const text = ref(props.start);
const origin = ref<NoteOrigin>('she_told');
const origins: ReadonlyArray<{ id: NoteOrigin; label: string }> = [
  {
    id: 'she_told',
    // um nome comprido não cabe no botão
    label: props.person.displayName.length <= 8 ? `${props.person.displayName} contou` : 'Me contou',
  },
  { id: 'i_noticed', label: 'Eu percebi' },
  { id: 'guess', label: 'É palpite' },
];

const { listening, voiceSupported, toggleVoice } = useDictation((heard) => {
  text.value = text.value ? `${text.value} ${heard}` : heard;
});

async function save() {
  if (!text.value.trim()) return;
  const saved = await props.vault.createNote({
    personId: props.person.id,
    text: text.value.trim(),
    origin: origin.value,
    inInbox: true,
  });
  if (saved) emit('close');
}
</script>

<style scoped>
.sheet-form {
  display: grid;
  gap: 11px;
  padding-bottom: 4px;
}
</style>
