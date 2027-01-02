<!-- O dia de cozinhar no celular: quando é, os passos em ordem e os lembretes da noite anterior. -->
<template>
  <PhoneAcademyPage
    title="Dia de cozinhar"
    :sub="steps.length ? `${done} de ${steps.length} passos` : 'Sem receitas'"
    art="market-cook"
    back-label="Voltar ao Mercado"
    @close="$emit('close')"
  >
    <template #top><PhoneMarketWeek :market="market" :marks="marks" /></template>

    <p v-if="!prepPlan" class="lf-text">{{ loading ? 'Acendendo o fogo…' : 'O plano não abriu.' }}</p>
    <div v-else-if="!steps.length" class="lf-blank">
      <PhoneMarketMedal name="cauldron" />
      <p>
        <strong>Nada para cozinhar</strong>
        Os passos saem das receitas do cardápio desta semana. Ponha um prato lá e volte aqui.
      </p>
    </div>
    <template v-else>
      <div class="when">
        <PhoneMarketMedal name="cauldron" />
        <p>
          <strong>{{ day }}, às {{ hourText(prepPlan.startMinute) }}</strong>
          <span class="lf-small">{{ lengthText(prepPlan.durationMinutes) }} · {{ place }}</span>
        </p>
        <button type="button" class="lf-plain" @click="sheet = 'when'">Mudar</button>
      </div>
      <section v-for="group in groups" :key="group.id" class="mk-group">
        <h3 class="lf-heading">
          {{ group.label }} <small>{{ group.minutes }} min</small>
        </h3>
        <ul class="mk-rows">
          <li v-for="step in group.steps" :key="step.id">
            <PhoneMarketCheck
              :on="step.done"
              :label="`${group.label}: ${step.recipeTitle}`"
              @toggle="checkStep(step.id, $event)"
            />
            <div class="mk-line" :class="{ 'is-done': step.done }">
              <span>
                <strong>{{ step.recipeTitle }}</strong>
                <small class="is-long">{{ stepLine(step) }}</small>
              </span>
              <em class="is-light">{{ step.estimatedMinutes }} min</em>
            </div>
          </li>
        </ul>
      </section>
    </template>

    <template v-if="prepPlan" #foot>
      <button type="button" class="hp-line" @click="sheet = 'reminders'">
        <PhoneMarketMedal name="lantern" />
        <span>
          <strong>Lembretes da véspera</strong>
          <small>{{ nextReminder }}</small>
        </span>
        <i aria-hidden="true">›</i>
      </button>
      <button type="button" class="lf-plain" :disabled="busy" @click="rebuild">
        Refazer pelo cardápio
      </button>
    </template>

    <PhoneCookWhen
      v-if="sheet === 'when' && prepPlan"
      :plan="prepPlan"
      :market="market"
      :marks="marks"
      @close="sheet = ''"
    />
    <PhoneMarketReminders
      v-else-if="sheet === 'reminders'"
      :rows="reminders"
      :market="market"
      :marks="marks"
      @close="sheet = ''"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import '~/features/home/components/PhoneHousePages.css';
import { todayDateKeyLocal } from '~/features/home/kitchen.types';
import { dayShort } from '~/features/home/phoneKitchen';
import { hourText } from '~/features/training/phoneTraining';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import { cookGroups, lengthText, stepLine, type ReminderRow } from '../phoneMarket';
import PhoneCookWhen from './PhoneCookWhen.vue';
import PhoneMarketCheck from './PhoneMarketCheck.vue';
import PhoneMarketMedal from './PhoneMarketMedal.vue';
import PhoneMarketReminders from './PhoneMarketReminders.vue';
import PhoneMarketWeek from './PhoneMarketWeek.vue';
import './PhoneMarket.css';

// o Mercado entrega as mesmas peças a todas as páginas; as que esta não usa não viram atributo do HTML
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
  reminders: ReminderRow[];
}>();
defineEmits<{ close: [] }>();
const { prepPlan, loading, busy, generatePrepPlan } = props.market;
const { steps, checkStep, enqueue } = props.marks;

const sheet = ref<'' | 'when' | 'reminders'>('');
const today = todayDateKeyLocal();
const groups = computed(() => cookGroups(steps.value));
const done = computed(() => steps.value.filter((step) => step.done).length);
const day = computed(() => dayShort(prepPlan.value!.prepDate, today));
const place = computed(() => {
  const plan = prepPlan.value!;
  if (plan.prepDate < today && done.value < steps.value.length) return 'o dia já passou';
  return plan.routineCommitmentId ? 'já na sua rotina' : 'fora da rotina';
});
const nextReminder = computed(() => {
  const row = props.reminders.find((one) => one.open);
  return row ? `${row.when}: ${row.title}` : 'Nenhum pela frente. Toque para criar um.';
});

function rebuild() {
  const plan = prepPlan.value!;
  // com a hora reservada, a duração não muda sozinha: a rotina ficaria com outra
  const length = plan.routineCommitmentId ? { durationMinutes: plan.durationMinutes } : {};
  return enqueue(() => generatePrepPlan(length));
}
</script>

<style scoped>
.when {
  --medal: 42px;
  display: flex;
  gap: 15px;
  align-items: center;
  padding: 9px 11px 9px 14px;
  border: 1.25px solid #c49a55;
  border-radius: 10px;
  background: #fffaf0aa;
}

.when p {
  flex: 1;
  min-width: 0;
}

.when strong {
  display: block;
  font-size: 0.93rem;
  line-height: 1.3;
}

.when .lf-plain {
  min-height: 44px;
  font-size: 0.82rem;
}

@media (max-height: 780px) {
  .when {
    --medal: 34px;
    padding-block: 6px;
  }
}
</style>
