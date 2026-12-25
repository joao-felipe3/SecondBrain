<!--
  O Salão de Crônicas no computador (ADR-038): "O que aconteceu?" em duas folhas pregadas no quadro, sem rolagem. O
  Bardo e o Mestre abrem a folha deles no lugar da segunda; com o jogo desligado, eles não estão na sala. No celular é
  a `PhoneChronicles.vue`.
-->
<template>
  <main class="room" @keydown.esc="close">
    <div class="stage" :class="{ 'is-single': single && !guest, 'has-guest': guest }">
      <ChroniclesFlames />
      <template v-if="game">
        <ChroniclesLife :mouth="bard.mouth.value" :singing="bard.singing.value" />
        <button
          v-for="person in GUESTS"
          :key="person.id"
          :ref="(el) => (openers[person.id] = el as HTMLElement | null)"
          type="button"
          class="who"
          :class="`is-${person.id}`"
          :aria-expanded="guest === person.id"
          @click="toggle(person.id)"
        >
          <span>{{ person.label }}</span>
        </button>
      </template>

      <h1><span>Salão de</span> <span>Crônicas</span></h1>

      <div class="paper is-left" />
      <div class="paper is-right" :class="{ 'is-scroll': guest === 'bard' }" />

      <section
        ref="frame"
        class="frame"
        :style="{ '--page': page }"
        aria-label="Linha do tempo"
        @focusin="follow"
        @wheel="roll"
      >
        <div class="flow">
          <TimelineDays
            :days="days"
            :state="state"
            :older="older"
            :has-older="hasOlder"
            :empty="emptyText(filter, game)"
            @retry="load"
            @older="loadOlder"
          />
        </div>
      </section>

      <template v-if="game">
        <!-- `v-show`: fechar a folha no meio da conversa não apaga o que já foi escrito -->
        <MentorSheet v-if="met" v-show="guest === 'mentor'" @recorded="load" />
        <section
          v-if="guest === 'bard'"
          class="sheet sheet--scroll sheet--bard"
          aria-label="Crônica do Bardo"
        >
          <h2>O Bardo</h2>
          <BardVerse :bard="bard" />
        </section>
        <button v-if="guest" ref="closer" type="button" class="close" @click="close">Fechar</button>
      </template>

      <div class="shelf">
        <div class="filters" role="group" aria-label="O que mostrar">
          <button
            v-for="item in TIMELINE_FILTERS"
            :key="item.id"
            type="button"
            :aria-pressed="filter === item.id"
            @click="filter = item.id"
          >
            {{ item.label }}
          </button>
        </div>
        <div v-if="count > 1" class="pager" role="group" aria-label="Páginas da linha do tempo">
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
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useColumnPages } from '~/composables/ui/useColumnPages';
import BardVerse from '~/features/chronicles/components/BardVerse.vue';
import ChroniclesFlames from '~/features/chronicles/components/ChroniclesFlames.vue';
import ChroniclesLife from '~/features/chronicles/components/ChroniclesLife.vue';
import MentorSheet from '~/features/chronicles/components/MentorSheet.vue';
import TimelineDays from '~/features/chronicles/components/TimelineDays.vue';
import { useChronicles } from '~/features/chronicles/composables/useChronicles';
import { useGameSwitch } from '~/features/chronicles/composables/useGameSwitch';
import { TIMELINE_FILTERS, emptyText, useTimeline } from '~/features/chronicles/composables/useTimeline';

const GUESTS = [
  { id: 'bard', label: 'Ouvir o Bardo' },
  { id: 'mentor', label: 'Falar com o Mestre' },
] as const;
type Guest = (typeof GUESTS)[number]['id'];

const { filter, days, hasOlder, state, older, load, loadOlder } = useTimeline();
// a crônica nova do Bardo entra na linha do tempo
const bard = useChronicles({ onComposed: load });
const { game } = useGameSwitch();

const frame = ref<HTMLElement | null>(null);
const { page, count, turn, measure, follow, roll } = useColumnPages(frame);
/** Poucos registros cabem numa folha só, no meio do quadro. */
const single = ref(false);

async function arrange() {
  single.value = false;
  await nextTick();
  const flow = frame.value?.firstElementChild;
  const last = flow?.lastElementChild;
  if (!flow || !last) return;
  measure();
  // a ponta de baixo do último trecho: um dia que passa para a segunda coluna começa na primeira
  const boxes = last.getClientRects();
  const end = boxes[boxes.length - 1];
  if (!end || count.value > 1) return;
  const { left, width } = flow.getBoundingClientRect();
  single.value = end.left - left < width / 2;
}
watch([days, state, hasOlder], arrange, { flush: 'post' });
watch(filter, () => {
  page.value = 0;
});
onMounted(() => {
  void document.fonts?.ready.then(arrange);
  window.addEventListener('resize', arrange);
});
onBeforeUnmount(() => window.removeEventListener('resize', arrange));

const guest = ref<Guest | null>(null);
/** O Mestre já foi chamado: a folha dele busca a semana só na primeira vez. */
const met = ref(false);
const openers: Partial<Record<Guest, HTMLElement | null>> = {};
const closer = ref<HTMLElement | null>(null);

/** Com alguém na folha da direita, cada página tem uma coluna: a leitura fica no mesmo lugar. */
watch(guest, async (now, before) => {
  if (Boolean(now) === Boolean(before)) return;
  const kept = now ? page.value * 2 : Math.floor(page.value / 2);
  await nextTick();
  measure();
  page.value = Math.min(kept, count.value - 1);
});

async function toggle(who: Guest) {
  if (guest.value === who) return close();
  if (who === 'mentor') met.value = true;
  guest.value = who;
  await nextTick();
  closer.value?.focus();
}

function close() {
  const opener = guest.value && openers[guest.value];
  guest.value = null;
  opener?.focus();
}
</script>

<style scoped src="~/features/chronicles/sheet.css"></style>
<style scoped src="~/features/chronicles/chronicles-room.css"></style>
