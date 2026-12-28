<!--
  Três placas de coluna do Kanban suspensas por correntes de ferro no Mural mobile (Contratos, Em combate, Vitórias)
  + tira descartável explicando o swipe horizontal e as ações rápidas.
-->
<template>
  <div class="kanban-tabs-shell">
    <div class="hanging-tabs" role="tablist" aria-label="Situação das missões">
      <button
        v-for="tab in tabs"
        :key="tab.status"
        type="button"
        role="tab"
        class="hanging-plaque"
        :class="[
          `is-${tab.status}`,
          { 'is-active': activeColumn === tab.status, 'is-drop-target': highlightColumn === tab.status },
        ]"
        :aria-selected="activeColumn === tab.status"
        @click="emit('select', tab.status)"
      >
        <svg class="plaque-chains" viewBox="0 0 112 22" aria-hidden="true">
          <g v-for="x in [20, 92]" :key="x">
            <path
              :d="`M${x - 2.8} 0v4a2.8 2.8 0 0 0 5.6 0V0`"
              fill="none"
              stroke="#3a1c08"
              stroke-width="3.2"
            />
            <path
              :d="`M${x - 2.8} 0v4a2.8 2.8 0 0 0 5.6 0V0`"
              fill="none"
              stroke="#9f7640"
              stroke-width="2"
            />
            <rect
              :x="x - 1.5"
              y="3.2"
              width="3"
              height="9.6"
              rx="1.5"
              fill="#dfb56c"
              stroke="#2d1506"
              stroke-width="1"
            />
            <circle :cx="x" cy="15" r="3.1" fill="none" stroke="#3a1c08" stroke-width="3" />
            <circle :cx="x" cy="15" r="3.1" fill="none" stroke="#cfa158" stroke-width="1.8" />
            <rect
              :x="x - 4.5"
              y="16.5"
              width="9"
              height="3.8"
              rx="1.4"
              fill="#3b200d"
              stroke="#c99b53"
              stroke-width="0.9"
            />
          </g>
        </svg>

        <span class="plaque-emblem" aria-hidden="true">
          <svg v-if="tab.status === 'todo'" viewBox="0 0 28 28">
            <defs>
              <radialGradient :id="waxId" cx="35%" cy="30%" r="72%">
                <stop offset="0%" stop-color="#ea4838" />
                <stop offset="56%" stop-color="#9e160e" />
                <stop offset="100%" stop-color="#540703" />
              </radialGradient>
            </defs>
            <path
              d="M14 2c1.6-.1 2.8.8 4.3 1.1 1.5.3 3.1-.1 4.2.9 1.1 1 1.1 2.7 1.9 4 .8 1.3 1.9 2.4 1.8 4-.1 1.6-1.1 2.8-1.5 4.3-.4 1.5.1 3.1-1 4.2-1 1.1-2.7 1-4 1.8-1.3.7-2.4 1.8-4 1.8-1.6-.1-2.8-1.1-4.3-1.4-1.5-.3-3.1.1-4.2-1-1.1-1-1-2.7-1.8-4-.8-1.3-1.8-2.4-1.8-4 .1-1.6 1.1-2.8 1.4-4.3.3-1.5-.1-3.1 1-4.2 1-1.1 2.7-1 4-1.8 1.3-.7 2.4-1.3 4-1.4Z"
              :fill="`url(#${waxId})`"
              stroke="#3a0502"
              stroke-width="1"
            />
            <circle
              cx="14"
              cy="14"
              r="7.4"
              fill="none"
              stroke="rgba(32, 4, 2, 0.55)"
              stroke-width="1.3"
            />
            <circle
              cx="14"
              cy="14"
              r="6.4"
              fill="none"
              stroke="rgba(248, 186, 162, 0.45)"
              stroke-width="0.8"
            />
            <path
              d="M8.5 9.8c1.5-2.6 4.4-4.1 7.4-3.9"
              fill="none"
              stroke="#fff4dc"
              stroke-width="1.15"
              stroke-linecap="round"
              opacity="0.45"
            />
          </svg>
          <svg v-else-if="tab.status === 'doing'" viewBox="0 0 24 24">
            <rect
              x="5"
              y="2.4"
              width="14"
              height="2.4"
              rx="1"
              fill="#e5b864"
              stroke="#4f290a"
              stroke-width="0.9"
            />
            <rect
              x="5"
              y="19.2"
              width="14"
              height="2.4"
              rx="1"
              fill="#e5b864"
              stroke="#4f290a"
              stroke-width="0.9"
            />
            <path
              d="M7 4.8h10v2.5c0 2.5-3.4 3.8-4 4.7.6.9 4 2.2 4 4.7v2.5H7v-2.5c0-2.5 3.4-3.8 4-4.7-.6-.9-4-2.2-4-4.7Z"
              fill="rgba(255, 228, 156, 0.16)"
              stroke="#ffe094"
              stroke-width="1.3"
              stroke-linejoin="round"
            />
            <path d="M8.5 7.2h7L12 11.1Z" fill="#f4be52" opacity="0.9" />
            <path d="M12 11.2v4.6" stroke="#f7cf72" stroke-width="1" stroke-linecap="round" />
            <path d="M8.2 18.6h7.6L12 14.9Z" fill="#f4be52" />
          </svg>
          <svg v-else viewBox="0 0 24 24">
            <defs>
              <linearGradient :id="shieldId" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3ca064" />
                <stop offset="100%" stop-color="#185832" />
              </linearGradient>
            </defs>
            <path
              d="M12 2.4 19.6 5.5v6c0 5-3.3 8.3-7.6 10.1-4.3-1.8-7.6-5.1-7.6-10.1v-6Z"
              :fill="`url(#${shieldId})`"
              stroke="#f2d28b"
              stroke-width="1.6"
              stroke-linejoin="round"
            />
            <path
              d="M12 4.6 17.5 6.9v4.5c0 3.8-2.3 6.3-5.5 7.8-3.2-1.5-5.5-4-5.5-7.8V6.9Z"
              fill="none"
              stroke="rgba(255, 242, 200, 0.35)"
              stroke-width="0.9"
            />
            <path
              d="m8.6 12 2.3 2.4 4.8-5"
              fill="none"
              stroke="#fff6de"
              stroke-width="2.1"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </span>

        <svg
          v-if="tab.status === 'doing' && doingCount > 0"
          class="plaque-flame"
          viewBox="0 0 18 22"
          aria-hidden="true"
        >
          <path
            d="M9.2 1c2.4 4 6.5 6.8 6.5 12.2A6.7 6.7 0 0 1 2.3 13.2C2.3 9.4 4.4 7 6.2 5.4c-.2 2 .8 3.2 2.2 3.2-.6-2.4-.5-5.3.8-7.6Z"
            fill="#ff962e"
            stroke="#5a1804"
            stroke-width="1"
          />
          <path
            d="M9.2 8.5c1.4 2.2 3.2 3.4 3.2 6.2a3.2 3.2 0 1 1-6.4 0c0-2 1.8-4 3.2-6.2Z"
            fill="#fff09a"
          />
        </svg>

        <span class="plaque-label">{{ tab.label }}</span
        >{{ ' ' }}<span class="plaque-count">{{ tab.count }}</span>
      </button>
    </div>

    <div v-if="!tipHidden" class="mural-swipe-tip" role="note">
      <svg class="tip-bulb" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d="M9 1.8a5 5 0 0 0-3.1 8.9c.6.5 1 1.2 1.1 2h4c.1-.8.5-1.5 1.1-2A5 5 0 0 0 9 1.8Z"
          fill="#f6c84a"
          stroke="#6b451f"
          stroke-width="1"
        />
        <path d="M7.2 14.3h3.6M7.8 16h2.4" stroke="#6b451f" stroke-width="1.2" stroke-linecap="round" />
      </svg>
      <span>Deslize o contrato para mover entre colunas ou use os botões rápidos</span>
      <button type="button" class="tip-close" aria-label="Fechar dica" @click="hideTip">✕</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue';
