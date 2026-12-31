<!--
  As trilhas como tomos na estante. No computador o desenho cobre a sala inteira (coordenadas da arte); no celular é
  uma prateleira só, que desliza para o lado quando há mais livros do que cabem.
-->
<template>
  <div class="academy-shelf" :class="{ 'is-strip': strip }">
    <svg
      :viewBox="strip ? `0 0 ${stripWidth} ${STRIP_HEIGHT}` : '0 0 2000 1125'"
      :style="strip ? { width: `${stripWidth}px`, height: `${STRIP_HEIGHT}px` } : undefined"
      role="group"
      aria-label="Suas trilhas de estudo"
    >
      <defs>
        <linearGradient id="ab-volume" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#000" stop-opacity="0.42" />
          <stop offset="0.3" stop-color="#ffcf98" stop-opacity="0.16" />
          <stop offset="0.55" stop-color="#000" stop-opacity="0" />
          <stop offset="1" stop-color="#000" stop-opacity="0.48" />
        </linearGradient>
        <linearGradient id="ab-light" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#1c0700" stop-opacity="0.45" />
          <stop offset="0.35" stop-color="#1c0700" stop-opacity="0.06" />
          <stop offset="0.75" stop-color="#ff9d55" stop-opacity="0.08" />
          <stop offset="1" stop-color="#1c0700" stop-opacity="0.25" />
        </linearGradient>
      </defs>

      <template v-if="!strip">
        <AcademyBook
          v-for="(f, i) in ROOM_FILLERS"
          :key="`f${i}`"
          :place="f.slot"
          :color="f.color"
          :lean="f.lean"
        />
        <g v-for="(stack, s) in ROOM_STACKS" :key="`s${s}`">
          <g v-for="(book, i) in stack" :key="i">
            <rect
              class="as-lying"
              :x="book.x"
              :y="book.y - 13"
              :width="book.w"
              height="13"
              :fill="book.color"
            />
            <rect class="as-pages" :x="book.x + book.w - 9" :y="book.y - 10" width="9" height="8" />
          </g>
        </g>
      </template>

      <g
        v-for="item in books"
        :key="item.track.id"
        class="academy-track-item"
        :class="{ 'is-active': item.track.id === activeId }"
        role="button"
        tabindex="0"
        :aria-pressed="item.track.id === activeId"
        :aria-label="item.label"
        @click="$emit('select', item.track.id)"
        @keydown.enter.prevent="$emit('select', item.track.id)"
        @keydown.space.prevent="$emit('select', item.track.id)"
      >
        <title>{{ item.label }}</title>
        <AcademyBook
          :place="item.slot"
          :color="item.color"
          :title="item.spine"
          :active="item.track.id === activeId"
        />
      </g>
    </svg>

    <nav v-if="!strip && pages > 1" class="as-pager" aria-label="Páginas da estante">
      <button
        type="button"
        :disabled="page === 0"
        aria-label="Página anterior da estante"
        @click="page -= 1"
      >
        ◀
      </button>
      <span aria-live="polite">{{ page + 1 }} / {{ pages }}</span>
      <button
        type="button"
        :disabled="page >= pages - 1"
        aria-label="Próxima página da estante"
        @click="page += 1"
      >
        ▶
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { StudyTrack } from '../academy.types';
import AcademyBook from './AcademyBook.vue';
import {
  ROOM_FILLERS,
  ROOM_SLOTS,
  ROOM_STACKS,
  phoneSlots,
  spineTitle,
  trackColor,
} from './academyBooks';

const STRIP_HEIGHT = 124;

const props = withDefaults(
  defineProps<{
    tracks: StudyTrack[];
    activeId: string | null;
    dueCounts: Record<string, number>;
    strip?: boolean;
  }>(),
  { strip: false },
);

defineEmits<{ select: [id: string] }>();

/** Em janelas mais estreitas que 17:10 a estante da esquerda fica fora de vista: só a inteira recebe trilhas. */
const WIDE_ROOM = 1.7;
const RIGHT_CASE_SLOTS = 5;
const perPage = ref(ROOM_SLOTS.length);
function fit() {
  const wide = window.innerWidth / window.innerHeight >= WIDE_ROOM;
  perPage.value = wide ? ROOM_SLOTS.length : RIGHT_CASE_SLOTS;
}
onMounted(() => {
  fit();
  window.addEventListener('resize', fit);
});
onBeforeUnmount(() => window.removeEventListener('resize', fit));

const page = ref(0);
const pages = computed(() => Math.max(1, Math.ceil(props.tracks.length / perPage.value)));
watch(pages, (total) => {
  if (page.value > total - 1) page.value = total - 1;
});

const visible = computed(() =>
  props.strip
    ? props.tracks
    : props.tracks.slice(page.value * perPage.value, (page.value + 1) * perPage.value),
);

const slots = computed(() =>
  props.strip ? phoneSlots(visible.value.length, STRIP_HEIGHT - 4, 104) : ROOM_SLOTS,
);

const stripWidth = computed(() => {
  const last = slots.value[slots.value.length - 1];
  return last ? Math.ceil(last.x + last.w + 20) : 40;
});

const books = computed(() =>
  visible.value.map((track, i) => {
    const due = props.dueCounts[track.id] ?? 0;
    const modules = `${track.summary.completedModules}/${track.summary.totalModules} módulos`;
    return {
      track,
      slot: slots.value[i]!,
      color: trackColor(track.id),
      spine: spineTitle(track.title),
      label: `${track.title}, ${modules}${due ? `, ${due} para revisar` : ''}`,
    };
  }),
);
</script>

<style scoped>
.academy-shelf {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.academy-shelf svg {
  display: block;
  width: 100%;
  height: 100%;
}
.academy-track-item {
  cursor: pointer;
  pointer-events: auto;
  outline: none;
}
.academy-track-item:hover :deep(.academy-book),
.academy-track-item:focus-visible :deep(.academy-book) {
  transform: translateY(-4px);
}
.academy-track-item:focus-visible :deep(.ab-ink) {
  stroke: #ffe9a8;
}
.academy-track-item.is-active {
  filter: drop-shadow(0 0 6px rgb(255 205 100 / 75%));
}
.as-lying {
  stroke: #2a1109;
  stroke-width: 2;
}
.as-pages {
  fill: #c9a877;
  stroke: #2a1109;
  stroke-width: 1.2;
}
.as-pager {
  position: absolute;
  left: calc(var(--u) * 455);
  top: calc(var(--u) * 905);
  display: flex;
  align-items: center;
  gap: 6px;
  color: #ffeac0;
  font:
    700 12px Georgia,
    serif;
  pointer-events: auto;
}
.as-pager button {
  border: 2px solid #2a1109;
  border-radius: 5px;
  background: #e2b65a;
  color: #2a1109;
  cursor: pointer;
}
.academy-shelf.is-strip {
  position: static;
  overflow-x: auto;
  scrollbar-width: none;
  pointer-events: auto;
}
.academy-shelf.is-strip::-webkit-scrollbar {
  display: none;
}
.academy-shelf.is-strip svg {
  max-width: none;
}
</style>
