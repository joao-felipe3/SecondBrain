<!-- O que o Bardo diz e o lacre dele: compor a crônica da semana ou tocar o canto. O estado é de `useChronicles`. -->
<template>
  <p class="bard-verse" :class="{ 'is-warning': bard.bardNote.value?.warn && !singing }" role="status">
    {{ singing && line ? line.text : (bard.bardNote.value?.text ?? BARD_VERSE) }}
  </p>
  <!-- com o canto da semana pronto, o lacre toca o canto (compor de novo só na semana seguinte) -->
  <WaxSealButton
    v-if="bard.song.value"
    emblem="note"
    :label="singing ? 'Parar o canto' : 'Ouvir o canto'"
    busy-label="Afinando…"
    :busy="bard.tuning.value"
    @click="bard.toggleSong"
  />
  <WaxSealButton
    v-else
    emblem="note"
    label="Compor crônica"
    busy-label="Compondo…"
    :busy="bard.generatingBard.value"
    @click="bard.generateBard"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue';
import WaxSealButton from '~/features/chronicles/components/WaxSealButton.vue';
import { BARD_VERSE, type useChronicles } from '~/features/chronicles/composables/useChronicles';

const props = defineProps<{ bard: ReturnType<typeof useChronicles> }>();
const singing = computed(() => props.bard.singing.value);
const line = computed(() => props.bard.songLine.value);
</script>

<style scoped>
.bard-verse {
  margin: 0 0 20px;
  font-size: 1.05rem;
  font-style: italic;
  line-height: 1.55;
}

.bard-verse.is-warning {
  color: #8e1408;
}

/* no quadro da sala a letra acompanha a folha */
@media (min-width: 960px) and (orientation: landscape) {
  .bard-verse {
    margin: 0.5em 0 0.8em;
    font-size: 1.1em;
    line-height: 1.4;
  }
}
</style>
