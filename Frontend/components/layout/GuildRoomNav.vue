<template>
  <!-- Barra global das salas: de qualquer sala (menos o saguão, que tem os portais) dá para ir a outra direto.
       Em telas estreitas ela também guarda as ações que no computador saem pelo teclado, e por isso vale no saguão -->
  <nav
    v-if="current && (!inHall || compact)"
    class="room-nav"
    :class="{ 'is-compact': compact, 'is-open': open, 'in-hall': inHall }"
    :aria-label="navLabel"
  >
    <!-- telas estreitas: um botão redondo com a sala atual abre a lista -->
    <button
      v-if="compact"
      type="button"
      class="room-toggle"
      :aria-expanded="open"
      :aria-label="navLabel"
      @click="open = !open"
    >
      <span aria-hidden="true">{{ open ? '✕' : inHall ? '✒️' : current.icon }}</span>
    </button>

    <div v-show="!compact || open" class="room-links">
      <template v-if="compact">
        <button
          v-for="action in quickActions"
          :key="action.label"
          type="button"
          class="quick-action"
          @click="runAction(action.run)"
        >
          <span class="room-icon" aria-hidden="true">{{ action.icon }}</span>
          <span class="room-label">{{ action.label }}</span>
        </button>
      </template>

      <NuxtLink
        v-for="(room, index) in inHall ? [] : GUILD_ROOMS"
        :key="room.id"
        :to="room.path"
        class="room-link"
        :class="{ 'is-current': room.id === current.id }"
        :aria-current="room.id === current.id ? 'page' : undefined"
        :aria-label="room.id === current.id ? `${room.label} (você está aqui)` : `Ir para ${room.label}`"
        :title="`${room.label} (Alt+${index + 1})`"
        @click="onGo(room)"
      >
        <span class="room-icon" aria-hidden="true">{{ room.icon }}</span>
        <span class="room-label">{{ room.label }}</span>
      </NuxtLink>

      <!-- o herói e o inventário, de qualquer sala (tecla C) -->
      <button
        v-if="!inHall"
        type="button"
        class="hero-link"
        :title="heroTitle"
        :aria-label="heroLabel"
        @click="player.openSheet()"
      >
        <span class="room-icon" aria-hidden="true">🛡️</span>
        <span class="room-label">Herói · Nv {{ player.level }}</span>
        <span v-if="alertsStore.unreadCount" class="hero-alerts" aria-hidden="true">{{
          alertsStore.unreadCount
        }}</span>
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { openSearch } from '~/composables/ui/useSearchPalette';
import { useBrainDump } from '~/composables/useBrainDump';
import { currentCharacter } from '~/composables/useCharacter';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';
import {
  GUILD_ROOMS,
  isDayShortcut,
  roomOf,
  roomOfShortcut,
  type GuildRoomLink,
} from '~/composables/ui/useRoomNav';

const player = usePlayerStore();
const alertsStore = useAlertsStore();
/** os alertas ficam numa aba da ficha: o botão avisa quantos ainda não foram lidos */
const alertsText = computed(() => {
  const n = alertsStore.unreadCount;
  return n ? ` · ${n} ${n === 1 ? 'alerta não lido' : 'alertas não lidos'}` : '';
});
const heroLabel = computed(
  () => `Abrir a ficha do herói, nível ${player.level} (tecla C)${alertsText.value}`,
);
const heroTitle = computed(() => {
  const c = currentCharacter.value;
  const status = c ? ` · vida ${c.hp}/${c.maxHp} · ${c.coins} moedas` : '';
  return `Herói e inventário (C): nível ${player.level}${status}${alertsText.value}`;
});

const route = useRoute();
const router = useRouter();
const { playFootstepsStoneSound } = useGuildAudio();

const current = computed(() => roomOf(route.path));
/** no saguão as salas já estão nos portais e no diário: o botão só guarda as ações */
const inHall = computed(() => current.value?.id === 'hall');
const navLabel = computed(() => (inHall.value ? 'Ações rápidas' : 'Salas e ações da guilda'));

