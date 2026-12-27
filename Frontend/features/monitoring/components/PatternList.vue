<!-- Uma lista de sites, programas ou palavras: cada um com o seu "remover", e o campo de acrescentar. -->
<template>
  <div class="patterns">
    <ul v-if="items.length" class="chips">
      <li v-for="item in items" :key="item.id">
        <span>{{ item.text }}</span>
        <small v-if="item.note">{{ item.note }}</small>
        <button
          type="button"
          :aria-label="`Remover ${item.text}`"
          :disabled="busy"
          @click="emit('remove', item.id)"
        >
          ✕
        </button>
      </li>
    </ul>
    <form class="line add-pattern" @submit.prevent="submit">
      <select v-if="kinds.length > 1" v-model="kind" class="field" aria-label="Tipo">
        <option v-for="option in kinds" :key="option.id" :value="option.id">{{ option.label }}</option>
      </select>
      <input
        v-model="text"
        class="field grow"
        type="text"
        :maxlength="maxLength"
        :placeholder="kinds.find(({ id }) => id === kind)?.example"
        :aria-label="label"
      />
      <button type="submit" class="btn" :disabled="busy || !text.trim()">Adicionar</button>
    </form>
  </div>
</template>

<script setup lang="ts" generic="Kind extends string">
import { ref, type Ref } from 'vue';

const props = withDefaults(
  defineProps<{
    items: Array<{ id: string; text: string; note?: string }>;
    /** O que dá para acrescentar. Com um tipo só, a escolha não aparece. */
    kinds: ReadonlyArray<{ id: Kind; label: string; example: string }>;
    /** Nome do campo, para o leitor de tela. */
    label: string;
    busy?: boolean;
    maxLength?: number;
    /** Guarda o que foi escrito; `false` mantém o texto no campo. */
    add: (text: string, kind: Kind) => Promise<boolean>;
  }>(),
  { maxLength: 80 },
);
const emit = defineEmits<{ remove: [id: string] }>();

const kind = ref(props.kinds[0]!.id) as Ref<Kind>;
const text = ref('');

async function submit() {
  if (text.value.trim() && (await props.add(text.value.trim(), kind.value))) text.value = '';
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0 0 0.6rem;
  padding: 0;
  list-style: none;
}

.chips li {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  max-width: 100%;
  padding-left: 0.7rem;
  font-size: 0.85rem;
  overflow-wrap: anywhere;
  background: var(--slip);
  border: 1px solid var(--line);
  border-radius: 999px;
}

.chips small {
  color: var(--ink-soft);
}

.chips button {
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  font-size: 0.75rem;
  color: var(--ink-soft);
  background: none;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
}

.chips button:hover {
  color: #8e1408;
}

.chips button:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: -2px;
}

html.is-phone .chips button {
  width: 44px;
}
</style>
