<template>
  <!-- Barra global das salas, no computador: de qualquer sala (menos o saguão, que tem os portais) dá para ir a outra
       direto. No celular quem navega é a PhoneBar; aqui ficam só os atalhos de teclado, que valem nos dois -->
  <nav v-if="here && !inHall && !isPhone" class="room-nav" aria-label="Salas da guilda">
    <div class="room-links">
      <NuxtLink
        v-for="room in roomsFor(gameOn)"
        :key="room.id"
        :to="room.path"
        class="room-link"
        :class="{ 'is-current': room.id === current?.id }"
        :aria-current="room.id === current?.id ? 'page' : undefined"
        :aria-label="
          room.id === current?.id ? `${room.label} (você está aqui)` : `Ir para ${room.label}`
        "
        :title="shortcutFor(room) ? `${room.label} (Alt+${shortcutFor(room)})` : room.label"
        @click="onGo(room)"
      >
        <span class="room-icon" aria-hidden="true">{{ room.icon }}</span>
        <span class="room-label">{{ room.label }}</span>
      </NuxtLink>

      <!-- o herói e o inventário, de qualquer sala (tecla C) -->
      <button
        type="button"
        class="hero-link"
        :title="heroTitle"
        :aria-label="heroLabel"
        @click="player.openSheet()"
      >
        <span class="room-icon" aria-hidden="true">🛡️</span>
        <span class="room-label">{{ gameOn ? `Herói · Nv ${player.level}` : 'Como estou' }}</span>
        <span v-if="alertsStore.unreadCount" class="hero-alerts" aria-hidden="true">{{
          alertsStore.unreadCount
        }}</span>
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useGameOn } from '~/composables/useGameSwitch';
import { currentCharacter } from '~/composables/useCharacter';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';
import {
  GUILD_ROOMS,
  guildPathOf,
  isDayShortcut,
  roomOf,
  roomOfShortcut,
  roomsFor,
  type GuildRoomLink,
} from '~/composables/ui/useRoomNav';

const gameOn = useGameOn();
const player = usePlayerStore();
const alertsStore = useAlertsStore();
/** os alertas ficam numa aba da ficha: o botão avisa quantos ainda não foram lidos */
const alertsText = computed(() => {
  const n = alertsStore.unreadCount;
  return n ? ` · ${n} ${n === 1 ? 'alerta não lido' : 'alertas não lidos'}` : '';
});
const heroLabel = computed(
  () =>
    (gameOn.value
      ? `Abrir a ficha do herói, nível ${player.level} (tecla C)`
      : 'Abrir “Como estou” (tecla C)') + alertsText.value,
);
const heroTitle = computed(() => {
  if (!gameOn.value) return `Como estou (C): energia, avisos e corpo${alertsText.value}`;
  const c = currentCharacter.value;
  const status = c ? ` · vida ${c.hp}/${c.maxHp} · ${c.coins} moedas` : '';
  return `Herói e inventário (C): nível ${player.level}${status}${alertsText.value}`;
});

const route = useRoute();
const router = useRouter();
const { playFootstepsStoneSound } = useGuildAudio();

const here = computed(() => guildPathOf(route.path));
const current = computed(() => roomOf(route.path));
const shortcutFor = (room: GuildRoomLink) => {
  const index = GUILD_ROOMS.indexOf(room);
  if (index === 9) return '0';
  return index >= 0 && index < 9 ? String(index + 1) : null;
};
/** no saguão as salas já estão nos portais */
const inHall = computed(() => current.value?.id === 'hall');
const { isPhone } = usePhoneLayout();

function onGo(room: GuildRoomLink) {
  if (room.id !== current.value?.id) playFootstepsStoneSound();
}

// Alt+1 a Alt+9 e Alt+0 navegam as dez primeiras salas, sem competir com outros modificadores.
function onKeydown(event: KeyboardEvent) {
  // H abre o dia, de qualquer sala
  if (here.value && here.value !== '/day' && isDayShortcut(event)) {
    event.preventDefault();
    void router.push('/day');
    return;
  }
  const room = roomOfShortcut(event);
  if (room?.id === 'shop' && !gameOn.value) return;
  if (!room?.path || !here.value || room.path === here.value) return;
  event.preventDefault();
  onGo(room);
  void router.push(room.path);
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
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
</style>