/** no computador saem por `/` e Ctrl+Shift+B; no toque, por aqui */
const brainDump = useBrainDump();
const quickActions = computed(() => [
  { icon: '🔎', label: 'Buscar', run: openSearch },
  ...(brainDump.isEnabled.value
    ? [{ icon: '🧠', label: 'Descarga', run: () => brainDump.toggleOpen(true) }]
    : []),
]);
function runAction(run: () => void) {
  open.value = false;
  run();
}

/** telas estreitas: a barra vira um botão no canto, para não cobrir as barras de baixo das salas */
const compact = ref(false);
let narrow: MediaQueryList | null = null;
const syncCompact = () => (compact.value = narrow?.matches ?? false);
const open = ref(false);
watch(
  () => route.path,
  () => (open.value = false),
);

function onGo(room: GuildRoomLink) {
  open.value = false;
  if (room.id !== current.value?.id) playFootstepsStoneSound();
}

// Alt+1..6 vão direto a cada sala; não interfere em campos de texto (Alt sozinho não digita nada)
function onKeydown(event: KeyboardEvent) {
  // H abre o dia, de qualquer sala
  if (current.value && current.value.id !== 'day' && isDayShortcut(event)) {
    event.preventDefault();
    void router.push('/day');
    return;
  }
  const room = roomOfShortcut(event);
  if (!room || !current.value || room.id === current.value.id) return;
  event.preventDefault();
  onGo(room);
  void router.push(room.path);
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  narrow = window.matchMedia?.('(max-width: 960px)') ?? null;
  syncCompact();
  narrow?.addEventListener('change', syncCompact);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  narrow?.removeEventListener('change', syncCompact);
});
</script>

<style scoped>
/* tábua de madeira presa no canto, no mesmo tom dos botões de guilda; fica abaixo dos livros e diálogos */
.room-nav {
  position: fixed;
  top: 16px;
  left: 16px;
  z-index: 30;
  display: flex;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid hsl(25, 30%, 35%);
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(24, 35%, 24%) 0%, hsl(20, 40%, 14%) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.15),
    0 4px 10px rgba(0, 0, 0, 0.5);
  font-family: var(--font-guild-title, 'Cinzel', serif);
}

.room-links {
  display: flex;
  gap: 0.25rem;
}

.room-link,
.quick-action,
.hero-link {
  display: inline-flex;
  align-items: center;
  min-height: 2.1rem;
  padding: 0 0.55rem;
  border-radius: 4px;
  color: hsl(38, 55%, 85%);
  font-size: 0.82rem;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
  transition:
    background 0.18s ease,
    color 0.18s ease;
}

.room-icon {
  font-size: 1.1rem;
  line-height: 1;
}

/* só a sala atual mostra o nome; as outras mostram ao passar o mouse ou receber foco */
.room-label {
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  transition:
    max-width 0.25s ease,
    margin 0.25s ease,
    opacity 0.2s ease;
}

.room-link.is-current .room-label,
.room-link:hover .room-label,
.room-link:focus-visible .room-label {
  max-width: 11rem;
  margin-left: 0.45rem;
  opacity: 1;
}

.room-link:hover,
.room-link:focus-visible,
.hero-link:hover,
.hero-link:focus-visible {
  background: hsl(28, 40%, 32%);
  color: #fff;
}

.room-link:focus-visible,
.hero-link:focus-visible {
  outline: 2px solid hsl(42, 85%, 58%);
  outline-offset: 1px;
}

