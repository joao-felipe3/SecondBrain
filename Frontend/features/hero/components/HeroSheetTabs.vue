<!--
  As abas da ficha do herói, cada uma com uma pergunta: como estou hoje, como andam os vitais, o que já fiz, o que o herói
  usa e o que pede atenção. A aba aberta mora na loja do jogador (`sheetTab`), então qualquer peça da ficha troca de aba.
-->
<template>
  <div ref="body" class="sheet-body">
    <div class="tab-line">
      <div class="sheet-tabs" role="tablist" aria-label="Seções da ficha" @keydown="onTabKey">
        <button
          v-for="t in tabs"
          :id="`hero-tab-${t.id}`"
          :key="t.id"
          type="button"
          role="tab"
          class="sheet-tab"
          :class="{ 'is-active': tab === t.id }"
          :aria-selected="tab === t.id"
          :aria-controls="`hero-panel-${t.id}`"
          :tabindex="tab === t.id ? 0 : -1"
          @click="open(t.id)"
        >
          <span class="tab-label" :data-label="t.label">{{ t.label }}</span>
          <span
            v-if="t.id === 'alertas' && alertsStore.unreadCount"
            class="tab-count"
            :aria-label="`${alertsStore.unreadCount} não lidos`"
            >{{ alertsStore.unreadCount }}</span
          >
        </button>
      </div>
      <div v-if="count > 1" class="pager" role="group" aria-label="Páginas desta aba">
        <button type="button" aria-label="Página anterior" :disabled="!page" @click="turn(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12L15 20" /></svg>
        </button>
        <span role="status" :aria-label="`Página ${page + 1} de ${count}`">
          {{ page + 1 }} de {{ count }}
        </span>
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

    <div ref="frame" class="tab-frame" :style="{ '--page': page }" @focusin="follow" @wheel="roll">
      <div class="tab-pages">
        <!-- só a aba aberta existe, menos Hoje: uma pergunta respondida pela metade não se perde ao trocar de aba -->
        <div
          v-for="t in tabs"
          v-show="tab === t.id"
          :id="`hero-panel-${t.id}`"
          :key="t.id"
          class="sheet-panel"
          role="tabpanel"
          :aria-labelledby="`hero-tab-${t.id}`"
        >
          <HeroTodayPanel v-if="t.id === 'hoje'" />
          <template v-else-if="tab === t.id">
            <template v-if="t.id === 'vitais'">
              <HeroVitalsPanel v-model:vital="vital" />
              <HeroBodySection />
            </template>
            <template v-else-if="t.id === 'jornada'">
              <HeroAchievements />
              <HeroLedger />
            </template>
            <template v-else-if="t.id === 'heroi'">
              <HeroClassSelector />
              <HeroInventory @open-loot="emit('open-loot')" />
              <HeroSkillTree />
            </template>
            <template v-else-if="t.id === 'corpo'">
              <EnergyWeek />
              <HeroBodySection />
            </template>
            <HeroAlertsPanel v-else @navigate="player.closeSheet()" />
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import EnergyWeek from '~/features/hero/components/EnergyWeek.vue';
import HeroAchievements from '~/features/hero/components/HeroAchievements.vue';
import HeroAlertsPanel from '~/features/hero/components/HeroAlertsPanel.vue';
import HeroBodySection from '~/features/hero/components/HeroBodySection.vue';
import HeroClassSelector from '~/features/hero/components/HeroClassSelector.vue';
import HeroInventory from '~/features/hero/components/HeroInventory.vue';
import HeroLedger from '~/features/hero/components/HeroLedger.vue';
import HeroSkillTree from '~/features/hero/components/HeroSkillTree.vue';
import HeroTodayPanel from '~/features/hero/components/HeroTodayPanel.vue';
import HeroVitalsPanel from '~/features/hero/components/HeroVitalsPanel.vue';
import { useColumnPages } from '~/composables/ui/useColumnPages';
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useGameOn } from '~/composables/useGameSwitch';
import type { VitalId } from '~/composables/utils/vitals';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore, type SheetTab } from '~/stores/player';

const vital = defineModel<VitalId | null>('vital', { default: null });
const emit = defineEmits<{ 'open-loot': [] }>();

const TABS: { id: SheetTab; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'vitais', label: 'Vitais' },
  { id: 'jornada', label: 'Jornada' },
  { id: 'heroi', label: 'Herói' },
  { id: 'alertas', label: 'Alertas' },
];
/** O que não é do jogo: o check-in, o corpo e os avisos. */
const SIMPLE_TABS: typeof TABS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'corpo', label: 'Corpo' },
  { id: 'alertas', label: 'Alertas' },
];

const player = usePlayerStore();
const alertsStore = useAlertsStore();
const gameOn = useGameOn();
const tabs = computed(() => (gameOn.value ? TABS : SIMPLE_TABS));
const tab = computed<SheetTab>(() =>
  tabs.value.some(({ id }) => id === player.sheetTab) ? player.sheetTab : 'hoje',
);
const open = (id: SheetTab) => player.openSheet(id);

