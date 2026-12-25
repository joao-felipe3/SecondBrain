<template>
  <!-- Biblioteca: ver só os projetos de uma área da vida. Aparece quando algum projeto tem área. -->
  <div v-if="used.length" class="area-picker">
    <select v-model="picked" aria-label="Mostrar só uma área da vida">
      <option value="">Todas as áreas</option>
      <option v-for="area in used" :key="area.id" :value="area.id">{{ area.name }}</option>
      <option :value="NO_AREA">Sem área</option>
    </select>
    <button type="button" @click="openSettings('planejamento', 'areas')">Editar áreas</button>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { openSettings } from '~/composables/ui/useSettingsDialog';
import { NO_AREA } from '~/features/projects/composables/useProjectList';
import type { Project } from '~/models/Project';

const props = defineProps<{ projects: Project[] }>();
/** O id da área, `NO_AREA`, ou vazio para todas. */
const picked = defineModel<string>({ required: true });

const { areas, ensure } = useLifeAreas();
void ensure();
const used = computed(() =>
  areas.value.filter(({ id }) => props.projects.some((project) => project.areaId === id)),
);
// a área escolhida deixou de existir ou ficou vazia
watch(used, (list) => {
  const gone = picked.value && picked.value !== NO_AREA && !list.some(({ id }) => id === picked.value);
  if (gone || !list.length) picked.value = '';
});
</script>

<style scoped>
.area-picker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.8rem;
}

select {
  flex: 1 1 9rem;
  min-width: 0;
  min-height: 2rem;
  padding: 0.15rem 0.4rem;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 6px;
  background: #f3e3bd;
  color: #241002;
  font: inherit;
  font-size: 1rem;
}

button {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 1rem;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

select:focus-visible,
button:focus-visible {
  outline: 3px solid currentColor;
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .area-picker {
    margin-bottom: 0.6rem;
  }

  select,
  button {
    min-height: 44px;
  }
}
</style>
