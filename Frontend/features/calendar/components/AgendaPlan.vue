<template>
  <!-- Plano do dia selecionado: o que fazer primeiro, em risco, blocos e a lista do dia (pelas regras do servidor) -->
  <div class="plan" aria-label="Plano do dia">
    <WeekPriorities class="week" />
    <p v-if="plan.away" class="empty">
      Você está fora até {{ shortDay(plan.away.to) }}. Nada vence nem é cobrado.
    </p>
    <p v-else-if="isEmpty" class="empty">
      Nada pede pressa neste dia. Aproveite para adiantar o que quiser.
    </p>

    <HeldHeavyLine class="more held" :light="plan.lightDay" />
    <RecoveryDayLine class="more held" :cycle-day="plan.cycleDay" :light="plan.lightDay" />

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
      <WhyLink v-if="fromCycle" id="cycle-plan" />
      <WhyLink v-if="fromFlow && plan.flowHint" id="flow-leveling" :detail="plan.flowHint.detail" />
      <button
        v-if="settings.dayPlanAiEnabled"
        type="button"
        class="more"
        :disabled="explaining"
        @click="explain"
      >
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

    <button type="button" class="open-day" title="Abrir o dia (tecla H)" @click="openDay">
      Abrir o dia ⏳
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, toRef } from 'vue';
import { useRouter } from 'vue-router';
import WhyLink from '~/components/shared/WhyLink.vue';
import HeldHeavyLine from '~/features/durability/components/HeldHeavyLine.vue';
import RecoveryDayLine from '~/features/mirror/components/RecoveryDayLine.vue';
import WeekPriorities from '~/features/planning/components/WeekPriorities.vue';
import { useDayPlan } from '~/composables/useDayPlan';
import { useSettings } from '~/composables/useSettings';
import { notify } from '~/composables/ui/useNotice';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import type { RiskItem } from '~/composables/utils/dayPlan';
import { useTaskStore } from '~/stores/task';

const props = defineProps<{ day: string }>();

const taskStore = useTaskStore();
const { effective: settings } = useSettings();
// o plano completo (janelas, orçamento, alocação) mora na tela do dia; aqui fica só o resumo
const router = useRouter() as ReturnType<typeof useRouter> | undefined;
const { plan, explanation, explainNote, explaining, explain } = useDayPlan(toRef(props, 'day'));

const isEmpty = computed(() => !plan.value.top.length && !plan.value.risks.length);
/** Alguma tarefa subiu por causa do plano de algumas semanas? */
const fromCycle = computed(() => plan.value.top.some(({ reasons }) => reasons.includes('Do seu plano')));
/** Alguma tarefa subiu pelo nivelamento dinâmico de Flow? */
const fromFlow = computed(() =>
  plan.value.top.some(({ reasons }) =>
    reasons.some((r) => r === 'Desafio na medida' || r === 'Mais leve para o ritmo atual'),
  ),
);
const openDay = () => void router?.push('/day');

const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;
async function reschedule(risk: RiskItem) {
  const saved = await taskStore.updateTask(risk.task._id, {
    deadline: dayToDeadline(risk.suggestedDay),
  });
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

.week {
  --wp-gap: 0.2cqw;
  font-size: max(10px, 0.8cqw);
  line-height: 1.3;
  color: #f3dcaa;
  text-shadow: 0 1px 0 rgba(30, 12, 2, 0.8);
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
/* só o convite é sublinhado, não a frase */
.held {
  margin: 0;
  text-align: left;
  text-decoration: none;
}
.open-day {
  align-self: stretch;
  padding: 0.5cqw 0.8cqw;
  border: 1px solid #5a3510;
  border-radius: 0.4cqw;
  background: #c8923a;
  color: #2a1204;
  font-size: max(11px, 0.85cqw);
  font-weight: 700;
  cursor: pointer;
}

.open-day:hover,
.open-day:focus-visible {
  filter: brightness(1.1);
}
</style>
