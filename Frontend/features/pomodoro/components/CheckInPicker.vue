<template>
  <!-- Check-in manual (item 2): como está o dia. Sem captura automática; no máximo um por hora. -->
  <div
    v-if="visible"
    class="check-in"
    :class="{ 'is-compact': compact }"
    role="group"
    :aria-label="title"
  >
    <p class="check-in-title">{{ title }}</p>
    <div class="check-in-options">
      <button
        v-for="option in MOOD_OPTIONS"
        :key="option.value"
        type="button"
        class="check-in-option"
        :class="[`mood-${option.value}`, { 'is-current': current === option.value }]"
        :aria-pressed="current === option.value"
        :disabled="busy || waitMinutes > 0"
        :title="option.hint"
        @click="pick(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
    <p v-if="waitMinutes > 0" class="check-in-note">Dá para marcar de novo em {{ waitMinutes }} min.</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCharacter } from '~/composables/useCharacter';
import { usePlayerStore } from '~/stores/player';
import { MOOD_OPTIONS, type Mood } from '~/composables/utils/character';

withDefaults(defineProps<{ compact?: boolean; title?: string }>(), {
  compact: false,
  title: 'Como está o seu dia?',
});
const emit = defineEmits<{ checked: [mood: Mood] }>();

const { snapshot, checkIn } = useCharacter();
const busy = ref(false);

/** Some com o jogo desligado (não há personagem para mudar). */
const visible = computed(() => snapshot.value?.status !== 'disabled');
const current = computed(() => (snapshot.value?.mood?.today ? snapshot.value.mood.value : null));
const waitMinutes = computed(() => snapshot.value?.mood?.nextInMinutes ?? 0);

async function pick(mood: Mood) {
  if (busy.value) return;
  busy.value = true;
  try {
    if (await checkIn(mood)) {
      emit('checked', mood);
      // o semblante do herói acompanha o check-in
      void usePlayerStore().load();
    }
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.check-in {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.check-in-title {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.85rem;
  letter-spacing: 0.04em;
}

.check-in-options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.check-in-option {
  flex: 1 1 0;
  min-width: 5.5rem;
  min-height: 2.2rem;
  padding: 0.35rem 0.6rem;
  border: 1px solid rgba(60, 30, 10, 0.45);
  border-radius: 6px;
  background: rgba(255, 248, 230, 0.55);
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  transition:
    transform 0.15s ease,
    background 0.15s ease;
}

.check-in-option:hover:not(:disabled),
.check-in-option:focus-visible {
  transform: translateY(-1px);
}

.check-in-option:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.check-in-option.is-current.mood-productive {
  color: #f4fff6;
  background: hsl(145, 50%, 30%);
}

.check-in-option.is-current.mood-neutral {
  color: #fff9e8;
  background: hsl(38, 60%, 36%);
}

.check-in-option.is-current.mood-distracted {
  color: #fff3f3;
  background: hsl(355, 55%, 34%);
}

.check-in-note {
  margin: 0;
  font-size: 0.78rem;
  font-style: italic;
  opacity: 0.8;
}

.is-compact .check-in-title {
  font-size: 0.75rem;
}

.is-compact .check-in-option {
  min-width: 4.5rem;
  min-height: 1.9rem;
  font-size: 0.8rem;
}
</style>
