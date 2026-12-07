<template>
  <div class="research-text" data-testid="research-rendered">
    <template v-for="(block, i) in blocks" :key="i">
      <h5 v-if="block.type === 'heading'" class="rt-heading">
        <template v-for="(part, j) in block.parts" :key="j">{{ part.text }}</template>
      </h5>
      <p
        v-else-if="block.type === 'bullet'"
        class="rt-bullet"
        :style="{ marginLeft: `${block.level * 1}rem` }"
      >
        <span class="rt-dot" aria-hidden="true">•</span>
        <span>
          <template v-for="(part, j) in block.parts" :key="j">
            <strong v-if="part.bold">{{ part.text }}</strong>
            <template v-else>{{ part.text }}</template>
          </template>
        </span>
      </p>
      <p v-else class="rt-paragraph">
        <template v-for="(part, j) in block.parts" :key="j">
          <strong v-if="part.bold">{{ part.text }}</strong>
          <template v-else>{{ part.text }}</template>
        </template>
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { researchBlocks } from '~/features/projects/composables/researchText';

const props = defineProps<{ text: string }>();
const blocks = computed(() => researchBlocks(props.text));
</script>

<style scoped>
/* fonte legível e alinhada à esquerda: o texto da pesquisa é longo, a fonte decorativa do tema cansa */
.research-text {
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    Roboto,
    sans-serif;
  font-size: 0.86rem;
  line-height: 1.5;
  text-align: left;
  letter-spacing: normal;
  max-height: 18rem;
  overflow-y: auto;
  padding-right: 0.25rem;
}
.research-text p,
.research-text h5 {
  margin: 0;
  text-align: left;
  letter-spacing: normal;
  text-transform: none;
}
.rt-heading {
  margin-top: 0.8rem;
  font-size: 0.9rem;
  font-weight: 700;
}
.rt-heading:first-child {
  margin-top: 0;
}
.rt-bullet {
  display: flex;
  gap: 0.45rem;
  margin-top: 0.3rem;
}
.rt-dot {
  flex: none;
}
.rt-paragraph {
  margin-top: 0.4rem;
}
</style>
