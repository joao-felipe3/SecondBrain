<!--
  Topo do livro no celular: voltar, o título e a linha de baixo. Ao criar um projeto, traz também a fita das etapas,
  que desliza de lado; num projeto que já existe, quem leva às etapas é o índice (PhoneBookIndex).
-->
<template>
  <header class="book-head">
    <div class="book-head-row">
      <button
        type="button"
        class="book-back"
        :aria-label="backLabel ?? 'Fechar o livro'"
        @click="emit('close')"
      >
        ‹
      </button>
      <div class="book-title">
        <h2 class="book-name">{{ title }}</h2>
        <p class="book-step" aria-live="polite">{{ sub ?? `Etapa ${current + 1} de ${total}` }}</p>
      </div>
      <slot name="side" />
    </div>
    <div v-if="halves" class="book-halves" role="tablist">
      <button
        v-for="(label, index) in halves"
        :key="label"
        type="button"
        role="tab"
        class="book-half"
        :aria-selected="index === half"
        @click="emit('half', index)"
      >
        {{ label }}
      </button>
    </div>
    <nav
      v-if="sub === undefined"
      ref="ribbon"
      class="ph-chips book-steps"
      aria-label="Etapas do planejamento"
    >
      <button
        v-for="(chapter, index) in GRIMOIRE_CHAPTERS"
        :key="chapter.id"
        type="button"
        class="ph-chip book-chip"
        :class="{ 'is-active': index === current }"
        :aria-current="index === current ? 'page' : undefined"
        :disabled="index > unlocked"
        @click="emit('go', index)"
      >
        {{ chapter.title }}
      </button>
    </nav>
  </header>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import { useBackButton } from '~/composables/ui/useBackButton';
import { GRIMOIRE_CHAPTERS } from '~/features/projects/composables/useGrimoireBook';

const props = defineProps<{
  title: string;
  current: number;
  /** última etapa que já pode ser aberta (ao criar, as outras esperam o que falta) */
  unlocked: number;
  /** com índice: o que vai sob o título, no lugar de "Etapa N de 11" e da fita */
  sub?: string;
  backLabel?: string;
  /** a etapa com dois assuntos: os nomes deles e qual está à vista */
  halves?: readonly string[] | null;
  half?: number;
}>();
const emit = defineEmits<{ close: []; go: [index: number]; half: [index: number] }>();
const total = GRIMOIRE_CHAPTERS.length;
const ribbon = ref<HTMLElement | null>(null);

useBackButton(() => emit('close'));

/** a etapa atual fica no meio da fita */
async function center() {
  await nextTick();
  const el = ribbon.value;
  const chip = el?.querySelector<HTMLElement>('.is-active');
  if (el && chip) el.scrollTo?.({ left: chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2 });
}
onMounted(center);
watch(() => props.current, center);
</script>

<style scoped>
.book-head {
  position: relative;
  z-index: 2;
  flex: none;
  width: 100%;
  padding-top: env(safe-area-inset-top, 0px);
  background:
    linear-gradient(#24160e99, #24160ef2),
    url(/imagens/phone/library.webp) center / cover;
  font-family: var(--font-guild-body);
}

.book-head-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  min-height: 54px;
  padding: 2px 14px 2px 4px;
}

.book-back {
  width: 44px;
  height: 48px;
  color: #ffe9bd;
  font-size: 2rem;
  line-height: 1;
}

.book-title {
  min-width: 0;
}

.book-name {
  overflow: hidden;
  color: #ffe9bd;
  font: 400 1.3rem/1.15 var(--font-guild-title);
  text-overflow: ellipsis;
  text-shadow: 0 2px 5px #000;
  white-space: nowrap;
}

.book-step {
  color: #f1dcb4;
  font-size: 0.82rem;
  text-shadow: 0 2px 5px #000;
}

.book-halves {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin: 2px 14px 10px;
  padding: 4px;
  border: 1.5px solid #8a6340;
  border-radius: 10px;
  background: #24160ecc;
}

.book-half {
  min-height: 40px;
  border-radius: 7px;
  color: #f3e6cc;
  font: 500 0.9rem var(--font-guild-body);
}

.book-half[aria-selected='true'] {
  background: #6b1a10;
  color: #ffeccd;
  box-shadow: inset 0 0 0 1.5px #ffd98a;
}

.book-steps {
  position: relative;
  padding: 2px 14px 10px;
}

.book-chip {
  border-color: #8a6340;
  background: #24160eb3;
  color: #f3e6cc;
}

.book-chip.is-active {
  border-color: #ffd98a;
  background: #6b1a10;
  color: #ffeccd;
}

.book-chip:disabled {
  opacity: 0.45;
}

@media (max-height: 500px) {
  .book-head-row {
    min-height: 44px;
  }

  .book-steps {
    padding-bottom: 6px;
  }
}
</style>
