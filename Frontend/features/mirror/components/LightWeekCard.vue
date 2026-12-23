<template>
  <div v-if="week.active" class="card light-week">
    <strong>Semana leve até {{ dayLabel(week.active.to) }}</strong>
    <p>
      Cabe {{ Math.round(week.active.factor * 100) }}% do normal no Plano do dia. Suas tarefas e prazos
      continuam iguais.
    </p>
    <div class="actions">
      <button type="button" class="link" :disabled="busy" @click="choose('end')">
        Encerrar a semana leve
      </button>
    </div>
    <p v-if="failed" class="hint" role="status">Não foi possível guardar agora.</p>
  </div>
  <div v-else-if="week.offer && isOn('light-week') && help === 'light-week'" class="card light-week">
    <strong>Quer fazer uma semana leve?</strong>
    <p v-if="week.offer.reason === 'streak'">Suas últimas três semanas ficaram acima do costume.</p>
    <p>
      Por {{ week.offer.days }} dias, cabe {{ Math.round((1 - week.offer.factor) * 100) }}% menos
      trabalho no Plano do dia. Nenhuma tarefa é adiada ou apagada, e dá para encerrar quando quiser.
    </p>
    <div class="actions">
      <button type="button" class="btn" :disabled="busy" @click="choose('accept')">
        Fazer uma semana leve
      </button>
      <button type="button" class="link" :disabled="busy" @click="choose('decline')">Agora não</button>
      <WhyLink id="light-week" />
    </div>
    <p v-if="failed" class="hint" role="status">Não foi possível guardar agora.</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useHelpOffer } from '~/composables/useHelpOffer';
import { useSuggestions } from '~/composables/useSuggestions';
import { useApi } from '~/composables/api/useApi';
import { dayLabel, type LightWeekView } from '~/features/mirror/utils/load';

const { isOn } = useSuggestions();
/** Num dia ruim, uma oferta por vez. */
const { help } = useHelpOffer();

defineProps<{ week: LightWeekView }>();
const emit = defineEmits<{ change: [week: LightWeekView] }>();

const busy = ref(false);
const failed = ref(false);

async function choose(choice: 'accept' | 'decline' | 'end') {
  busy.value = true;
  const { data, error } = await useApi('/mirror/light-week').post({ choice });
  busy.value = false;
  failed.value = !!error || !data;
  if (!failed.value) emit('change', data as LightWeekView);
}
</script>

<style scoped src="./mirrorPanel.css"></style>
