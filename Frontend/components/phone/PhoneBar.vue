<!--
  A barra de baixo do celular: as três salas mais usadas, o Foco no meio e o "Mais" com o resto. Fica no lugar dos
  botões que flutuavam por cima das salas. No computador quem navega é a GuildRoomNav.
-->
<template>
  <div v-if="here" class="phone-nav">
    <Transition name="more">
      <div v-if="moreOpen" class="more-scrim" @click.self="moreOpen = false">
        <div id="phone-more" class="more-sheet" role="dialog" aria-label="Mais">
          <div class="more-grid">
            <component
              :is="item.to ? NuxtLink : 'button'"
              v-for="item in moreItems"
              :key="item.label"
              :to="item.to"
              :type="item.to ? undefined : 'button'"
              class="more-tile"
              :class="{ 'is-current': item.to === here }"
              :aria-current="item.to === here ? 'page' : undefined"
              @click="onMore(item)"
            >
              <span class="more-icon" aria-hidden="true">{{ item.icon }}</span>
              {{ item.label }}
              <span v-if="item.badge" class="nav-badge">{{ item.badge }}</span>
            </component>
          </div>
          <div class="more-switches">
            <button type="button" class="more-sound" :aria-pressed="!isMuted" @click="toggleMute">
              <span aria-hidden="true">{{ isMuted ? '🔇' : '🔊' }}</span>
              {{ isMuted ? 'Sons desligados' : 'Sons ligados' }}
            </button>
            <button
              v-if="canVibrate()"
              type="button"
              class="more-sound"
              :aria-pressed="vibrationOn"
              @click="toggleVibration"
            >
              <span aria-hidden="true">{{ vibrationOn ? '📳' : '📴' }}</span>
              {{ vibrationOn ? 'Vibração ligada' : 'Vibração desligada' }}
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <nav class="phone-bar" aria-label="Salas da guilda">
      <NuxtLink
        v-for="link in LEFT"
        :key="link.to"
        :to="link.to"
        class="bar-item"
        :class="{ 'is-current': link.to === here }"
        :aria-current="link.to === here ? 'page' : undefined"
        @click="moreOpen = false"
      >
        <span class="bar-icon" aria-hidden="true">{{ link.icon }}</span>
        <span>{{ link.label }}</span>
      </NuxtLink>

      <button
        type="button"
        class="bar-item bar-focus"
        :class="{ 'is-running': isRunning }"
        :aria-expanded="focusPanel.isOpen.value"
        @click="onFocus"
      >
        <span class="bar-icon" aria-hidden="true">⏳</span>
        <span>{{ isIdle ? 'Foco' : display }}</span>
      </button>

      <NuxtLink
        to="/calendar"
        class="bar-item"
        :class="{ 'is-current': here === '/calendar' }"
        :aria-current="here === '/calendar' ? 'page' : undefined"
        @click="moreOpen = false"
      >
        <span class="bar-icon" aria-hidden="true">🗺️</span>
        <span>Agenda</span>
      </NuxtLink>

      <button
        type="button"
        class="bar-item"
        :class="{ 'is-current': moreOpen || inMore }"
        :aria-expanded="moreOpen"
        aria-controls="phone-more"
        :aria-label="alerts ? `Mais, ${alerts} alertas não lidos` : undefined"
        @click="onToggleMore"
      >
        <span class="bar-icon" aria-hidden="true">☰</span>
        <span>Mais</span>
        <span v-if="alerts" class="nav-badge" aria-hidden="true">{{ alerts }}</span>
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, resolveComponent, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { useFocusPanel } from '~/composables/ui/useFocusPanel';
import { guildPathOf } from '~/composables/ui/useRoomNav';
import { canVibrate, toggleVibration, vibrationOn } from '~/composables/ui/useHaptics';
import { openSearch } from '~/composables/ui/useSearchPalette';
import { openSettings } from '~/composables/ui/useSettingsDialog';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import { useBrainDump } from '~/composables/useBrainDump';
import { useGameOn } from '~/composables/useGameSwitch';
import { newNote } from '~/composables/useNotes';
import { usePomodoro } from '~/composables/usePomodoro';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';

interface MoreItem {
  icon: string;
  label: string;
  to?: string;
  run?: () => void;
  badge?: number;
}

const NuxtLink = resolveComponent('NuxtLink');
const LEFT = [
  { to: '/', icon: '🏛️', label: 'Saguão' },
  { to: '/tasks', icon: '📜', label: 'Mural' },
] as const;

const route = useRoute();
const here = computed(() => guildPathOf(route.path));
const { isMuted, toggleMute } = useGuildAudio();
const { isIdle, isRunning, display } = usePomodoro();
const focusPanel = useFocusPanel();
const brainDump = useBrainDump();
const gameOn = useGameOn();
const player = usePlayerStore();
const alertsStore = useAlertsStore();
const alerts = computed(() => alertsStore.unreadCount);

