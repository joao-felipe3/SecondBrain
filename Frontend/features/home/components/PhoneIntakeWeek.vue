<!-- A semana em resumo: quantas refeições foram registradas por dia e a média das vitaminas e dos minerais. -->
<template>
  <PhoneAcademyBottom title="Média da semana" close-text="" @close="$emit('close')">
    <p class="lf-small sub">{{ week.loggedDaysCount }} de {{ week.totalDays }} dias com registro</p>
    <ol class="days">
      <li v-for="(day, i) in week.days" :key="day.date" :class="{ off: day.status === 'no_data' }">
        {{ DAY_LETTERS[i] }}<b>{{ day.status === 'logged' ? day.mealsCount : '–' }}</b>
      </li>
    </ol>
    <p class="lf-small">Refeições registradas por dia. Dia vazio não conta como zero.</p>
    <template v-if="!numberless">
      <div class="hp-facts">
        <p v-for="item in week.averages" :key="item.key">
          <span>{{ item.label }}</span>
          <strong>
            {{
              item.dailyAverage === null
                ? 'sem dado'
                : `${numberText(item.dailyAverage)} ${item.unit} por dia`
            }}
          </strong>
        </p>
      </div>
      <p class="tp-tip">
        <span>
          {{ Math.round(week.reliableDataPercent) }}% dos alimentos tinham esses dados. É uma ideia
          geral, não um exame.
        </span>
      </p>
    </template>
    <button type="button" class="lf-plain" @click="$emit('close')">Fechar</button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { DAY_LETTERS } from '~/features/training/phoneTraining';
import type { WeeklyMicronutrientsSummary } from '../kitchen.types';
import { numberText } from '../phoneHousePages';
import './PhoneHousePages.css';

defineProps<{ week: WeeklyMicronutrientsSummary; numberless: boolean }>();
defineEmits<{ close: [] }>();
</script>

<style scoped>
.sub {
  margin-top: -6px;
}

.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 5px;
}

.days li {
  padding: 6px 0;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  color: #6d4c2c;
  font: 500 0.7rem/1.25 var(--font-guild-body);
  text-align: center;
}

.days b {
  display: block;
  color: #3a2412;
  font-size: 0.95rem;
}

.days .off {
  background: none;
  border-style: dashed;
}

@media (max-height: 780px) {
  .hp-facts > * {
    min-height: 32px;
  }
}
</style>
