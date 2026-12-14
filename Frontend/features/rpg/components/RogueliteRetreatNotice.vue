<template>
  <RogueliteRetreatDialog v-if="open" v-model="open" />
</template>

<script setup lang="ts">
// Avisa uma vez cada Recuo ao Acampamento: quem recua é o servidor, e o snapshot do personagem diz quando foi.
import { ref, watch } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import RogueliteRetreatDialog from '~/features/rpg/components/RogueliteRetreatDialog.vue';

const SEEN_KEY = 'secondbrain:roguelite:seen';
const open = ref(false);

watch(
  () => currentCharacter.value?.retreatAt ?? null,
  (retreatAt) => {
    if (!retreatAt || typeof window === 'undefined') return;
    try {
      if (window.localStorage.getItem(SEEN_KEY) === retreatAt) return;
      window.localStorage.setItem(SEEN_KEY, retreatAt);
    } catch {
      // sem localStorage: o aviso pode reaparecer depois de recarregar
    }
    open.value = true;
  },
  { immediate: true },
);
</script>
