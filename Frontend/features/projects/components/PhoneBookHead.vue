<!--
  Topo do livro no celular: voltar, o título e a linha de baixo. Ao criar um projeto, traz também a fita das etapas,
  que desliza de lado; num projeto que já existe, quem leva às etapas é o índice (PhoneBookIndex).
-->
<template>
  <header class="book-head" :class="{ 'is-page': page }">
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
        <span v-if="page" class="book-dots" aria-hidden="true">
          <i v-for="n in total" :key="n" :class="{ on: n - 1 === current }" />
        </span>
      </div>
      <span
        v-if="page?.tome"
        class="book-tome"
        :style="{ '--leather': page.tome.color }"
        aria-hidden="true"
      >
        <b>{{ page.tome.initial }}</b>
        <i v-if="page.tome.seal" :class="`is-${page.tome.seal.tone}`">{{ page.tome.seal.value }}</i>
      </span>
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
import type { BookTome } from '~/features/projects/composables/useProjectList';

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
  /** lendo uma etapa de um projeto que existe: o topo mostra a sala, a posição e o tomo (nulo ao editar) */
  page?: { tome: BookTome | null } | null;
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

/* ---------- uma etapa aberta: a sala aparece, o nome numa placa e o tomo ao lado ---------- */
.book-head.is-page {
  background:
    linear-gradient(#24160e22, #24160e77),
    url(/imagens/phone/library.webp) center 35% / cover;
}

.is-page .book-head-row {
  grid-template-columns: 44px minmax(0, 1fr) 44px;
  align-items: end;
  min-height: 92px;
  padding: 8px 10px 9px;
}

.is-page .book-back {
  width: 40px;
  height: 40px;
  border: 1.5px solid #c99748;
  border-radius: 50%;
  background: #2c170ad9;
  box-shadow: 0 3px 6px #000a;
  font-size: 1.6rem;
}

.is-page .book-title {
  justify-self: center;
  max-width: 100%;
  padding: 5px 16px 6px;
  border: 1.5px solid #c99748;
  border-radius: 9px;
  background:
    linear-gradient(rgba(255, 220, 160, 0.12), rgba(0, 0, 0, 0.35)),
    url(/imagens/phone/plank.webp) center / 260px;
  box-shadow:
    inset 0 0 0 3px #3a1d0b,
    inset 0 0 0 4px #c9974866,
    0 6px 12px #000b;
  text-align: center;
}

.is-page .book-name {
  font-size: 1.12rem;
}

.is-page .book-step {
  overflow: hidden;
  color: #e8cfa4;
  font-size: 0.7rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.book-dots {
  display: flex;
  justify-content: center;
  gap: 5px;
  margin-top: 3px;
}

.book-dots i {
  width: 5px;
  height: 5px;
  background: #8a6340;
  transform: rotate(45deg);
}

.book-dots i.on {
  background: #ffd98a;
  box-shadow: 0 0 6px #ffd27a;
}

.book-tome {
  position: relative;
  justify-self: end;
  width: 36px;
  height: 50px;
  border-radius: 3px 6px 6px 3px;
  background: linear-gradient(90deg, #0007 0 6px, transparent 6px), var(--leather);
  box-shadow:
    inset 0 0 0 1px #e5b65c88,
    0 4px 8px #000b;
}

.book-tome b {
  position: absolute;
  top: 9px;
  left: 11px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffe7ad, #c08a34 65%, #6d4512);
  color: #3a1e08;
  font: 400 0.7rem/18px var(--font-guild-title);
  text-align: center;
}

/* o selo com os dias que faltam (ou de atraso, em vermelho) */
.book-tome i {
  position: absolute;
  right: -6px;
  bottom: -6px;
  min-width: 25px;
  height: 25px;
  border-radius: 999px;
  background: radial-gradient(circle at 38% 32%, #4f8a62, #27573a 60%, #163523);
  box-shadow:
    0 0 0 1.5px #e8b56a99,
    0 2px 4px #000a;
  color: #ffe9bd;
  font: normal 400 0.62rem/25px var(--font-guild-title);
  text-align: center;
}

.book-tome i.is-soon {
  background: radial-gradient(circle at 38% 32%, #c08a2c, #8a5a12 60%, #5a3808);
}

.book-tome i.is-late {
  background: radial-gradient(circle at 38% 32%, #c4503a, #86251a 60%, #5a140d);
}

/* a viga com os pregos de latão */
.book-head.is-page::after {
  content: '';
  display: block;
  height: 12px;
  border-top: 1.5px solid #c99748;
  border-bottom: 2px solid #120804;
  background:
    radial-gradient(circle, #ffe7ad 0, #9a6a24 2.4px, #4a2c0c 3.4px, transparent 4px) 0 50% / 16.66% 100%,
    linear-gradient(#5c371d, #221108);
}

.is-page .book-halves {
  margin: 0 12px 6px;
  border-color: #c99748;
  background:
    linear-gradient(rgba(255, 220, 160, 0.12), rgba(0, 0, 0, 0.35)),
    url(/imagens/phone/plank.webp) center / 260px;
  box-shadow: inset 0 0 0 2px #2a1407;
}

.is-page .book-half[aria-selected='true'] {
  background: linear-gradient(#9a3524, #631b11);
  box-shadow: inset 0 0 0 1px #e5b65c;
}

@media (max-height: 780px) {
  .is-page .book-head-row {
    min-height: 70px;
  }
}

@media (max-height: 500px) {
  .is-page .book-head-row {
    min-height: 46px;
  }

  .book-dots {
    display: none;
  }
}
</style>