import type { KanbanColumnStatus } from '~/features/tasks/composables/kanbanRules';

const TIP_KEY = 'sb:mural-swipe-tip-hidden';
const uid = useId();
const waxId = `plaque-wax-${uid}`;
const shieldId = `plaque-shield-${uid}`;

const props = defineProps<{
  activeColumn: KanbanColumnStatus;
  todoCount: number;
  doingLabel: string;
  doingCount: number;
  doneCount: number;
  highlightColumn?: KanbanColumnStatus | null;
}>();

const emit = defineEmits<{ select: [status: KanbanColumnStatus] }>();

const tabs = computed<Array<{ status: KanbanColumnStatus; label: string; count: string | number }>>(
  () => [
    { status: 'todo', label: 'Contratos', count: props.todoCount },
    { status: 'doing', label: 'Em combate', count: props.doingLabel },
    { status: 'done', label: 'Vitórias', count: props.doneCount },
  ],
);

const tipHidden = ref(false);
onMounted(() => {
  try {
    tipHidden.value = window.localStorage.getItem(TIP_KEY) === '1';
  } catch {
    tipHidden.value = false;
  }
});
function hideTip() {
  tipHidden.value = true;
  try {
    window.localStorage.setItem(TIP_KEY, '1');
  } catch {
    // ignore storage quota / privacy mode
  }
}
</script>

<style scoped>
.kanban-tabs-shell {
  margin-bottom: 10px;
}

.hanging-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
  padding-top: 13px;
  margin-bottom: 9px;
}

.hanging-plaque {
  position: relative;
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  min-height: 56px;
  padding: 8px 8px 9px 7px;
  border: 2px solid #8f6636;
  border-radius: 7px;
  background:
    linear-gradient(180deg, rgba(255, 224, 168, 0.08) 0%, transparent 30%),
    linear-gradient(180deg, rgba(74, 42, 19, 0.8) 0%, rgba(36, 18, 8, 0.92) 100%),
    url(/imagens/phone/plank.webp) center / 200px auto;
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 184, 0.22),
    0 4px 10px rgba(0, 0, 0, 0.5);
  color: #edd7b0;
  text-align: left;
  transition:
    transform 0.14s ease,
    box-shadow 0.14s ease,
    border-color 0.14s ease;
}

