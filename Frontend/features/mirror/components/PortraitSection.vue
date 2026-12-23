<template>
  <!-- só o que o app já observou; não pergunta nada (Fase 15B, item 27) -->
  <section v-if="text" class="block" aria-label="O que o app já sabe">
    <h4>O que o app já sabe de você</h4>
    <ul v-if="text.known.length">
      <li v-for="line in text.known" :key="line">{{ line }}</li>
    </ul>
    <details v-if="text.missing.length">
      <summary>O que ele ainda não sabe</summary>
      <ul>
        <li v-for="line in text.missing" :key="line" class="hint">{{ line }}</li>
      </ul>
    </details>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { portraitText, type PortraitText, type PortraitView } from '~/features/mirror/utils/techniques';

const text = ref<PortraitText | null>(null);
onMounted(async () => {
  const { data, error } = await useApi('/mirror/portrait').get<PortraitView>();
  if (!error && data?.windowDays) text.value = portraitText(data);
});
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
summary {
  color: #6e1a0c;
  font-size: 0.85rem;
  cursor: pointer;
}
details ul {
  margin-top: 0.4rem;
}
</style>
