<template>
  <!-- As etiquetas de uma nota: tocar numa tira; escrever e dar Enter põe -->
  <div class="note-tags">
    <span class="label">Etiquetas</span>
    <button
      v-for="tag in model"
      :key="tag"
      type="button"
      class="chip"
      :aria-label="`Tirar a etiqueta “${tag}”`"
      @click="model = model.filter((own) => own !== tag)"
    >
      {{ tag }} <span aria-hidden="true">✕</span>
    </button>
    <form v-if="model.length < NOTE_LIMITS.tags" @submit.prevent="add">
      <input
        v-model="text"
        type="text"
        :list="listId"
        :maxlength="NOTE_LIMITS.tag"
        placeholder="Nova etiqueta"
        aria-label="Nova etiqueta"
        enterkeyhint="done"
        @blur="add"
      />
      <button v-if="text.trim()" type="submit" class="add">Pôr</button>
      <datalist :id="listId">
        <option v-for="tag in suggestions" :key="tag" :value="tag" />
      </datalist>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { NOTE_LIMITS, addTag } from '~/composables/utils/notes';

/** `known`: as etiquetas das outras notas, para não escrever a mesma de dois jeitos. */
const props = defineProps<{ known: string[] }>();
const model = defineModel<string[]>({ required: true });

const text = ref('');
const listId = useId();
const suggestions = computed(() => props.known.filter((tag) => !model.value.includes(tag)));

// também ao sair do campo: o que foi escrito não se perde sem o Enter
function add() {
  const next = addTag(model.value, text.value);
  if (next !== model.value) model.value = next;
  text.value = '';
}
</script>

<style scoped>
.note-tags {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.label {
  margin-right: 0.2rem;
}

form {
  display: flex;
  flex: 1 1 11rem;
  gap: 0.4rem;
}

input,
.chip,
.add {
  box-sizing: border-box;
  min-height: 44px;
  border: 1px solid #a98a5d;
  border-radius: 8px;
  color: inherit;
  font: inherit;
  font-size: 0.94rem;
}

input {
  flex: 1;
  min-width: 0;
  padding: 0.2rem 0.7rem;
  background: #fffdf6;
}

input::placeholder {
  color: #75583a;
  opacity: 1;
}

.chip,
.add {
  padding: 0 0.8rem;
  cursor: pointer;
}

.chip {
  overflow-wrap: anywhere;
  border-radius: 999px;
  background: #f3e6c8;
}

.add {
  background: none;
}

.note-tags :is(input, button):focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}
</style>
