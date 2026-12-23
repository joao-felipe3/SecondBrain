<!-- Barras em ordem, do maior para o menor: cada uma é uma espada e a lâmina mede o valor. -->
<template>
  <ul class="swords" :class="{ 'is-amber': amber }">
    <li v-for="row in rows" :key="row.key" tabindex="0" v-on="tipOn(`${row.name}\n${row.detail}`)">
      <div class="line">
        <b>{{ row.name }}</b>
        <span>{{ row.text }}</span>
      </div>
      <div class="sword" aria-hidden="true">
        <svg viewBox="0 0 36 24">
          <rect x="7" y="8.5" width="22" height="7" rx="2" fill="#6b4326" />
          <path
            d="M12 8.5l-2 7M17 8.5l-2 7M22 8.5l-2 7M27 8.5l-2 7"
            stroke="#331d0f"
            stroke-width="1.5"
          />
          <circle cx="6" cy="12" r="5" fill="#b9b2ba" />
          <circle cx="5" cy="11" r="2" fill="#efeaf0" />
          <rect x="28" y="1" width="6" height="22" rx="3" fill="#b9b2ba" />
          <rect x="29" y="2" width="2" height="20" rx="1" fill="#efeaf0" />
        </svg>
        <i :style="{ width: `${(row.value / longest) * 100}%` }" />
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useChartTip } from '~/features/evolution/composables/useChartTip';
import type { RankedRow } from '~/features/evolution/utils/evolution';

const props = defineProps<{ rows: RankedRow[]; amber?: boolean }>();
const { tipOn } = useChartTip();
const longest = computed(() => Math.max(1, ...props.rows.map((row) => row.value)));
</script>

<style scoped>
.swords {
  display: grid;
  gap: 13px;
  padding: 0;
  list-style: none;
}

li:focus-visible {
  outline: 3px solid #ffe19a;
  outline-offset: 3px;
}

.line {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.line b {
  min-width: 0;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.line span {
  flex: none;
}

.sword {
  position: relative;
  height: 14px;
  margin: 6px 0 2px 34px;
}

.sword svg {
  position: absolute;
  top: -5px;
  left: -34px;
  width: 36px;
  height: 24px;
}

.sword i {
  position: absolute;
  inset: 0 auto 0 0;
  background: linear-gradient(#5fd6c7 0 30%, #0c7f72 30% 40%, #12a594 40%);
  clip-path: polygon(
    0 8%,
    max(0px, calc(100% - 15px)) 8%,
    100% 50%,
    max(0px, calc(100% - 15px)) 92%,
    0 92%
  );
}

.is-amber .sword i {
  background: linear-gradient(#eebd62 0 30%, #94620f 30% 40%, #c98a1e 40%);
}
</style>