.room-link.is-current {
  background: linear-gradient(180deg, hsl(42, 70%, 52%), hsl(36, 65%, 38%));
  color: hsl(25, 55%, 12%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
  cursor: default;
}

.quick-action {
  border: 0;
  background: none;
  font-family: inherit;
  cursor: pointer;
}

.hero-link {
  margin-left: 0.25rem;
  padding-left: 0.65rem;
  border: 0;
  border-left: 1px solid hsla(38, 55%, 85%, 0.3);
  border-radius: 0 4px 4px 0;
  background: none;
  font-family: inherit;
  cursor: pointer;
}

.hero-alerts {
  min-width: 1.2rem;
  margin-left: 0.4rem;
  padding: 0 0.3rem;
  border-radius: 999px;
  background: #a52828;
  color: #fff6da;
  font-size: 0.72rem;
  line-height: 1.2rem;
  text-align: center;
}

/* o nível fica sempre à vista */
.hero-link .room-label {
  max-width: 11rem;
  margin-left: 0.45rem;
  opacity: 1;
}

/* telas estreitas: um botão redondo no canto, acima das barras de baixo; a lista abre para cima */
.room-nav.is-compact {
  top: auto;
  left: auto;
  right: 12px;
  bottom: calc(86px + env(safe-area-inset-bottom));
  flex-direction: column-reverse;
  align-items: flex-end;
  gap: 0.4rem;
  padding: 0;
  border: 0;
  background: none;
  box-shadow: none;
}

.room-toggle {
  display: grid;
  place-items: center;
  width: 2.9rem;
  height: 2.9rem;
  padding: 0;
  border: 1px solid hsl(25, 30%, 35%);
  border-radius: 50%;
  background: linear-gradient(180deg, hsl(24, 35%, 26%) 0%, hsl(20, 40%, 14%) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.15),
    0 4px 10px rgba(0, 0, 0, 0.5);
  color: hsl(38, 55%, 85%);
  font-size: 1.3rem;
  cursor: pointer;
}

.room-toggle:focus-visible {
  outline: 2px solid hsl(42, 85%, 58%);
  outline-offset: 2px;
}

.room-nav.is-compact .room-links {
  flex-direction: column;
  padding: 0.25rem;
  border: 1px solid hsl(25, 30%, 35%);
  border-radius: 8px;
  background: linear-gradient(180deg, hsl(24, 35%, 24%) 0%, hsl(20, 40%, 14%) 100%);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.55);
  max-height: calc(100dvh - 9.5rem);
  overflow-y: auto;
}

.room-nav.is-compact .room-link,
.room-nav.is-compact .quick-action,
.room-nav.is-compact .hero-link {
  flex: none;
  min-height: 2.75rem;
  margin-left: 0;
  padding: 0 0.7rem;
}

.room-nav.is-compact .hero-link {
  border-left: 0;
}

/* a última ação separa as ações das salas */
.room-nav.is-compact:not(.in-hall) .quick-action:nth-last-child(1 of .quick-action) {
  border-bottom: 1px solid hsla(38, 55%, 85%, 0.3);
  border-radius: 4px 4px 0 0;
}

/* saguão: do lado do piso vazio, acima do diário de navegação e do aviso de arrastar */
.room-nav.is-compact.in-hall {
  right: auto;
  left: 12px;
  bottom: calc(186px + env(safe-area-inset-bottom));
  align-items: flex-start;
  /* a cena do saguão é uma camada fixa em 100 */
  z-index: 110;
}

/* celular deitado: quase não há altura; o botão desce e a lista vira três colunas */
@media (max-height: 500px) and (max-width: 960px) {
  .room-nav.is-compact,
  .room-nav.is-compact.in-hall {
    bottom: calc(66px + env(safe-area-inset-bottom));
  }

  .room-nav.is-compact .room-links {
    display: grid;
    grid-template-columns: repeat(3, auto);
    max-height: calc(100dvh - 8.5rem);
  }

  .room-nav.is-compact:not(.in-hall) .quick-action:nth-last-child(1 of .quick-action) {
    border-bottom: 0;
    border-radius: 4px;
  }
}

/* na lista aberta todos mostram o nome */
.room-nav.is-compact .room-label {
  max-width: 11rem;
  margin-left: 0.55rem;
  opacity: 1;
}
</style>
