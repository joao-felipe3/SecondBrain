<template>
  <div v-if="character" class="class-sanity">
    <div v-if="typeof character.sanity === 'number'" class="sanity-row">
      <div
        class="bar is-sanity"
        role="progressbar"
        aria-label="Sanidade"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="character.sanity"
      >
        <span :style="{ width: `${Math.min(100, Math.max(0, character.sanity))}%` }" />
      </div>
      <p class="caption">
        Sanidade {{ character.sanity }}/100
        <span v-if="typeof character.energy === 'number'"> · Energia {{ character.energy }}/100</span>
      </p>
    </div>

    <div class="class-box">
      <p class="caption">
        Classe: <strong>{{ activeClass.name }}</strong> ({{ activeClass.title }})
      </p>
      <p class="class-desc">{{ activeClass.description }}</p>
      <div class="class-grid" role="group" aria-label="Classes metodológicas">
        <button
          v-for="cls in CHARACTER_CLASS_CATALOG"
          :key="cls.id"
          type="button"
          class="mini-btn"
          :class="{ 'is-active': activeClass.id === cls.id }"
          :aria-pressed="activeClass.id === cls.id"
          :disabled="busy || (activeClass.id !== cls.id && !canSwitch)"
          :title="cls.description"
          @click="pick(cls.id)"
        >
          {{ cls.name }}
        </button>
      </div>
      <p v-if="!canSwitch" class="caption">Troca de classe disponível 1× por dia (fora de combate).</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { currentCharacter, useCharacter } from '~/composables/useCharacter';
import {
  CHARACTER_CLASS_CATALOG,
  type CharacterClassId,
} from '~/composables/utils/character';

const character = currentCharacter;
const busy = ref(false);

const activeClass = computed(
  () => character.value?.class ?? { ...CHARACTER_CLASS_CATALOG[0]!, canSwitchToday: true },
);
const canSwitch = computed(() => character.value?.class?.canSwitchToday !== false);

async function pick(id: CharacterClassId) {
  if (id === activeClass.value.id || busy.value) return;
  busy.value = true;
  try {
    await useCharacter().switchClass(id);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.class-sanity {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}

.bar.is-sanity {
  height: 8px;
  border-radius: 999px;
  background: rgba(60, 40, 80, 0.25);
  overflow: hidden;
}

.bar.is-sanity > span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #7c3aed, #a78bfa);
}

.class-desc {
  margin: 2px 0 6px;
  font-size: 0.78rem;
  opacity: 0.85;
}

.class-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mini-btn {
  cursor: pointer;
  border: 1px solid rgba(140, 100, 45, 0.45);
  background: rgba(180, 140, 70, 0.12);
  color: inherit;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 0.78rem;
}

.mini-btn.is-active {
  border-color: #d97706;
  background: rgba(217, 119, 6, 0.24);
  font-weight: 700;
}

.mini-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.caption {
  margin: 2px 0 0;
  font-size: 0.78rem;
  opacity: 0.85;
}
</style>
