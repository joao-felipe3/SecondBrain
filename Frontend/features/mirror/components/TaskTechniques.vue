<template>
  <!-- só aparece quando uma técnica da pessoa combina com esta tarefa -->
  <aside
    v-if="items.length && isOn('techniques')"
    class="own"
    aria-label="Suas técnicas para esta tarefa"
  >
    <strong>Das suas técnicas</strong>
    <p v-for="item in items" :key="item.id">{{ techniqueText(item) }}</p>
    <WhyLink id="techniques" />
  </aside>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { useApi } from '~/composables/api/useApi';
import { techniqueText, type TechniqueView } from '~/features/mirror/utils/techniques';

const { isOn } = useSuggestions();

const props = defineProps<{ taskId: string }>();
const items = ref<TechniqueView[]>([]);
watch(
  () => props.taskId,
  async (id) => {
    items.value = [];
    const { data } = await useApi(`/mirror/techniques/for-task/${id}`).get<TechniqueView[]>();
    if (id === props.taskId && Array.isArray(data)) items.value = data;
  },
  { immediate: true },
);
</script>

<style scoped>
.own {
  margin-bottom: 0.6rem;
  padding: 0.5rem 0.7rem;
  border-left: 4px solid #5f7a3a;
  border-radius: 6px;
  background: rgba(255, 249, 232, 0.72);
  color: #35190a;
  font-size: 0.9rem;
}
.own p {
  margin: 0.2rem 0 0;
  overflow-wrap: anywhere;
}
</style>
