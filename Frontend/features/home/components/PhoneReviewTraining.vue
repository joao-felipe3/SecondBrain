<!-- A comida da semana junto do treino: o fôlego de hoje, quanto cozinhar e onde falta comida perto de um treino. -->
<template>
  <PhoneAcademyBottom title="Comida e treino" close-text="" @close="$emit('close')">
    <template v-if="impact">
      <div v-if="impact.hasTraining" class="facts">
        <p>
          <b>{{ Math.round(impact.workCapacityFactor * 100) }}%</b>fôlego hoje
        </p>
        <p>
          <b>{{ impact.reservedMinutes }} min</b>para o treino
        </p>
        <p>
          <b>−{{ impact.energyCost }}</b
          >de Energia
        </p>
      </div>
      <p v-if="impact.avoidDeepFocusWindow" class="tp-tip">
        <PhoneHourglass />
        <span>
          Das {{ hourText(impact.avoidDeepFocusWindow.startMinute) }} às
          {{ hourText(impact.avoidDeepFocusWindow.endMinute) }}, prefira tarefas leves.
        </span>
      </p>
      <div v-if="impact.isRecoveryOrRestDay" class="tp-tip">
        <span>Hoje é descanso, e ele também faz parte do ciclo.</span>
        <button type="button" class="lf-plain" :disabled="busy" @click="$emit('rest', impact.date)">
          Descansei
        </button>
      </div>
    </template>

    <h3 class="lf-heading">Nesta semana</h3>
    <div class="tp-tip">
      <PhoneHouseMedal name="cauldron" />
      <span>
        <strong>{{ PREP[sync.prepRecommendation.level](sync.prepRecommendation.extraPortions) }}</strong>
        <br />{{ sync.prepRecommendation.message }}
      </span>
    </div>
    <ul v-if="sync.periWorkoutHints.length" class="hints">
      <li v-for="hint in sync.periWorkoutHints" :key="hint.sessionId">
        <PhoneTrainingShield tone="planned" />
        <span>
          <strong>{{ hint.sessionTitle }}</strong>
          <small class="lf-small">
            {{ dayShort(hint.date, today) }} às {{ hourText(hint.sessionMinute) }} ·
            {{ missingMeal(hint) || 'comida antes e depois' }}
          </small>
        </span>
        <em v-if="!missingMeal(hint)">pronto</em>
        <button
          v-else-if="hint.date >= today && slotForHint(hint, plan)"
          type="button"
          class="lf-plain"
          :aria-label="`Ajustar a comida: ${hint.sessionTitle}`"
          :disabled="busy"
          @click="$emit('fix', hint)"
        >
          Ajustar
        </button>
      </li>
    </ul>
    <p v-else class="lf-text">Nenhum treino marcado nesta semana.</p>
    <button type="button" class="lf-plain" @click="$emit('close')">Fechar</button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneHourglass from '~/features/training/components/PhoneHourglass.vue';
import PhoneTrainingShield from '~/features/training/components/PhoneTrainingShield.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { hourText } from '~/features/training/phoneTraining';
import type {
  CycleMealSync,
  CyclePrepRecommendation,
  PeriWorkoutMealHint,
  TrainingDayImpact,
} from '../health-review.types';
import { todayDateKeyLocal, type WeeklyMealPlan } from '../kitchen.types';
import { missingMeal, slotForHint } from '../phoneHousePages';
import { dayShort } from '../phoneKitchen';
import PhoneHouseMedal from './PhoneHouseMedal.vue';

defineProps<{
  sync: CycleMealSync;
  impact: TrainingDayImpact | null;
  plan: WeeklyMealPlan | null;
  busy: boolean;
}>();
defineEmits<{ close: []; rest: [date: string]; fix: [hint: PeriWorkoutMealHint] }>();
const today = todayDateKeyLocal();

const PREP: Record<CyclePrepRecommendation['level'], (extra: number) => string> = {
  boost: (extra) => `Cozinhe ${extra} porções a mais`,
  deload: () => 'Semana leve no treino',
  normal: () => 'Cozinhe o de sempre',
};
</script>

<style scoped>
.facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.facts p {
  padding: 8px 4px;
  border: 1.25px solid #c49a55;
  border-radius: 10px;
  background: #fffaf0;
  color: #6d4c2c;
  font-size: 0.74rem;
  text-align: center;
}

.facts b {
  display: block;
  color: #7a2416;
  font: 400 1.2rem/1.2 var(--font-guild-title);
}

.tp-tip {
  --medal: 36px;
}

.tp-tip .medal {
  margin: 3px 4px;
}

.hints {
  max-height: 32dvh;
  margin-top: -4px;
  overflow-y: auto;
  scrollbar-width: none;
}

.hints li {
  display: flex;
  gap: 11px;
  align-items: center;
  min-height: 56px;
  border-bottom: 1px solid #d3b27a88;
}

.hints li > svg {
  width: 32px;
  height: 40px;
}

.hints li > span {
  flex: 1;
  min-width: 0;
}

.hints strong {
  font-size: 0.86rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.hints em {
  color: #2f6b3c;
  font-size: 0.78rem;
  font-style: normal;
  font-weight: 600;
}

.hints .lf-plain {
  flex: none;
  min-height: 44px;
  padding: 0 12px;
  font-size: 0.8rem;
}
</style>
