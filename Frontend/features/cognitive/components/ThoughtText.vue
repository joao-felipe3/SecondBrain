<!-- O pensamento para ler: um link compartilhado abre com um toque, e um trecho longo começa recolhido -->
<template>
  <div>
    <p class="thought" :class="{ 'is-folded': long && !open }">
      <template v-for="(part, i) in parts" :key="i">
        <a v-if="i % 2" :href="part" target="_blank" rel="noopener noreferrer">{{ part }}</a>
        <template v-else>{{ part }}</template>
      </template>
    </p>
    <button v-if="long" type="button" class="thought-more" :aria-expanded="open" @click="open = !open">
      {{ open ? 'Ver menos' : 'Ver tudo' }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

const props = defineProps<{ text: string }>();

const LONG = 280;
// com o grupo no `split`, as partes ímpares são os links
const LINK = /(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]])/;

const open = ref(false);
const long = computed(() => props.text.length > LONG);
const parts = computed(() => props.text.split(LINK));
</script>

<style scoped>
.thought {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.is-folded {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}
.thought a {
  color: inherit;
  text-decoration: underline;
}
.thought-more {
  min-height: 32px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
html.is-phone .thought-more {
  min-height: 44px;
}
</style>
