<!-- O módulo de que a página trata: as setas passam um a um, e o nome abre a lista do aparelho. -->
<template>
  <div class="module-step">
    <button
      type="button"
      aria-label="Módulo anterior"
      :disabled="index <= 0"
      @click="$emit('select', modules[index - 1]!.id)"
    >
      ‹
    </button>
    <label class="module-pick">
      <span>Módulo {{ index + 1 }} de {{ modules.length }} <i aria-hidden="true">▾</i></span>
      <strong>{{ modules[index]?.title }}</strong>
      <select
        aria-label="Escolher o módulo"
        :value="selectedId"
        @change="$emit('select', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="(mod, i) in modules" :key="mod.id" :value="mod.id">
          {{ i + 1 }}. {{ mod.title }}
        </option>
      </select>
    </label>
    <button
      type="button"
      aria-label="Próximo módulo"
      :disabled="index >= modules.length - 1"
      @click="$emit('select', modules[index + 1]!.id)"
    >
      ›
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { StudyModule } from '../academy.types';

const props = defineProps<{ modules: StudyModule[]; selectedId: string }>();
defineEmits<{ select: [moduleId: string] }>();

const index = computed(() => props.modules.findIndex((mod) => mod.id === props.selectedId));
</script>

<style scoped>
.module-step {
  display: flex;
  flex: none;
  align-items: center;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0aa;
  box-shadow: 0 2px 4px #46280a2e;
}

.module-step > button {
  flex: none;
  width: 46px;
  height: 50px;
  color: #7a2416;
  font-size: 1.6rem;
  line-height: 1;
}

.module-step > button:disabled {
  opacity: 0.28;
}

.module-pick {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 5px 0 6px;
  text-align: center;
}

.module-pick span {
  display: block;
  color: #6d4c2c;
  font-size: 0.72rem;
  line-height: 1.3;
}

.module-pick i {
  color: #a67e48;
  font-style: normal;
}

.module-pick strong {
  display: block;
  font-size: 0.89rem;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.module-pick:focus-within {
  border-radius: 8px;
  outline: 3px solid #b0451f;
}
</style>
