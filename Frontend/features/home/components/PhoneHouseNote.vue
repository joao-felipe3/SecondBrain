<!-- O aviso da Casa no celular. O que deu certo some sozinho; o erro espera o toque. -->
<template>
  <button
    v-if="text"
    type="button"
    class="training-note"
    :class="{ 'is-error': !notice }"
    :role="notice ? 'status' : 'alert'"
    @click="clear"
  >
    {{ text }} <span aria-label="Fechar aviso">✕</span>
  </button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch, type Ref } from 'vue';

interface Source {
  notice: Ref<string | null>;
  error: Ref<string | null>;
}
const props = defineProps<{ sources: Source[] }>();

const first = (key: keyof Source) =>
  props.sources.map((source) => source[key].value).find(Boolean) ?? null;
const notice = computed(() => first('notice'));
const text = computed(() => notice.value ?? first('error'));
function clear() {
  for (const source of props.sources) {
    source.notice.value = null;
    source.error.value = null;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
watch(
  notice,
  (value) => {
    clearTimeout(timer);
    if (value) timer = setTimeout(clear, 5000);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(timer));
</script>
