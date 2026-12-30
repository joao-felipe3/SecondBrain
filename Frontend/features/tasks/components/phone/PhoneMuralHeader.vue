<!--
  Cabeçalho heráldico do Mural de Contratos no celular: faixa pintada com HUD do Herói e amuleto da Vigília,
  nome da sala com busca e filtro; a prateleira de busca só abre quando se busca.
-->
<template>
  <header class="mural-phone-head">
    <div class="mural-top-scene">
      <PhoneMuralStage />
      <div class="mural-hud-row">
        <span class="mural-hud-spacer" aria-hidden="true" />
        <PhoneHeroBanner />
        <button
          v-if="monitoring.isEnabled.value"
          type="button"
          class="mural-vigil-orb"
          :class="vigilDotClass"
          :aria-label="vigilAriaLabel"
          @click="monitoring.openDrawer()"
        >
          <span class="vigil-ring" aria-hidden="true">
            <PhoneHallChromeOrn kind="vigil-frame" class="vigil-frame" />
            <PhoneIcon name="vigil" :size="18" class="vigil-eye" />
            <span class="vigil-dot" :class="vigilDotClass" />
          </span>
        </button>
        <span v-else class="mural-hud-spacer" aria-hidden="true" />
      </div>

      <div class="mural-signboard">
        <h1 class="mural-sign-title">Mural</h1>

        <button
          type="button"
          class="shelf-square-btn"
          aria-label="Buscar missão"
          :aria-expanded="searchShown"
          @click="toggleSearch"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle
              cx="8.8"
              cy="8.8"
              r="5.3"
              fill="rgba(255, 236, 188, 0.16)"
              stroke="#f9e7be"
              stroke-width="2.2"
            />
            <path
              d="m12.8 12.8 4.2 4.2"
              fill="none"
              stroke="#f9e7be"
              stroke-width="2.3"
              stroke-linecap="round"
            />
          </svg>
        </button>

        <!-- o que foi guardado ou apagado: à vista, e não no fim da gaveta de filtros -->
        <button
          type="button"
          class="shelf-square-btn phone-archive"
          aria-label="Um dia e lixeira"
          @click="openTaskArchive"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path
              d="M3 8.2C3 5.6 4.9 4 7 4h6c2.1 0 4 1.6 4 4.2V16H3V8.2Z"
              fill="rgba(255, 236, 188, 0.16)"
              stroke="#f9e7be"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <path d="M3 9.2h14" stroke="#f9e7be" stroke-width="1.8" />
            <rect x="8.4" y="8" width="3.2" height="4" rx="0.8" fill="#f9e7be" />
          </svg>
        </button>

        <button
          type="button"
          class="shelf-square-btn phone-filter"
          :class="{ 'has-active': activeFilterCount > 0 }"
          aria-label="Buscar e filtrar os contratos"
          :aria-expanded="filtersOpen"
          @click="emit('open-filters')"
        >
          <svg class="funnel-icon" viewBox="0 0 20 20" aria-hidden="true">
            <defs>
              <linearGradient :id="funnelGradId" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#f9e6ba" />
                <stop offset="100%" stop-color="#c9954c" />
              </linearGradient>
            </defs>
            <path
              d="M3 4.2h14l-5.3 6.2v4.9l-3.4-1.7v-3.2L3 4.2Z"
              :fill="`url(#${funnelGradId})`"
              stroke="#fff3d6"
              stroke-width="1.3"
              stroke-linejoin="round"
            />
          </svg>
          <span v-if="activeFilterCount" class="phone-filter-count">{{ activeFilterCount }}</span>
        </button>
      </div>
    </div>

    <div v-if="searchShown || activeFilterLabels.length" class="mural-search-shelf">
      <div v-if="searchShown" class="mural-search-row">
        <div class="scroll-search-wrap">
          <svg class="scroll-search-roll" viewBox="0 0 24 54" aria-hidden="true">
            <defs>
              <linearGradient :id="rollGradId" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#b7935b" />
                <stop offset="36%" stop-color="#f8ecd2" />
                <stop offset="72%" stop-color="#dfc18c" />
                <stop offset="100%" stop-color="#855a2b" />
              </linearGradient>
              <linearGradient :id="rollShadowId" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="rgba(42, 19, 4, 0.34)" />
                <stop offset="100%" stop-color="rgba(42, 19, 4, 0)" />
              </linearGradient>
            </defs>
            <rect x="17" y="6" width="6" height="42" :fill="`url(#${rollShadowId})`" />
            <rect
              x="3"
              y="3"
              width="14"
              height="48"
              rx="6.5"
              :fill="`url(#${rollGradId})`"
              stroke="#5f3c19"
              stroke-width="1.3"
            />
            <ellipse cx="10" cy="6" rx="6.5" ry="3" fill="#f5e5c0" stroke="#5f3c19" stroke-width="1.2" />
            <path
              d="M6.8 6c1.4-1.1 5-1.1 6.2 0 .8.7-.7 1.4-2.9 1.2"
              fill="none"
              stroke="#855a2b"
              stroke-width="1"
              stroke-linecap="round"
            />
            <ellipse
              cx="10"
              cy="48"
              rx="6.5"
              ry="2.8"
              fill="#b78c52"
              stroke="#5f3c19"
              stroke-width="1.2"
            />
          </svg>
          <PhoneIcon name="search" :size="16" tone="ink" class="scroll-search-icon" />
          <input
            ref="searchInput"
            :value="searchQuery"
            type="search"
            class="scroll-search-input"
            placeholder="Buscar missão…"
            aria-label="Buscar missão no mural"
            @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="scroll-search-clear"
            aria-label="Limpar busca"
            @click="emit('update:searchQuery', '')"
          >
            ✕
          </button>
        </div>
      </div>

      <MuralFilterSummary
        v-if="activeFilterLabels.length"
        class="mural-filter-summary"
        :labels="activeFilterLabels"
        @clear="emit('clear-filters')"
      />
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import { openTaskArchive } from '~/composables/useTaskArchive';
import { useMonitoring } from '~/composables/useMonitoring';
import PhoneHallChromeOrn from '~/features/hall/components/PhoneHallChromeOrn.vue';
import PhoneHeroBanner from '~/features/hall/components/PhoneHeroBanner.vue';
import PhoneMuralStage from '~/features/tasks/components/phone/PhoneMuralStage.vue';
import MuralFilterSummary from '~/features/tasks/components/page/MuralFilterSummary.vue';

