<!--
  A barra de baixo do celular: as três salas mais usadas, o medalhão de Foco no meio e o "Mais" categorizado.
  Fica no lugar dos botões que flutuavam por cima das salas. No computador quem navega é a GuildRoomNav.
-->
<template>
  <div v-if="here" class="phone-nav">
    <Transition name="more">
      <div v-if="moreOpen" class="more-scrim" @click.self="moreOpen = false">
        <div id="phone-more" class="more-sheet" role="dialog" aria-label="Mais">
          <div class="more-grabber" aria-hidden="true" />
          <h2 class="more-heading">Salas &amp; Ferramentas</h2>

          <section v-for="group in moreGroups" :key="group.title" class="more-group">
            <h3 class="more-group-title">{{ group.title }}</h3>
            <div class="more-grid">
              <component
                :is="item.to ? NuxtLink : 'button'"
                v-for="item in group.items"
                :key="item.label"
                :to="item.to"
                :type="item.to ? undefined : 'button'"
                class="more-tile"
                :class="{ 'is-current': item.to === here }"
                :aria-current="item.to === here ? 'page' : undefined"
                @click="onMore(item)"
              >
                <span class="more-icon" aria-hidden="true">
                  <PhoneIcon :name="item.icon" :size="22" />
                </span>
                <span class="more-label">{{ item.label }}</span>
                <span v-if="item.badge" class="nav-badge">{{ item.badge }}</span>
              </component>
            </div>
          </section>

          <div class="more-switches">
            <button type="button" class="more-sound" :aria-pressed="!isMuted" @click="toggleMute">
              <PhoneIcon :name="isMuted ? 'sound-off' : 'sound-on'" :size="18" />
              {{ isMuted ? 'Sons desligados' : 'Sons ligados' }}
            </button>
            <button
              v-if="canVibrate()"
              type="button"
              class="more-sound"
              :aria-pressed="vibrationOn"
              @click="toggleVibration"
            >
              <PhoneIcon :name="vibrationOn ? 'vibrate-on' : 'vibrate-off'" :size="18" />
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
        <span class="bar-icon" aria-hidden="true"><PhoneIcon :name="link.icon" :size="20" /></span>
        <span>{{ link.label }}</span>
      </NuxtLink>

      <button
        type="button"
        class="bar-item bar-focus"
        :class="{ 'is-running': isRunning }"
        :aria-expanded="focusPanel.isOpen.value"
        @click="onFocus"
      >
        <span class="bar-icon" aria-hidden="true">
          <PhoneIcon name="focus" :size="24" tone="light" />
        </span>
        <span>{{ isIdle ? 'Foco' : display }}</span>
      </button>

      <NuxtLink
        to="/calendar"
        class="bar-item"
        :class="{ 'is-current': here === '/calendar' }"
        :aria-current="here === '/calendar' ? 'page' : undefined"
        @click="moreOpen = false"
      >
        <span class="bar-icon" aria-hidden="true"><PhoneIcon name="calendar" :size="20" /></span>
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
        <span class="bar-icon" aria-hidden="true"><PhoneIcon name="more" :size="20" /></span>
        <span>Mais</span>
        <span v-if="alerts" class="nav-badge" aria-hidden="true">{{ alerts }}</span>
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, resolveComponent, watch } from 'vue';
import { useRoute } from 'vue-router';
import PhoneIcon, { type PhoneIconName } from '~/components/phone/PhoneIcon.vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { useFocusPanel } from '~/composables/ui/useFocusPanel';
import { guildPathOf } from '~/composables/ui/useRoomNav';
import { canVibrate, toggleVibration, vibrationOn } from '~/composables/ui/useHaptics';
import { openSearch } from '~/composables/ui/useSearchPalette';
import { openSettings } from '~/composables/ui/useSettingsDialog';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import { useBrainDump } from '~/composables/useBrainDump';
import { useGameOn } from '~/composables/useGameSwitch';
import { useMonitoring } from '~/composables/useMonitoring';
import { newNote } from '~/composables/useNotes';
import { usePomodoro } from '~/composables/usePomodoro';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';

interface MoreItem {
  icon: PhoneIconName;
  label: string;
  to?: string;
  run?: () => void;
  badge?: number;
}

const NuxtLink = resolveComponent('NuxtLink');
const LEFT = [
  { to: '/', icon: 'hall', label: 'Saguão' },
  { to: '/tasks', icon: 'mural', label: 'Mural' },
] as const;

const route = useRoute();
const here = computed(() => guildPathOf(route.path));
const { isMuted, toggleMute } = useGuildAudio();
const { isIdle, isRunning, display } = usePomodoro();
const focusPanel = useFocusPanel();
const brainDump = useBrainDump();
const gameOn = useGameOn();
const monitoring = useMonitoring();
const player = usePlayerStore();
const alertsStore = useAlertsStore();
const alerts = computed(() => alertsStore.unreadCount);

const moreGroups = computed<Array<{ title: string; items: MoreItem[] }>>(() => [
  {
    title: 'Ações rápidas',
    items: [
      { icon: 'search', label: 'Buscar', run: openSearch },
      ...(brainDump.isEnabled.value
        ? [{ icon: 'brain' as const, label: 'Descarga', run: () => brainDump.toggleOpen(true) }]
        : []),
      { icon: 'note', label: 'Nova nota', run: newNote },
    ],
  },
  {
    title: 'Salas da Guilda',
    items: [
      { icon: 'day', label: 'Meu dia', to: '/day' },
      { icon: 'projects', label: 'Projetos', to: '/projects' },
      { icon: 'chronicles', label: 'Crônicas', to: '/chronicles' },
      { icon: 'evolution', label: 'Evolução', to: '/evolution' },
      ...(gameOn.value ? [{ icon: 'shop' as const, label: 'Taverna', to: '/shop' }] : []),
    ],
  },
  {
    title: 'Personagem & Guilda',
    items: [
      {
        icon: 'hero',
        label: gameOn.value ? 'Herói' : 'Como estou',
        run: () => player.openSheet(),
        badge: alerts.value,
      },
      ...(monitoring.isEnabled.value
        ? [{ icon: 'vigil' as const, label: 'Vigília', run: () => monitoring.openDrawer() }]
        : []),
      { icon: 'review', label: 'Revisão', run: openWeeklyReview },
      { icon: 'settings', label: 'Ajustes', run: openSettings },
    ],
  },
]);
const moreItems = computed(() => moreGroups.value.flatMap((g) => g.items));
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

<style scoped src="./PhoneBar.css"></style>
