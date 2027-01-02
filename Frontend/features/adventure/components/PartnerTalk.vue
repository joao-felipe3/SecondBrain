<template>
  <!-- uma conversa com o personagem querido, uma fala por vez; só abre por vontade de quem joga -->
  <section class="talk" :aria-label="`${title}: conversa com ${partner.name}`">
    <p class="talk-title">{{ title }}</p>
    <div class="talk-body">
      <PartnerImage class="talk-face" :partner="partner" part="portrait" />
      <div class="talk-lines">
        <div aria-live="polite">
          <strong v-if="!line.narration">{{ partner.name }}</strong>
          <p :class="{ 'is-narration': line.narration }">{{ line.text }}</p>
        </div>
        <!-- só ocupam o lugar da fala mais longa: o botão não foge do dedo de uma para a outra -->
        <div v-for="(other, n) in lines" :key="n" class="is-sizer" aria-hidden="true">
          <strong v-if="!other.narration">{{ partner.name }}</strong>
          <p :class="{ 'is-narration': other.narration }">{{ other.text }}</p>
        </div>
      </div>
    </div>
    <div class="talk-actions">
      <button type="button" @click="next">{{ last ? 'Terminar conversa' : 'Continuar ▸' }}</button>
      <button v-if="!last" type="button" class="is-quiet" @click="emit('close')">Depois</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { chapterLines, PARTNER_CHAPTERS } from '~/features/adventure/composables/partnerStory';
import type { PartnerCharacter } from '~/features/adventure/composables/usePartnerCharacter';
import PartnerImage from '~/features/hero/components/PartnerImage.vue';

const props = defineProps<{ partner: PartnerCharacter; chapter: number }>();
const emit = defineEmits<{ done: []; close: [] }>();

const at = ref(0);
const title = computed(() => PARTNER_CHAPTERS[props.chapter]!.title);
const lines = computed(() => chapterLines(props.partner.story, props.chapter));
const line = computed(() => lines.value[at.value]!);
const last = computed(() => at.value >= lines.value.length - 1);

function next() {
  if (last.value) emit('done');
  else at.value++;
}
</script>

<style scoped>
.talk {
  margin: 0.5rem 0;
}
.talk-title {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 700;
}
.talk-body {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  margin-bottom: 0.5rem;
}
.talk-lines {
  display: grid;
  align-items: center;
}
.talk-lines > div {
  grid-area: 1 / 1;
}
.is-sizer {
  visibility: hidden;
}
.talk-face {
  flex: none;
  width: 64px;
  aspect-ratio: 1;
  border: 2px solid #8a6231;
  border-radius: 10px;
  background: radial-gradient(circle at 50% 35%, #7a5230, #2b190d);
  image-rendering: pixelated;
}
strong {
  font-family: 'IM Fell English SC', Georgia, serif;
  color: #7c2a0e;
}
.talk-body p {
  margin: 0.2rem 0 0;
  line-height: 1.4;
}
.is-narration {
  font-style: italic;
}
.talk-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
button {
  padding: 0.35rem 0.75rem;
  border: 1px solid #5a3a1c;
  border-radius: 8px;
  color: #f6e7c4;
  background: #5a3a1c;
  cursor: pointer;
}
.is-quiet {
  color: #3a1d0a;
  background: transparent;
}
</style>