const moreItems = computed<MoreItem[]>(() => [
  { icon: '🔎', label: 'Buscar', run: openSearch },
  ...(brainDump.isEnabled.value
    ? [{ icon: '🧠', label: 'Descarga', run: () => brainDump.toggleOpen(true) }]
    : []),
  { icon: '🗒️', label: 'Nova nota', run: newNote },
  { icon: '⏳', label: 'Meu dia', to: '/day' },
  { icon: '📚', label: 'Projetos', to: '/projects' },
  { icon: '📖', label: 'Crônicas', to: '/chronicles' },
  { icon: '⚗️', label: 'Evolução', to: '/evolution' },
  ...(gameOn.value ? [{ icon: '🍺', label: 'Taverna', to: '/shop' }] : []),
  {
    icon: '🛡️',
    label: gameOn.value ? 'Herói' : 'Como estou',
    run: () => player.openSheet(),
    badge: alerts.value,
  },
  { icon: '📝', label: 'Revisão', run: openWeeklyReview },
  { icon: '⚙️', label: 'Ajustes', run: openSettings },
]);
const inMore = computed(() => moreItems.value.some((item) => item.to && item.to === here.value));

const moreOpen = ref(false);
watch(
  () => route.path,
  () => {
    moreOpen.value = false;
    focusPanel.isOpen.value = false;
  },
);

function onMore(item: MoreItem) {
  moreOpen.value = false;
  item.run?.();
}
function onToggleMore() {
  focusPanel.isOpen.value = false;
  moreOpen.value = !moreOpen.value;
}
function onFocus() {
  moreOpen.value = false;
  focusPanel.isOpen.value = !focusPanel.isOpen.value;
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || !moreOpen.value) return;
  event.preventDefault();
  moreOpen.value = false;
}
onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<style scoped>
.phone-bar {
  position: fixed;
  inset: auto 0 0;
  z-index: 900;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  box-sizing: border-box;
  height: var(--phone-bar);
  padding: 0 max(4px, calc(50% - 360px)) env(safe-area-inset-bottom, 0px);
  border-top: 2px solid #6d4a30;
  background: linear-gradient(#4a2f1e, #2b1a10);
  color: #e8d3ae;
  font: 500 0.75rem/1.2 var(--font-guild-body);
}

.bar-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
}

.bar-item.is-current {
  color: #ffd98a;
  font-weight: 600;
  box-shadow: inset 0 3px #ffd98a;
}

.bar-item:focus-visible,
.more-tile:focus-visible,
.more-sound:focus-visible {
  outline: 2px solid #ffd98a;
  outline-offset: -4px;
  border-radius: 10px;
}

.bar-icon {
  font-size: 1.3rem;
  line-height: 1.1;
}

.bar-focus .bar-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  margin-top: -20px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #d9483c, #8e1408);
  box-shadow:
    0 0 0 3px #2b1a10,
    0 3px 8px #000;
}

.bar-focus.is-running .bar-icon {
  box-shadow:
    0 0 0 3px #ffd98a,
    0 3px 8px #000;
}

.bar-focus.is-running {
  color: #ffd98a;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.nav-badge {
  position: absolute;
  top: 6px;
  right: calc(50% - 24px);
  min-width: 18px;
  padding: 0 4px;
  border-radius: 9px;
  background: #a52828;
  color: #fff6da;
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 18px;
  text-align: center;
}

.more-scrim {
  position: fixed;
  inset: 0 0 var(--phone-bar);
  z-index: 890;
  display: flex;
  align-items: flex-end;
  background: #000000a6;
}

.more-sheet {
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  max-height: 100%;
  margin: 0 auto;
  padding: 16px;
  overflow-y: auto;
  border-top: 2px solid #6d4a30;
  border-radius: 18px 18px 0 0;
  background: #33200f;
  color: #f3e6cc;
}

.more-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.more-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 74px;
  border: 1px solid #6d4a30;
  border-radius: 8px;
  background: #ffffff0d;
  color: inherit;
  font: 500 0.85rem/1.25 var(--font-guild-body);
  text-decoration: none;
}

.more-tile.is-current {
  border-color: #ffd98a;
  color: #ffd98a;
}

.more-icon {
  font-size: 1.5rem;
  line-height: 1.1;
}

.more-switches {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.more-sound {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  color: #dcc6a0;
  font: 500 0.85rem var(--font-guild-body);
}

.more-enter-active,
.more-leave-active {
  transition: opacity 0.16s ease;
}

.more-enter-from,
.more-leave-to {
  opacity: 0;
}

/* celular deitado: a barra fica baixa, com o nome ao lado do desenho */
@media (max-height: 500px) {
  .bar-item {
    flex-direction: row;
    gap: 6px;
  }

  .bar-item .nav-badge {
    top: 2px;
    right: auto;
    left: calc(50% - 22px);
  }

  .bar-focus .bar-icon {
    width: 38px;
    height: 38px;
    margin-top: -6px;
  }

  .more-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }

  .more-tile {
    min-height: 60px;
  }
}
</style>