/** Setas, Home e End trocam de aba, como num tablist. */
function onTabKey(event: KeyboardEvent) {
  const list = tabs.value;
  const i = list.findIndex((t) => t.id === tab.value);
  let to = i;
  if (event.key === 'ArrowRight') to = (i + 1) % list.length;
  else if (event.key === 'ArrowLeft') to = (i - 1 + list.length) % list.length;
  else if (event.key === 'Home') to = 0;
  else if (event.key === 'End') to = list.length - 1;
  else return;
  event.preventDefault();
  open(list[to]!.id);
  document.getElementById(`hero-tab-${list[to]!.id}`)?.focus();
}

const body = ref<HTMLElement | null>(null);
const frame = ref<HTMLElement | null>(null);
const { page, count, turn, measure, follow, roll } = useColumnPages(frame);
watch(tab, async () => {
  page.value = 0;
  await nextTick();
  measure();
  // no celular a ficha rola inteira: quem já passou da linha de abas começa a nova pelo alto
  if (isPhoneLayout() && (body.value?.getBoundingClientRect().top ?? 0) < 0)
    body.value?.scrollIntoView({ block: 'start', behavior: 'instant' });
});
</script>

<style scoped>
.sheet-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

/* a engrenagem e o fechar da ficha ocupam o canto direito desta linha */
.tab-line {
  display: flex;
  flex: none;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  height: 2.5rem;
  margin-bottom: 1.1rem;
  padding-right: 5.6rem;
  border-bottom: 1px solid var(--line);
}

.sheet-tabs {
  display: flex;
  gap: 0.35rem;
  height: 100%;
}

.sheet-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin-bottom: -1px;
  padding: 0 0.75rem;
  font: inherit;
  font-size: 0.98rem;
  color: var(--ink-soft);
  background: none;
  border: 0;
  border-bottom: 3px solid transparent;
  border-radius: 6px 6px 0 0;
  cursor: pointer;
}

.sheet-tab:hover {
  background: var(--slip);
}

.sheet-tab:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: -2px;
}

.sheet-tab.is-active {
  font-weight: 600;
  color: var(--ink);
  border-bottom-color: #8e1408;
}

/* guarda o lugar do nome em negrito: abrir uma aba não empurra as vizinhas */
.tab-label {
  display: inline-grid;
}

.tab-label::after {
  content: attr(data-label);
  height: 0;
  font-weight: 600;
  visibility: hidden;
}

.tab-count {
  min-width: 1.15rem;
  padding: 0 0.3rem;
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.15rem;
  text-align: center;
  color: #fff6da;
  background: #8e1408;
  border-radius: 999px;
}

.pager {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  align-self: center;
  font-size: 0.85rem;
  white-space: nowrap;
  color: var(--ink-soft);
}

.pager button {
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  padding: 0;
  color: var(--ink);
  background: var(--slip);
  border: 1px solid rgba(92, 58, 30, 0.5);
  border-radius: 50%;
  cursor: pointer;
}

.pager button:hover:enabled {
  background: hsl(45, 90%, 88%);
}

.pager button:disabled {
  opacity: 0.4;
  cursor: default;
}

.pager button:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: 2px;
}

.pager svg {
  width: 0.9rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* `clip`, e não `hidden`: nem o foco do teclado desloca a folha por conta própria. A margem é para o contorno do foco */
.tab-frame {
  flex: 1;
  min-height: 0;
  overflow: clip;
  overflow-clip-margin: 5px;
}

/* uma coluna por página; a seguinte fica à direita, fora da folha */
.tab-pages {
  height: 100%;
  columns: 1;
  column-gap: 40px;
  column-fill: auto;
  translate: calc(var(--page) * (-100% - 40px));
  transition: translate 0.35s ease;
}

.sheet-panel > :deep(* + *) {
  margin-top: 1.2rem;
}

/* janela estreita: o nome das abas cede lugar às páginas */
@media (max-width: 1100px) {
  .sheet-tab {
    padding: 0 0.5rem;
  }
}

html.is-phone .tab-line {
  position: sticky;
  top: calc(-14px - env(safe-area-inset-top, 0px));
  z-index: 3;
  height: auto;
  margin: 0 -16px 16px;
  padding: calc(4px + env(safe-area-inset-top, 0px)) 8px 0;
  background: #f8ebcb;
}

html.is-phone .sheet-tabs {
  flex: 1;
  gap: 0;
}

html.is-phone .sheet-tab {
  flex: 1 1 auto;
  justify-content: center;
  padding: 0 4px;
  font-size: 0.94rem;
}

html.is-phone .tab-frame {
  overflow: visible;
}

html.is-phone .tab-pages {
  height: auto;
  columns: auto;
  translate: none;
}

html.is-phone .sheet-panel > :deep(* + *) {
  margin-top: 1.6rem;
}

@media (prefers-reduced-motion: reduce) {
  .tab-pages {
    transition: none;
  }
}
</style>
