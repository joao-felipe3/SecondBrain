<template>
  <div class="scrim" @click.self="emit('close')">
    <article
      ref="cardEl"
      class="card"
      role="dialog"
      aria-modal="true"
      :aria-label="`Missão: ${item.title}`"
      tabindex="-1"
      @keydown.esc.stop="emit('close')"
    >
      <header class="head">
        <span class="seal" :class="sealClass" aria-hidden="true" />
        <h2 class="title">{{ item.title }}</h2>
        <button type="button" class="close" aria-label="Fechar" @click="emit('close')">✕</button>
      </header>

      <dl class="facts">
        <div v-if="item.projectName">
          <dt>Projeto</dt>
          <dd>
            <span class="dot" :style="{ background: item.color || '#8b4513' }" />
            {{ item.projectName }}
          </dd>
        </div>
        <div>
          <dt>Situação</dt>
          <dd>{{ statusLabel }}</dd>
        </div>
        <div v-if="item.kind === 'habit'">
          <dt>Tipo</dt>
          <dd>Hábito</dd>
        </div>
        <div v-else>
          <dt>Prioridade</dt>
          <dd>{{ PRIORITY_LABEL[item.priority ?? 'low'] }}</dd>
        </div>
        <div v-if="pomodoros">
          <dt>Pomodoros</dt>
          <dd>{{ pomodoros }}</dd>
        </div>
      </dl>

      <label class="deadline">
        <span>{{ isWaiting(item.task) ? 'Cobrar em' : 'Prazo' }}</span>
        <input
          type="date"
          :value="item.day"
          :disabled="item.done"
          @change="onDate(($event.target as HTMLInputElement).value)"
        />
      </label>

      <footer class="actions">
        <button type="button" class="btn primary" :disabled="item.done" @click="emit('conclude')">
          {{ item.done ? 'Concluída' : 'Concluir' }}
        </button>
        <button type="button" class="btn" @click="emit('open-mural')">Abrir no mural</button>
      </footer>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { isWaiting, waitingText } from '~/composables/utils/waiting';
import type { CalendarItem } from '~/features/calendar/composables/calendarDays';

const props = defineProps<{ item: CalendarItem }>();
const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'conclude'): void;
  (e: 'reschedule', day: string): void;
  (e: 'open-mural'): void;
}>();

const PRIORITY_LABEL = { high: 'Alta', medium: 'Média', low: 'Baixa' } as const;
const STATUS_LABEL: Record<string, string> = {
  todo: 'A fazer',
  doing: 'Em andamento',
  review: 'Em revisão',
  done: 'Concluída',
};

const cardEl = ref<HTMLElement | null>(null);
onMounted(() => cardEl.value?.focus());

const statusLabel = computed(() =>
  props.item.task && isWaiting(props.item.task)
    ? waitingText(props.item.task)
    : props.item.done
      ? STATUS_LABEL.done
      : (STATUS_LABEL[props.item.task?.status ?? 'todo'] ?? STATUS_LABEL.todo),
);

const pomodoros = computed(() => {
  const planned = Number(props.item.task?.pomodorosPlanned) || 0;
  if (!planned) return '';
  return `${Number(props.item.task?.pomodorosDid) || 0} de ${planned}`;
});

const sealClass = computed(() => {
  if (props.item.done) return 'is-done';
  if (props.item.kind === 'habit') return 'is-habit';
  return `is-${props.item.priority ?? 'low'}`;
});

function onDate(value: string) {
  // a escolha vazia (campo apagado) não muda nada
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) emit('reschedule', value);
}
</script>

<style scoped>
/* acima da barra de baixo do celular e abaixo dos avisos do app (20000) */
.scrim {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: grid;
  place-items: center;
  background: rgba(10, 5, 2, 0.55);
}

.card {
  width: min(420px, calc(100vw - 32px));
  padding: 20px 22px 18px;
  border: 3px solid #5a2f12;
  border-radius: 10px;
  background:
    radial-gradient(ellipse at 40% 20%, rgba(255, 246, 220, 0.55), transparent 70%),
    linear-gradient(170deg, #f6e4b6 0%, #e4c78a 100%);
  color: #3a2410;
  font-family: var(--font-guild-body, sans-serif);
  box-shadow:
    inset 0 0 28px rgba(150, 100, 40, 0.35),
    0 18px 40px rgba(0, 0, 0, 0.65);
}

.card:focus {
  outline: none;
}

.head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.title {
  flex: 1;
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.15rem;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.seal {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f0d577, #b8901f 62%, #6b5010);
  box-shadow:
    0 1px 2px rgba(40, 14, 4, 0.6),
    inset 0 0 0 1px rgba(0, 0, 0, 0.25);
}

.seal.is-high {
  background: radial-gradient(circle at 35% 30%, #d65a4a, #8b0000 62%, #4a0000);
}

.seal.is-medium {
  background: radial-gradient(circle at 35% 30%, #5aa9d8, #0f6ba8 62%, #06395c);
}

.seal.is-done {
  background: radial-gradient(circle at 35% 30%, #7bcf9f, #2e8b57 62%, #14502f);
}

.seal.is-habit {
  border-radius: 3px;
  transform: rotate(45deg) scale(0.8);
  background: radial-gradient(circle at 35% 30%, #f7c36b, #d9801a 62%, #7a410a);
}

.close {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  border: 1px solid rgba(90, 47, 18, 0.5);
  border-radius: 50%;
  background: rgba(140, 95, 50, 0.15);
  color: inherit;
  font-size: 0.95rem;
  cursor: pointer;
}

.close:hover {
  background: rgba(140, 95, 50, 0.3);
}

.facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 16px;
  margin: 0 0 14px;
}

.facts dt {
  font-size: 0.68rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #7a4a1e;
}

.facts dd {
  margin: 2px 0 0;
  font-weight: 700;
}

.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 4px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.35);
}

.deadline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  font-weight: 700;
}

.deadline input {
  padding: 5px 8px;
  border: 1px solid rgba(90, 47, 18, 0.6);
  border-radius: 4px;
  background: rgba(255, 250, 235, 0.85);
  color: #3a2410;
  font: inherit;
}

.deadline input:disabled {
  opacity: 0.6;
}

.actions {
  display: flex;
  gap: 10px;
}

.btn {
  flex: 1;
  padding: 9px 12px;
  border: 1px solid #5a2f12;
  border-radius: 6px;
  background: linear-gradient(180deg, #8a5a2c 0%, #5c3a1e 100%);
  color: #f6e4b6;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}

.btn.primary {
  background: linear-gradient(180deg, #a3301f 0%, #6e1408 100%);
}

.btn:hover:not(:disabled) {
  filter: brightness(1.12);
}

.btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.btn:focus-visible,
.close:focus-visible,
.deadline input:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}
</style>
