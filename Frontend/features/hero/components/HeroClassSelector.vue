<template>
  <section v-if="character" aria-labelledby="hero-class-title">
    <div class="section-head">
      <h3 id="hero-class-title" class="section-title">Classe</h3>
      <span class="note">{{
        canSwitch ? 'uma troca por dia' : 'troca de hoje já usada, ou em combate'
      }}</span>
    </div>
    <div class="options class-grid" role="group" aria-label="Classes metodológicas">
      <button
        v-for="cls in CHARACTER_CLASS_CATALOG"
        :key="cls.id"
        type="button"
        class="option"
        :class="{ 'is-current': active.id === cls.id }"
        :aria-pressed="active.id === cls.id"
        :disabled="busy || (active.id !== cls.id && !canSwitch)"
        :title="cls.description"
        @click="pick(cls.id)"
        @pointerenter="looked = cls"
        @pointerleave="looked = null"
        @focus="looked = cls"
        @blur="looked = null"
      >
        {{ cls.name }}
      </button>
    </div>
    <!-- o que a classe faz: a atual, ou a que está sob o mouse, para comparar antes de gastar a troca -->
    <p class="note class-text">
      <strong>{{ shown.title }}.</strong> {{ shown.description }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { currentCharacter, useCharacter } from '~/composables/useCharacter';
import { CHARACTER_CLASS_CATALOG, type CharacterClassId } from '~/composables/utils/character';

type ClassInfo = (typeof CHARACTER_CLASS_CATALOG)[number];

const character = currentCharacter;
const busy = ref(false);
const looked = ref<ClassInfo | null>(null);

const active = computed<ClassInfo>(() => character.value?.class ?? CHARACTER_CLASS_CATALOG[0]!);
const canSwitch = computed(() => character.value?.class?.canSwitchToday !== false);
const shown = computed(() => looked.value ?? active.value);

async function pick(id: CharacterClassId) {
  if (id === active.value.id || busy.value) return;
  busy.value = true;
  try {
    await useCharacter().switchClass(id);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
/* duas linhas reservadas: comparar as classes não empurra o resto da aba */
.class-text {
  min-height: 2.8em;
  margin-top: 0.45rem;
}

html.is-phone .class-grid {
  grid-auto-flow: row;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
</style>
