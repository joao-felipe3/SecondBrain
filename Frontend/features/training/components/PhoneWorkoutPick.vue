<!-- Escolher um exercício da lista: para entrar no treino ou para ficar no lugar de outro. -->
<template>
  <PhoneAcademyBottom :title="title" close-text="Cancelar" @close="$emit('close')">
    <input
      v-if="options.length > 8"
      v-model="search"
      type="search"
      class="lf-input"
      placeholder="Procurar"
      aria-label="Procurar exercício"
    />
    <ul v-if="shown.length" class="lf-list pick-list">
      <li v-for="option in shown" :key="option.name">
        <button type="button" class="lf-item" @click="$emit('pick', option)">
          <strong>{{ option.name }}</strong>
          <span class="lf-small">{{ option.hint }}</span>
        </button>
      </li>
    </ul>
    <p v-else class="lf-text">{{ options.length ? 'Nenhum exercício com esse nome.' : empty }}</p>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { PickOption } from '../phoneTraining';

const props = defineProps<{ title: string; options: PickOption[]; empty: string }>();
defineEmits<{ close: []; pick: [option: PickOption] }>();

const search = ref('');
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const shown = computed(() =>
  props.options.filter((option) => plain(option.name).includes(plain(search.value.trim()))),
);
</script>

<style scoped>
.pick-list {
  max-height: 46dvh;
  overflow-y: auto;
  scrollbar-width: none;
}
</style>
