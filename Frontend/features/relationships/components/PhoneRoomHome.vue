<!--
  O Quarto aberto no celular: o canto da poltrona no alto, as pessoas na prateleira, o cartão de quem está aberto e os
  lugares dele. O topo, o cartão e o índice usam o mesmo desenho da Casa.
-->
<template>
  <div class="training-hall">
    <header class="academy-top">
      <div class="top-scene" aria-hidden="true"><div class="top-art is-room" /></div>
      <NuxtLink to="/home" class="top-back"><span aria-hidden="true">‹</span> Casa</NuxtLink>
      <button
        type="button"
        class="top-back top-vault"
        aria-label="Cofre e privacidade"
        @click="$emit('vault')"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 2L16.5 4.5V9.5Q16.5 15 10 18Q3.5 15 3.5 9.5V4.5z" />
          <path d="M7 9.8l2.2 2.2L13 8" />
        </svg>
      </button>
      <button type="button" class="top-back top-lock" data-action="lock-vault" @click="$emit('lock')">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <rect x="4" y="9" width="12" height="8.5" rx="1.8" />
          <path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" />
        </svg>
        Trancar
      </button>
      <div class="top-beam">
        <h1 class="top-plate">Quarto</h1>
      </div>
      <PhoneRoomShelf
        :people="vault.people.value"
        :active="person.id"
        :busy="vault.busy.value"
        @pick="$emit('pick', $event)"
        @add="$emit('add')"
      />
      <div class="top-board" aria-hidden="true" />
    </header>

    <div class="academy-index">
      <section class="trail-card" :aria-label="`Sobre ${person.displayName}`">
        <p class="room-who">Sobre {{ person.displayName }}</p>
        <h2 class="trail-title">O que você quer lembrar?</h2>
        <button type="button" class="room-capture" data-action="open-note" @click="$emit('note')">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 17l1-4L14 3l3 3L7 16z" />
          </svg>
          Anote agora, organize depois
        </button>
        <div v-if="near" class="room-near">
          <p>
            <strong>{{ near.title }}</strong>
            <small>{{ near.line }}</small>
          </p>
          <button
            type="button"
            class="trail-go is-plain"
            :disabled="vault.busy.value"
            @click="near.run()"
          >
            {{ near.button }}
          </button>
        </div>
      </section>

      <button v-if="support" type="button" class="room-support" @click="$emit('support')">
        Onde buscar apoio <span aria-hidden="true">›</span>
      </button>
      <h3 v-else class="index-heading">Para cuidar</h3>

      <nav class="index-grid" :aria-label="`Lugares de ${person.displayName}`">
        <button
          v-for="tile in tiles"
          :key="tile.id"
          type="button"
          class="index-tile"
          :class="{ 'is-hot': tile.status.hot }"
          :data-place="tile.id"
          @click="$emit('open', tile.id)"
        >
          <PhoneRoomMedal :name="tile.id" />
          <span class="tile-text">
            <span class="tile-title">{{ tile.title }}</span>
            <span class="tile-status">{{ tile.status.text }}</span>
          </span>
        </button>
      </nav>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import {
  careStatus,
  contactLine,
  datesStatus,
  giftsStatus,
  journalStatus,
  mapStatus,
  nextReminder,
  placesFor,
  topicsStatus,
  type PlaceStatus,
  type RoomPlace,
} from '../phoneRoom';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomShelf from './PhoneRoomShelf.vue';

const today = todayKey();

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  /** há um aviso de segurança para rever */
  support: boolean;
}>();
const emit = defineEmits<{
  pick: [personId: string];
  add: [];
  vault: [];
  lock: [];
  note: [];
  /** combinar de quanto em quanto tempo mandar um oi */
  contact: [];
  support: [];
  open: [place: RoomPlace];
}>();

interface Near {
  title: string;
  line: string;
  button: string;
  run: () => void;
}

/** Só uma coisa por vez: o assunto do dia, depois o "oi" e, por último, o que ainda vem. */
const near = computed<Near | null>(() => {
  const { vault, person } = props;
  const reminder = nextReminder(vault.threads.value, today);
  if (reminder?.done) {
    return {
      ...reminder,
      button: reminder.done,
      run: () => void vault.updateThread(reminder.id, { status: 'followed_up' }),
    };
  }
  if (vault.thoughtOfYou.value.some((item) => item.personId === person.id)) {
    return {
      title: 'Pensou em mandar um oi?',
      line: contactLine(person),
      button: 'Falei hoje',
      run: () => void vault.recordContactTouch(person.id),
    };
  }
  if (reminder) return { ...reminder, button: 'Ver', run: () => emit('open', 'capture') };
  if (person.role === 'partner') return null;
  return {
    title: 'Lembrar de mandar um oi',
    line: contactLine(person),
    button: person.checkInIntervalDays ? 'Mudar' : 'Combinar',
    run: () => emit('contact'),
  };
});

