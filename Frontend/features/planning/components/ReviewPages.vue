<!--
  O passo aberto da Revisão da semana: o título e o conteúdo. No computador ele passa em páginas, sem rolagem; no celular a
  página inteira rola.
-->
<template>
  <div class="step-page">
    <header class="head">
      <h3 class="title">{{ title }}</h3>
      <div v-if="count > 1" class="pager" role="group" aria-label="Páginas deste passo">
        <button type="button" aria-label="Página anterior" :disabled="!page" @click="turn(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12L15 20" /></svg>
        </button>
        <span role="status">Página {{ page + 1 }} de {{ count }}</span>
        <button
          type="button"
          aria-label="Próxima página"
          :disabled="page === count - 1"
          @click="turn(1)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L17 12L9 20" /></svg>
        </button>
      </div>
    </header>
    <div ref="frame" class="frame" :style="{ '--page': page }" @focusin="follow" @wheel="roll">
      <div class="sheet"><slot /></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useColumnPages } from '~/composables/ui/useColumnPages';

const props = defineProps<{ title: string; step: string }>();

const frame = ref<HTMLElement | null>(null);
const { page, count, turn, follow, roll } = useColumnPages(frame);
watch(
  () => props.step,
  () => (page.value = 0),
);
</script>

<style scoped>
/* não `.page`: o livro da Biblioteca tem uma regra global com esse nome */
.step-page {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.head {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.9rem;
  min-height: 2.4rem;
  margin-bottom: 0.5rem;
}

.title {
  margin: 0;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.75rem;
  font-weight: 400;
  line-height: 1.15;
  color: var(--ink);
}

.head::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, rgba(63, 34, 10, 0.55), rgba(63, 34, 10, 0.08));
}

.pager {
  display: flex;
  order: 1;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.1rem;
  color: var(--ink-soft);
}

.pager button {
  display: grid;
  place-items: center;
  width: 2.1rem;
  height: 2.1rem;
  padding: 0;
  border: 1.5px solid rgba(63, 34, 10, 0.55);
  border-radius: 50%;
  background: #fff3d0;
  color: var(--ink);
  cursor: pointer;
}

.pager button:hover:enabled {
  background: #ffe3a3;
}

.pager button:disabled {
  opacity: 0.4;
  cursor: default;
}

.pager button:focus-visible {
  outline: 2px solid var(--seal-red);
  outline-offset: 2px;
}

.pager svg {
  width: 1rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* `clip`, e não `hidden`: nem o foco do teclado desloca a folha por conta própria */
.frame {
  flex: 1;
  min-height: 0;
  overflow: clip;
}

/* uma coluna por página; a seguinte fica à direita, fora da folha */
.sheet {
  height: 100%;
  columns: 1;
  column-gap: 40px;
  column-fill: auto;
  translate: calc(var(--page) * (-100% - 40px));
  transition: translate 0.35s ease;
}

@media (prefers-reduced-motion: reduce) {
  .sheet {
    transition: none;
  }
}

.sheet :deep(:is(li, svg, form, .wr-stats, .wr-bars, .review, .observer)) {
  break-inside: avoid;
}

.sheet :deep(:is(h4, .wr-hint)) {
  break-after: avoid;
}

html.is-phone .step-page,
html.is-phone .frame {
  display: block;
  overflow: visible;
}

html.is-phone .sheet {
  height: auto;
  columns: auto;
  translate: none;
}

html.is-phone .head {
  min-height: 0;
}

html.is-phone .head::after {
  display: none;
}

html.is-phone .title {
  font: 400 1.25rem/1.25 var(--font-guild-title);
}
</style>