/* em 360px "combate" não cabia ao lado do emblema */
@media (max-width: 389px) {
  .hanging-plaque {
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 3px;
    padding-right: 3px;
    padding-left: 4px;
  }
}

.hanging-plaque::before {
  content: '';
  position: absolute;
  inset: 3px;
  border: 1px solid rgba(214, 168, 98, 0.28);
  border-radius: 4px;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.52);
  pointer-events: none;
}

.hanging-plaque:active {
  transform: translateY(1.5px);
}

.hanging-plaque.is-active {
  border-color: #f5ca70;
  background:
    radial-gradient(ellipse at 48% 18%, rgba(255, 236, 168, 0.38), transparent 64%),
    repeating-linear-gradient(0deg, rgba(58, 26, 6, 0.07) 0 1px, transparent 1px 5px),
    linear-gradient(
      180deg,
      rgba(212, 142, 50, 0.88) 0%,
      rgba(146, 84, 22, 0.92) 66%,
      rgba(104, 56, 13, 0.95) 100%
    ),
    url(/imagens/phone/plank.webp) center / 200px auto;
  box-shadow:
    inset 0 1px 0 rgba(255, 246, 206, 0.55),
    0 0 14px rgba(248, 198, 92, 0.4),
    0 5px 12px rgba(0, 0, 0, 0.54);
  color: #fff8e6;
}

.hanging-plaque.is-active::before {
  border: 1.5px solid rgba(255, 238, 180, 0.62);
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 220, 0.45),
    inset 0 -2px 5px rgba(58, 26, 4, 0.45);
}

.hanging-plaque.is-drop-target {
  border-color: #fff0b8;
  transform: translateY(-2px) scale(1.03);
  box-shadow:
    inset 0 0 14px rgba(255, 224, 130, 0.55),
    0 0 18px rgba(255, 208, 96, 0.85),
    0 6px 14px rgba(0, 0, 0, 0.56);
}

.hanging-plaque:focus-visible {
  outline: 2px solid #ffd98a;
  outline-offset: 2px;
}

.plaque-chains {
  position: absolute;
  top: -16px;
  right: 4px;
  left: 4px;
  z-index: 2;
  width: calc(100% - 8px);
  height: 22px;
  pointer-events: none;
}

.plaque-emblem {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
}
.plaque-emblem svg {
  width: 24px;
  height: 24px;
  filter: drop-shadow(0 1.5px 2px rgba(14, 5, 1, 0.55));
}

.plaque-flame {
  position: absolute;
  top: 5px;
  right: 5px;
  z-index: 1;
  width: 13px;
  height: 16px;
  filter: drop-shadow(0 2px 4px rgba(255, 130, 20, 0.65));
  pointer-events: none;
}

.plaque-label {
  position: relative;
  z-index: 1;
  min-width: 0;
  padding: 0 14px 4px 0;
  color: #edd7b0;
  font: 700 0.77rem/1.15 var(--font-guild-body);
  letter-spacing: -0.01em;
  text-shadow: 0 1.5px 2px rgba(12, 4, 1, 0.92);
}

.hanging-plaque.is-active .plaque-label {
  color: #fff8e6;
}

.plaque-count {
  position: absolute;
  right: 5px;
  bottom: 5px;
  z-index: 1;
  min-width: 18px;
  padding: 1px 5px;
  border: 1px solid rgba(214, 168, 94, 0.42);
  border-radius: 5px;
  background: rgba(24, 11, 4, 0.74);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.55);
  color: #efd7a6;
  font: 700 0.64rem/1.18 var(--font-guild-body);
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.hanging-plaque.is-active .plaque-count {
  border-color: rgba(255, 234, 174, 0.58);
  background: rgba(58, 26, 6, 0.78);
  color: #fff6dc;
}

/* em telas estreitas o contador cobria "combate": o nome sobe e o contador fica embaixo */
@media (max-width: 419px) {
  .plaque-label {
    padding: 0 0 11px;
  }
}

.mural-swipe-tip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 6px 9px;
  border: 1px solid rgba(154, 114, 60, 0.65);
  border-radius: 5px;
  background: linear-gradient(180deg, #f3e6c6 0%, #e4d0a2 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 252, 240, 0.8),
    0 2px 6px rgba(0, 0, 0, 0.34);
  color: #361d0b;
  font: 500 0.72rem/1.25 var(--font-guild-body);
}

.tip-bulb {
  flex: none;
  width: 15px;
  height: 15px;
}

.mural-swipe-tip > span {
  flex: 1;
  min-width: 0;
}

.tip-close {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  /* o alvo cresce sem engordar a dica */
  margin: -10px -8px -10px 0;
  border-radius: 50%;
  color: #6b451f;
  font-size: 0.75rem;
  font-weight: 700;
}
</style>
