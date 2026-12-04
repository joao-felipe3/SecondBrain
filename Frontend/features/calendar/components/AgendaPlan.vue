<template>
  <!-- Plano do dia selecionado: o que fazer primeiro, em risco, blocos e a lista do dia (pelas regras do servidor) -->
  <div class="plan" aria-label="Plano do dia">
    <p v-if="isEmpty" class="empty">Nada pede pressa neste dia. Aproveite para adiantar o que quiser.</p>

    <section v-if="plan.blocks.length" class="section" aria-label="Blocos sugeridos">
      <h3 class="heading">Blocos sugeridos</h3>
      <p class="note">{{ capacityPomodoros }} pomodoros de capacidade; nada é agendado.</p>
      <ul class="cards">
        <li v-for="block in plan.blocks" :key="block.task._id" class="card">
          <span class="name">{{ block.task.name }}</span>
          <span class="chip"
            >{{ block.pomodoros }} {{ block.pomodoros === 1 ? 'pomodoro' : 'pomodoros' }}</span
          >
          <button v-if="canStart" type="button" class="action" @click="start(block.task)">
            Iniciar
          </button>
        </li>
      </ul>
    </section>

    <section v-if="plan.top.length" class="section" aria-label="Para o dia">
      <h3 class="heading">Para fazer primeiro</h3>
      <p v-if="explanation?.summary" class="note">✨ {{ explanation.summary }}</p>
      <p v-if="explainNote" class="note" role="status">{{ explainNote }}</p>
      <ul class="cards">
        <li v-for="item in plan.top" :key="item.task._id" class="card">
          <span class="name">{{ item.task.name }}</span>
          <span v-for="reason in item.reasons" :key="reason" class="chip">{{ reason }}</span>
          <span v-if="explanation?.whyById[item.task._id]" class="why">
            {{ explanation.whyById[item.task._id] }}
          </span>
        </li>
      </ul>
      <button type="button" class="more" :disabled="explaining" @click="explain">
        {{ explaining ? 'Pensando…' : '✨ Explicar com IA' }}
      </button>
    </section>

    <section v-if="plan.risks.length" class="section" aria-label="Em risco">
      <h3 class="heading">Em risco</h3>
      <ul class="cards">
        <li v-for="risk in plan.risks" :key="risk.task._id" class="card card--risk">
          <span class="name">{{ risk.task.name }}</span>
          <span class="chip chip--risk">{{ risk.reason }}</span>
          <button type="button" class="action" @click="reschedule(risk)">
            Replanejar para {{ shortDay(risk.suggestedDay) }}
          </button>
        </li>
      </ul>
    </section>

    <section v-if="plan.today.shown.length" class="section" aria-label="A fazer no dia">
      <h3 class="heading">No dia</h3>
      <ul class="cards">
        <li v-for="item in visibleToday" :key="item.task._id" class="card">
          <span class="name">{{ item.task.name }}</span>
        </li>
      </ul>
      <button v-if="plan.today.hidden.length" type="button" class="more" @click="showAll = !showAll">
        {{ showAll ? 'Mostrar menos' : `mais ${plan.today.hidden.length}` }}
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, toRef } from 'vue';
import { useDayPlan } from '~/composables/useDayPlan';
import { usePomodoro } from '~/composables/usePomodoro';
import { playTask } from '~/composables/usePlayTask';
import { notify } from '~/composables/ui/useNotice';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { MINUTES_PER_POMODORO, type RiskItem } from '~/composables/utils/dayPlan';
import { useTaskStore } from '~/stores/task';

const props = defineProps<{ day: string }>();

const taskStore = useTaskStore();
const pomodoro = usePomodoro();
const { plan, explanation, explainNote, explaining, explain } = useDayPlan(toRef(props, 'day'));

const showAll = ref(false);
const visibleToday = computed(() =>
  showAll.value ? [...plan.value.today.shown, ...plan.value.today.hidden] : plan.value.today.shown,
);
const capacityPomodoros = computed(() => Math.floor(plan.value.capacityMinutes / MINUTES_PER_POMODORO));
const isEmpty = computed(
  () => !plan.value.top.length && !plan.value.risks.length && !plan.value.today.shown.length,
);
/** só oferece iniciar com nenhuma sessão rodando (o painel do pomodoro cuida da troca) */
const canStart = computed(() => pomodoro.isIdle.value);

const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;
const start = (task: any) => void playTask(task);

async function reschedule(risk: RiskItem) {
  const saved = await taskStore.updateTask(risk.task._id, {
    deadline: dayToDeadline(risk.suggestedDay),
  } as any);
  notify(
    saved
      ? `“${risk.task.name}” foi para ${shortDay(risk.suggestedDay)}.`
      : 'Não foi possível replanejar a tarefa.',
    saved ? 'success' : 'error',
  );
}
</script>

<style scoped>
.plan {
  display: flex;
  flex-direction: column;
  gap: 0.7cqw;
}

.heading {
  margin: 0 0 0.3cqw;
  font-size: max(10px, 0.85cqw);
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #f3dcaa;
  text-shadow: 0 1px 0 rgba(30, 12, 2, 0.8);
}

.note,
.empty {
  margin: 0 0 0.3cqw;
  font-size: max(10px, 0.75cqw);
  font-style: italic;
  line-height: 1.35;
  color: rgba(243, 220, 170, 0.8);
}

.cards {
  display: flex;
  flex-direction: column;
  gap: 0.45cqw;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* bilhete de pergaminho, como as notas da agenda */
.card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25cqw 0.35cqw;
  padding: 0.45cqw 0.5cqw;
  border: 1px solid rgba(80, 40, 10, 0.55);
  border-radius: 0.15cqw;
  background: linear-gradient(170deg, #f6e4b6 0%, #ecd29a 100%);
  color: #3a2410;
  box-shadow: 0 0.2cqw 0.4cqw rgba(0, 0, 0, 0.35);
}

.card--risk {
  border-color: rgba(142, 20, 8, 0.7);
}

.name {
  flex: 1 1 100%;
  font-size: max(10px, 0.8cqw);
  font-weight: 700;
  line-height: 1.2;
}

.chip {
  padding: 0 0.4cqw;
  border: 1px solid rgba(80, 40, 10, 0.5);
  border-radius: 999px;
  background: rgba(214, 178, 110, 0.45);
  font-size: max(9px, 0.62cqw);
}

.chip--risk {
  border-color: rgba(142, 20, 8, 0.65);
  background: rgba(190, 70, 50, 0.22);
  color: #6c0f06;
}

.action {
  padding: 0.15cqw 0.7cqw;
  border: 0;
  background: linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  color: #f8e3b4;
  font: inherit;
  font-size: max(9px, 0.66cqw);
  cursor: pointer;
}

.action:hover {
  filter: brightness(1.15);
}

.why {
  flex: 1 1 100%;
  font-size: max(9px, 0.66cqw);
  font-style: italic;
  line-height: 1.3;
}

.more:disabled {
  opacity: 0.6;
  cursor: default;
}

.more {
  margin-top: 0.3cqw;
  border: 0;
  background: none;
  color: #f3dcaa;
  font: inherit;
  font-size: max(10px, 0.72cqw);
  text-decoration: underline;
  cursor: pointer;
}
</style>