const tiles = computed(() => {
  const { vault, person } = props;
  const all: Record<RoomPlace, { title: string; status: PlaceStatus }> = {
    capture: {
      title: 'Assuntos',
      status: topicsStatus(vault.threads.value, vault.notes.value, today),
    },
    map: {
      title: person.role === 'partner' ? `Sobre ${person.displayName}` : person.displayName,
      status: mapStatus(vault.notes.value),
    },
    care: { title: 'Cuidado', status: careStatus(vault.careItems.value, today) },
    gifts: {
      title: 'Presentes',
      status: giftsStatus(vault.importantDates.value, vault.giftIdeas.value, today),
    },
    dates: {
      title: 'Encontros',
      status: datesStatus(vault.protectedBlocks.value, vault.dateIdeas.value.length, today),
    },
    journal: {
      title: 'Diário',
      status: journalStatus(
        [
          ...vault.moments.value.map((item) => item.date),
          ...vault.reflections.value.map((item) => item.date),
        ],
        today,
      ),
    },
  };
  return placesFor(person.role).map((id) => ({ id, ...all[id] }));
});
</script>

<style scoped src="~/features/academy/components/PhoneAcademyTop.css"></style>
<style scoped src="~/features/academy/components/PhoneAcademyIndex.css"></style>
<style scoped src="~/features/training/components/PhoneTrainingHome.css"></style>
<style scoped>
.academy-top {
  --rack: 132px;
}

.top-art.is-room {
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transform: none;
  background: url(/imagens/phone/room-corner.webp) 50% 55% / cover;
}

.top-vault,
.top-lock {
  right: 10px;
  left: auto;
  padding: 0 14px 0 12px;
  font-family: var(--font-guild-body);
}

.top-vault {
  right: 122px;
  justify-content: center;
  width: 44px;
  padding: 0;
}

/* a área do dedo passa do desenho */
:is(.top-vault, .top-lock)::before {
  content: '';
  position: absolute;
  inset: -4px -2px;
}

:is(.top-vault, .top-lock, .room-capture) svg {
  flex: none;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.8;
  stroke-linejoin: round;
}

.top-back:focus-visible {
  outline: 3px solid #ffd98a;
}

/* ---------- o cartão ---------- */
.room-who {
  margin: 0;
  overflow: hidden;
  color: #8a3a20;
  font-size: 0.76rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trail-title {
  padding-right: 0;
  font-size: 1.1rem;
}

.room-capture {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 48px;
  margin-top: 9px;
  padding: 0 13px;
  border: 1.25px solid #a67e48;
  border-radius: 11px;
  background: #fffdf6;
  box-shadow: inset 0 1px 3px #46280a2e;
  color: #7a5c38;
  font: 400 0.88rem var(--font-guild-body);
  text-align: left;
}

.room-capture svg {
  color: #8a5f2c;
}

:is(.room-capture, .room-support):focus-visible {
  outline: 3px solid #ffb84a;
  outline-offset: 1px;
}

.room-near {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid #c9a46a88;
}

.room-near p {
  flex: 1;
  min-width: 0;
  margin: 0;
}

.room-near strong {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: 0.87rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.room-near small {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  margin-top: 2px;
  color: #6d4c2c;
  font-size: 0.75rem;
  line-height: 1.3;
}

.room-near .trail-go {
  font-size: 0.82rem;
}

.room-support {
  display: flex;
  flex: none;
  justify-content: space-between;
  align-items: center;
  min-height: 44px;
  padding: 0 14px;
  border: 1.25px solid #c99748;
  border-radius: 10px;
  background: #3a160df0;
  color: #ffe2a0;
  font: 600 0.85rem var(--font-guild-body);
}

/* os cartões não crescem: com três lugares, a madeira aparece embaixo */
.index-grid {
  flex: none;
  grid-auto-rows: 68px;
  max-height: none;
}

@media (max-height: 780px) {
  .academy-top {
    --rack: 108px;
  }

  .index-grid {
    grid-auto-rows: 54px;
  }

  .room-capture {
    min-height: 44px;
    margin-top: 6px;
  }

  .room-near {
    margin-top: 8px;
    padding-top: 7px;
  }
}

@media (min-width: 600px) and (max-height: 780px) {
  .index-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
