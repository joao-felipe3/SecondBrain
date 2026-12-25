<template>
  <section class="habit-rule" aria-label="Repetição do hábito">
    <div v-if="isSeries" class="rule-line">
      <span class="rule-label">Aplicar a</span>
      <div class="scope" role="group" aria-label="Onde aplicar a edição">
        <button
          v-for="option in SCOPES"
          :key="option.value"
          type="button"
          class="scope-pill"
          :class="{ 'is-active': scope === option.value }"
          :aria-pressed="scope === option.value"
          @click="scope = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <p v-if="locked" class="rule-hint">
      Repete: {{ shortRuleLabel(rule) }}. Para mudar a repetição, o lembrete ou a área, escolha “Toda a
      série”.
    </p>

    <template v-else>
      <label v-if="intervalUnit(rule)" class="rule-line">
        <span class="rule-label">A cada</span>
        <input
          class="rule-input is-number"
          type="number"
          min="1"
          max="99"
          aria-label="Intervalo da repetição"
          :value="rule.interval || 1"
          @change="changeInterval(($event.target as HTMLInputElement).value)"
        />
        <span>{{ intervalUnit(rule) }}</span>
      </label>

      <template v-if="isWeeklyGoal(rule)">
        <div class="rule-line">
          <span class="rule-label">Meta</span>
          <div class="days" role="group" aria-label="Vezes por semana">
            <button
              v-for="n in 7"
              :key="n"
              type="button"
              class="day-chip"
              :class="{ 'is-active': timesPerWeek(rule) === n }"
              :aria-pressed="timesPerWeek(rule) === n"
              :aria-label="`${n} ${n === 1 ? 'vez' : 'vezes'} por semana`"
              @click="change({ timesPerWeek: n })"
            >
              {{ n }}x
            </button>
          </div>
        </div>
        <p class="rule-hint">
          Em qualquer dia, de segunda a domingo. Dia livre não conta como falha: só a semana que terminar
          abaixo da meta.
        </p>
      </template>

      <div v-if="usesWeekdays(rule)" class="rule-line">
        <span class="rule-label">Nos dias</span>
        <div class="days" role="group" aria-label="Dias da semana">
          <button
            v-for="day in HABIT_WEEKDAYS"
            :key="day.value"
            type="button"
            class="day-chip"
            :class="{ 'is-active': rule.daysOfWeek?.includes(day.value) }"
            :aria-pressed="Boolean(rule.daysOfWeek?.includes(day.value))"
            :aria-label="day.name"
            @click="toggleDay(day.value)"
          >
            {{ day.short }}
          </button>
        </div>
      </div>

      <label class="rule-line">
        <span class="rule-label">Até</span>
        <input
          class="rule-input"
          type="date"
          aria-label="Data final da repetição"
          :value="ruleDay(rule.endDate)"
          @change="setEnd(($event.target as HTMLInputElement).value)"
        />
        <span v-if="!rule.endDate" class="rule-note">sem data final</span>
      </label>

      <div v-if="!isWeeklyGoal(rule)" class="rule-line">
        <span class="rule-label">Exceto em</span>
        <input v-model="newException" class="rule-input" type="date" aria-label="Data a pular" />
        <button type="button" class="rule-btn" :disabled="!newException" @click="addException">
          Adicionar
        </button>
      </div>
      <ul v-if="exceptions.length" class="exceptions" aria-label="Datas que o hábito pula">
        <li v-for="day in exceptions" :key="day">
          {{ dayLabel(day) }}
          <button type="button" :aria-label="`Tirar ${dayLabel(day)}`" @click="removeException(day)">
            ×
          </button>
        </li>
      </ul>

      <div class="rule-line">
        <span class="rule-label">Lembrete</span>
        <select v-model="reminder" class="rule-input" aria-label="Lembrete do hábito">
          <option value="default">Como nas configurações</option>
          <option value="off">Não lembrar</option>
          <option value="on">{{ isWeeklyGoal(rule) ? 'Sem dia de folga, às' : 'No dia, às' }}</option>
        </select>
        <input
          v-if="reminder === 'on'"
          class="rule-input"
          type="time"
          aria-label="Hora do lembrete do hábito"
          :value="reminderTime"
          @change="setReminderTime(($event.target as HTMLInputElement).value)"
        />
      </div>
      <p v-if="reminder === 'on' && isWeeklyGoal(rule)" class="rule-hint">
        Toca nos dias em que não sobra mais folga para bater a meta, mesmo no seu horário de silêncio.
      </p>
      <p v-else-if="reminder === 'on'" class="rule-hint">Toca mesmo no seu horário de silêncio.</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  DEFAULT_TIMES_PER_WEEK,
  HABIT_WEEKDAYS,
  dayLabel,
  intervalUnit,
  isWeeklyGoal,
  ruleDay,
  shortRuleLabel,
  timesPerWeek,
  usesWeekdays,
} from '~/composables/utils/habitRule';
import { useTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import type { RecurringRule, TaskLike } from '~/models/Task';

// `seriesScope` só existe na tela: diz para onde vai o "Salvar" (ver `useTaskActions`).
const props = defineProps<{ task: TaskLike; isSeries: boolean }>();
const { edit } = useTaskDraft(() => props.task);

const SCOPES = [
  { value: 'one', label: 'Só esta vez' },
  { value: 'series', label: 'Toda a série' },
] as const;

const rule = computed<Partial<RecurringRule>>(() => props.task.recurringRule ?? {});
const scope = computed({
  get: () => props.task.seriesScope ?? 'one',
  set: (value: 'one' | 'series') => edit({ seriesScope: value }),
});
const locked = computed(() => props.isSeries && scope.value !== 'series');

function change(patch: Record<string, unknown>) {
  edit({ recurringRule: { ...props.task.recurringRule, ...patch } });
}

// trocar a frequência leva embora o que ela não usa: sem isso, um "Diário" guardaria os dias do "Semanal"
watch(
  () => rule.value.frequency,
  () => {
    const patch: Record<string, unknown> = {};
    if (!usesWeekdays(rule.value) && rule.value.daysOfWeek?.length) patch.daysOfWeek = undefined;
    if (!intervalUnit(rule.value) && (rule.value.interval ?? 1) !== 1) patch.interval = 1;
    if (isWeeklyGoal(rule.value)) {
      if (!rule.value.timesPerWeek) patch.timesPerWeek = DEFAULT_TIMES_PER_WEEK;
      if (rule.value.exceptions?.length) patch.exceptions = undefined;
    } else if (rule.value.timesPerWeek) {
      patch.timesPerWeek = undefined;
      patch.goalSince = undefined;
    }
    if (Object.keys(patch).length) change(patch);
  },
);

function changeInterval(value: string) {
  change({ interval: Math.min(99, Math.max(1, Math.round(Number(value)) || 1)) });
}

function toggleDay(day: number) {
  const days: number[] = rule.value.daysOfWeek ?? [];
  change({
    daysOfWeek: days.includes(day)
      ? days.filter((d) => d !== day)
      : [...days, day].sort((a, b) => a - b),
  });
}

function setEnd(day: string) {
  change({ endDate: day || undefined });
}

const newException = ref('');
const exceptions = computed(() =>
  ((rule.value.exceptions ?? []) as unknown[]).map(ruleDay).filter(Boolean).sort(),
);
function setExceptions(days: string[]) {
  change({ exceptions: [...new Set(days)].sort().map((date) => ({ date })) });
}
function addException() {
  if (!newException.value) return;
  setExceptions([...exceptions.value, newException.value]);
  newException.value = '';
}
function removeException(day: string) {
  setExceptions(exceptions.value.filter((d) => d !== day));
}

const reminder = computed({
  get: () => {
    const own = props.task.habitReminder;
    if (!own) return 'default';
    return own.enabled ? 'on' : 'off';
  },
  set: (value: string) => {
    // `null` apaga o lembrete próprio no servidor
    if (value === 'default') edit({ habitReminder: null });
    else if (value === 'off') edit({ habitReminder: { enabled: false } });
    else edit({ habitReminder: { enabled: true, hour: 9 } });
  },
});
const reminderTime = computed(() => {
  const { hour = 9, minute = 0 } = props.task.habitReminder ?? {};
  return [hour, minute].map((part) => String(part).padStart(2, '0')).join(':');
});
function setReminderTime(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  // campo apagado: fica a hora que já valia
  if (value) edit({ habitReminder: { enabled: true, hour, minute } });
}
</script>

<style scoped>
.habit-rule {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1.5px solid rgba(92, 58, 30, 0.3);
  border-radius: 9px;
  background: rgba(92, 58, 30, 0.07);
  color: #3e2207;
  font-family: 'Irish Grover', cursive;
  font-size: 0.85rem;
}

.rule-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.rule-label {
  flex: 0 0 4.6rem;
}

.rule-hint {
  margin: 0;
}

.rule-note {
  color: #5c3a1e;
}

.rule-input {
  min-width: 0;
  padding: 3px 7px;
  border: 1.5px solid rgba(92, 58, 30, 0.42);
  border-radius: 7px;
  background: rgba(253, 246, 226, 0.75);
  color: #3a1c08;
  font: inherit;
}

.rule-input.is-number {
  width: 3.8rem;
}

.scope,
.days {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.scope-pill,
.day-chip,
.rule-btn {
  padding: 4px 9px;
  border: 1.5px solid rgba(92, 58, 30, 0.42);
  border-radius: 7px;
  background: rgba(253, 246, 226, 0.6);
  color: #4a2810;
  font: inherit;
  cursor: pointer;
}

.day-chip {
  padding: 4px 7px;
}

.scope-pill:hover:not(.is-active),
.day-chip:hover:not(.is-active),
.rule-btn:hover:not(:disabled) {
  background: rgba(253, 246, 226, 0.95);
}

.scope-pill.is-active,
.day-chip.is-active {
  border-color: #5a2806;
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
}

.rule-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.habit-rule :focus-visible {
  outline: 2px solid #6e3208;
  outline-offset: 2px;
}

.exceptions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.exceptions li {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 4px 1px 9px;
  border: 1px solid rgba(92, 58, 30, 0.35);
  border-radius: 999px;
  background: rgba(253, 246, 226, 0.7);
}

.exceptions button {
  width: 1.4rem;
  height: 1.4rem;
  border: 0;
  background: transparent;
  color: #7c2d12;
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
}
</style>
