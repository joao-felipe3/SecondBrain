<template>
  <svg
    ref="root"
    class="routes"
    aria-hidden="true"
    :viewBox="`0 0 ${size.w || 1} ${size.h || 1}`"
    preserveAspectRatio="none"
  >
    <template v-if="size.w > 0">
      <g
        v-for="(route, index) in drawn"
        :key="route.projectId"
        class="route"
        :data-project="route.projectId"
      >
        <!-- brilho largo por baixo, traço rúnico tracejado por cima -->
        <path class="glow" :d="route.d" :stroke="route.color" />
        <path
          class="trace"
          :d="route.d"
          :stroke="route.color"
          :style="{ animationDelay: `${-index * 0.9}s` }"
        />
        <g v-for="point in route.pixels" :key="point.day" class="node" :class="point.kind">
          <rect
            class="rune"
            :x="point.x - 6"
            :y="point.y - 6"
            width="12"
            height="12"
            :transform="`rotate(45 ${point.x} ${point.y})`"
            :stroke="route.color"
          />
          <circle class="core" :cx="point.x" :cy="point.y" r="2.2" />
        </g>
        <circle class="spark" r="2.6">
          <animateMotion
            :path="route.d"
            :dur="`${Math.max(4, route.pixels.length * 2.4)}s`"
            :begin="`${index * 0.7}s`"
            repeatCount="indefinite"
          />
        </circle>
      </g>
    </template>
  </svg>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import type { useCalendar } from '~/features/calendar/composables/useCalendar';
import { buildRoutes, routePath } from '~/features/calendar/composables/calendarRoutes';

type Calendar = ReturnType<typeof useCalendar>;

const props = defineProps<{ calendar: Calendar }>();

const root = ref<SVGElement | null>(null);
const size = reactive({ w: 0, h: 0 });
let observer: ResizeObserver | null = null;

function measure() {
  const box = root.value?.getBoundingClientRect();
  size.w = Math.round(box?.width ?? 0);
  size.h = Math.round(box?.height ?? 0);
}

onMounted(() => {
  measure();
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    observer = new ResizeObserver(measure);
    observer.observe(root.value);
  }
});
onBeforeUnmount(() => observer?.disconnect());

const drawn = computed(() =>
  buildRoutes(props.calendar.items.value, props.calendar.cells.value).map((route) => {
    const pixels = route.points.map((point) => ({
      ...point,
      x: point.fx * size.w,
      y: point.fy * size.h,
    }));
    return { ...route, pixels, d: routePath(pixels) };
  }),
);
</script>

<style scoped>
.routes {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.route path {
  fill: none;
  stroke-linecap: round;
}

.glow {
  stroke-width: 8;
  opacity: 0.28;
}

.trace {
  stroke-width: 2;
  stroke-dasharray: 7 6;
  opacity: 0.95;
  animation: routeFlow 1.6s linear infinite;
}

@keyframes routeFlow {
  to {
    stroke-dashoffset: -13;
  }
}

.rune {
  fill: #fff2c9;
  stroke-width: 1.6;
  filter: drop-shadow(0 0 2px rgba(255, 190, 80, 0.9));
}

.node.deadline .rune {
  fill: #ffd98a;
  stroke-width: 2.2;
}

.core {
  fill: #7a4a14;
}

/* a centelha que corre pela rota, como uma luz de tocha seguindo o traçado */
.spark {
  fill: #fff0b8;
  filter: drop-shadow(0 0 3px #ffb347) drop-shadow(0 0 6px rgba(255, 150, 40, 0.8));
}
</style>