const props = defineProps<{
  searchQuery: string;
  activeFilterCount: number;
  filtersOpen: boolean;
  activeFilterLabels: string[];
}>();

const emit = defineEmits<{
  'update:searchQuery': [value: string];
  'open-filters': [];
  'clear-filters': [];
}>();

const monitoring = useMonitoring();
const searchInput = ref<HTMLInputElement | null>(null);
const searchOpen = ref(false);
const searchShown = computed(() => searchOpen.value || Boolean(props.searchQuery));
async function toggleSearch() {
  searchOpen.value = !searchShown.value;
  if (!searchOpen.value) emit('update:searchQuery', '');
  await nextTick();
  searchInput.value?.focus();
}
const uid = useId();
const rollGradId = `mural-roll-${uid}`;
const rollShadowId = `mural-roll-shadow-${uid}`;
const funnelGradId = `mural-funnel-${uid}`;

const vigilDotClass = computed(() => {
  if (monitoring.isPaused.value) return 'is-paused';
  if (monitoring.promptDue.value) return 'is-due';
  return 'is-active';
});
const vigilAriaLabel = computed(() => {
  if (monitoring.isPaused.value) return 'Vigília pausada — abrir configurações';
  if (monitoring.promptDue.value) return 'Vigília aguardando check-in';
  return 'Vigília ativa — abrir configurações';
});
</script>

<style scoped src="./PhoneMuralHeader.css"></style>
