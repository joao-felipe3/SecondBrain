<!--
  Cabeçalho heráldico do Mural de Contratos no celular: faixa pintada com HUD do Herói e amuleto da Vigília,
  letreiro entalhado em carvalho com escudo de espadas cruzadas e prateleira de busca em pergaminho enrolado.
-->
<template>
  <header class="mural-phone-head">
    <div class="mural-top-scene">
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
        <svg class="mural-crest-shield" viewBox="0 0 56 64" aria-hidden="true">
          <path
            d="M28 2 50 9.5V29c0 15.5-9.6 25.5-22 32.5C15.6 54.5 6 44.5 6 29V9.5Z"
            :fill="`url(#${shieldBgId})`"
            :stroke="`url(#${shieldRimId})`"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <path
            d="M28 7 45 12.8V28.5c0 12.6-7.4 20.6-17 26.4-9.6-5.8-17-13.8-17-26.4V12.8Z"
            fill="none"
            stroke="#5a2a0b"
            stroke-width="1.3"
            opacity="0.7"
          />
          <g stroke="#fff3d8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 40 38 19" stroke-width="3.2" />
            <path d="M38 40 18 19" stroke-width="3.2" />
            <path d="M16 32l8 8M40 32l-8 8" stroke="#f6ce74" stroke-width="2.4" />
            <path d="M18 40l-2.5 2.5M38 40l2.5 2.5" stroke="#532d0e" stroke-width="2.8" />
          </g>
          <defs>
            <linearGradient :id="shieldBgId" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#f09a38" />
              <stop offset="52%" stop-color="#b95617" />
              <stop offset="100%" stop-color="#692609" />
            </linearGradient>
            <linearGradient :id="shieldRimId" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fff0bc" />
              <stop offset="52%" stop-color="#d49e46" />
              <stop offset="100%" stop-color="#7c4f19" />
            </linearGradient>
          </defs>
        </svg>

        <div class="mural-sign-copy">
          <h1 class="mural-sign-title">Mural de Contratos</h1>
          <p class="mural-sign-sub">
            {{ pendingCount }} {{ pendingCount === 1 ? 'contrato' : 'contratos' }} ·
            {{ pendingTime }} pendentes
          </p>
        </div>
      </div>
    </div>

    <div class="mural-search-shelf">
      <div class="mural-search-row">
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
            placeholder="Buscar missão no mural…"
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

        <button
          type="button"
          class="shelf-square-btn"
          aria-label="Focar busca"
          @click="searchInput?.focus()"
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
import { computed, ref, useId } from 'vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import { useMonitoring } from '~/composables/useMonitoring';
import PhoneHallChromeOrn from '~/features/hall/components/PhoneHallChromeOrn.vue';
import PhoneHeroBanner from '~/features/hall/components/PhoneHeroBanner.vue';
import MuralFilterSummary from '~/features/tasks/components/page/MuralFilterSummary.vue';

defineProps<{
  pendingCount: number;
  pendingTime: string;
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
const uid = useId();
const shieldBgId = `mural-shield-bg-${uid}`;
const shieldRimId = `mural-shield-rim-${uid}`;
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
