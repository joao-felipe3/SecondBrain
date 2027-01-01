<template>
  <component
    :is="clickable ? 'button' : 'div'"
    class="note"
    :class="[
      `kind-${item.kind}`,
      item.done ? 'is-done' : `is-${item.priority ?? 'low'}`,
      { 'is-habit': item.kind === 'habit', 'is-plain': !clickable, 'is-stamped': stamped },
    ]"
    :style="{ '--mark': item.color || '#8e1408', '--tilt': tilt % 2 === 0 ? '-0.5deg' : '0.45deg' }"
    :type="clickable ? 'button' : undefined"
    @click="clickable && emit('open')"
  >
    <span class="pin" aria-hidden="true" />
    <span class="seal" aria-hidden="true" />
    <span class="text">
      <span class="title">{{ item.commitment?.name ?? item.due?.name ?? item.title }}</span>
      <span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
    </span>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { DUE_KINDS } from '~/composables/utils/dueItems';
import {
  commitmentDetails,
  opensCard,
  type CalendarItem,
} from '~/features/calendar/composables/calendarDays';

const props = defineProps<{ item: CalendarItem; tilt: number; stamped?: boolean }>();
const emit = defineEmits<{ (e: 'open'): void }>();

const clickable = computed(() => opensCard(props.item));

const PRIORITY_LABEL = { high: 'Prioridade alta', medium: 'Prioridade média', low: 'Prioridade baixa' };

const subtitle = computed(() => {
  const { item } = props;
  if (item.commitment) return commitmentDetails(item.commitment);
  if (item.due) return `Vencimento · ${DUE_KINDS[item.due.kind].title}`;
  if (item.kind === 'task' || item.kind === 'habit') {
    const kind = item.kind === 'habit' ? 'Hábito' : PRIORITY_LABEL[item.priority ?? 'low'];
    return item.projectName ? `${item.projectName} · ${kind}` : kind;
  }
  return item.projectName ?? '';
});
</script>

<style scoped>
/* bilhete de pergaminho preso no couro */
.note {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0.4cqw;
  width: 100%;
  padding: 0.55cqw 0.5cqw 0.45cqw;
  border: 1px solid rgba(80, 40, 10, 0.55);
  border-radius: 0.15cqw;
  background: linear-gradient(170deg, #f6e4b6 0%, #ecd29a 100%);
  color: #3a2410;
  font: inherit;
  text-align: left;
  transform: rotate(var(--tilt, 0deg));
  box-shadow:
    0 0.2cqw 0.35cqw rgba(20, 8, 0, 0.55),
    inset 0 0 0.5cqw rgba(150, 100, 40, 0.25);
  touch-action: none;
  user-select: none;
  --wax: #b8901f;
}

button.note {
  cursor: pointer;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}

button.note:hover {
  transform: rotate(0deg) translateY(-0.15cqw);
  box-shadow: 0 0.4cqw 0.6cqw rgba(20, 8, 0, 0.6);
}

button.note:focus-visible {
  outline: 2px solid #f3dcaa;
  outline-offset: 2px;
}

.note.is-plain {
  background: linear-gradient(170deg, #ead8aa 0%, #dfc78e 100%);
  border-left: 0.3cqw solid var(--mark);
  font-style: italic;
}

.pin {
  position: absolute;
  top: -0.25cqw;
  left: 50%;
  width: 0.5cqw;
  height: 0.5cqw;
  min-width: 5px;
  min-height: 5px;
  border-radius: 50%;
  transform: translateX(-50%);
  background: radial-gradient(circle at 35% 30%, #f2d58a, #b0851f 65%, #5c4210);
  box-shadow: 0 1px 1px rgba(20, 8, 0, 0.6);
}

.seal {
  flex: 0 0 auto;
  width: max(9px, 0.85cqw);
  height: max(9px, 0.85cqw);
  margin-top: 0.1cqw;
  border-radius: 50%;
  background: radial-gradient(
    circle at 35% 30%,
    var(--wax-light, #f0d577),
    var(--wax) 62%,
    var(--wax-dark, #6b5010)
  );
  box-shadow:
    0 1px 1px rgba(40, 14, 4, 0.55),
    inset 0 0 0 1px rgba(0, 0, 0, 0.25);
}

.note.is-high {
  --wax: #8b0000;
  --wax-light: #d65a4a;
  --wax-dark: #4a0000;
}

.note.is-medium {
  --wax: #0f6ba8;
  --wax-light: #5aa9d8;
  --wax-dark: #06395c;
}

.note.is-stamped .seal {
  animation: stampDown 0.7s cubic-bezier(0.3, 1.5, 0.5, 1) both;
}

@keyframes stampDown {
  0% {
    transform: translateY(-1.2cqw) scale(2.6);
    opacity: 0;
  }
  45% {
    opacity: 1;
    transform: translateY(0) scale(0.8, 0.7);
  }
  70% {
    transform: scale(1.15, 1.1);
  }
  100% {
    transform: scale(1);
  }
}

.note.is-done {
  --wax: #2e8b57;
  --wax-light: #7bcf9f;
  --wax-dark: #14502f;
}

.note.is-done .title {
  text-decoration: line-through;
  opacity: 0.7;
}

.note.is-habit {
  --wax: #d9801a;
  --wax-light: #f7c36b;
  --wax-dark: #7a410a;
}

.note.is-habit .seal {
  border-radius: 0.12cqw;
  transform: rotate(45deg) scale(0.82);
}

/* compromisso: selo quadrado, roxo */
.note.kind-commitment {
  --wax: #5b3a86;
  --wax-light: #a98ad0;
  --wax-dark: #2f1a4c;
}

.note.kind-commitment .seal {
  border-radius: 0.12cqw;
}

/* vencimento: um bilhete de canto dobrado, cinza */
.note.kind-due {
  --wax: #46545c;
  --wax-light: #93a5ae;
  --wax-dark: #222b30;
}

.note.kind-due .seal {
  border-radius: 0.12cqw;
  clip-path: polygon(0 0, 68% 0, 100% 32%, 100% 100%, 0 100%);
}

/* prazo de projeto e ondas: flâmula na cor do projeto, no lugar do selo */
.note.is-plain .seal {
  border-radius: 0;
  background: var(--mark);
  box-shadow: none;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%);
}

.text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 0.15cqw;
}

.title {
  font-size: max(10px, 0.8cqw);
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.subtitle {
  font-size: max(9px, 0.66cqw);
  line-height: 1.2;
  color: #6b3a14;
  overflow-wrap: anywhere;
}
</style>
