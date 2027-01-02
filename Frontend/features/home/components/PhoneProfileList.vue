<!-- Uma lista do perfil (alergias, restrições, o que não gosta, onde treina): tocar tira, escrever põe. -->
<template>
  <PhoneAcademyBottom :title="info.title" close-text="" @close="$emit('close')">
    <p class="lf-small sub">{{ info.hint }}</p>
    <ul v-if="chosen.length" class="words">
      <li v-for="(word, i) in chosen" :key="word">
        <button type="button" :aria-label="`Tirar ${word}`" @click="chosen.splice(i, 1)">
          {{ word }} <span aria-hidden="true">✕</span>
        </button>
      </li>
    </ul>
    <p v-else class="lf-text">Nada anotado.</p>
    <form class="adder" @submit.prevent="put">
      <input
        v-model="text"
        class="lf-input"
        maxlength="120"
        autocomplete="off"
        enterkeyhint="done"
        :aria-label="`Escrever em ${info.title}`"
        :placeholder="info.example"
      />
      <button type="submit" class="lf-plain" :disabled="!text.trim()">Pôr</button>
    </form>
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div class="lf-row">
      <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
      <button type="button" class="lf-go" :disabled="busy" @click="submit">Guardar</button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { HealthProfile } from '../kitchen.types';
import { addWords, PROFILE_LISTS, type ProfileList } from '../phoneHousePages';

const props = defineProps<{
  list: ProfileList;
  words: string[];
  busy: boolean;
  error: string | null;
  save: (change: Partial<HealthProfile>) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const info = computed(() => PROFILE_LISTS[props.list]);
const chosen = ref([...props.words]);
const text = ref('');
function put() {
  chosen.value = addWords(chosen.value, text.value);
  text.value = '';
}
async function submit() {
  // o que foi escrito e ainda não entrou na lista também vale
  put();
  if (await props.save({ [props.list]: chosen.value })) emit('close');
}
</script>

<style scoped>
.sub {
  margin-top: -6px;
}

.words {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.words button {
  min-height: 44px;
  padding: 0 13px;
  border: 1.25px solid #e5b65c;
  border-radius: 99px;
  background: linear-gradient(#9a3524, #6d2014);
  color: #fdeec6;
  font: 600 0.82rem var(--font-guild-body);
  overflow-wrap: anywhere;
}

.words span {
  margin-left: 5px;
}

.adder {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 9px;
}
</style>
