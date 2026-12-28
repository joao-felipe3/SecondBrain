<template>
  <!-- Sono e passos do Health Connect (ADR-048). Só aparece no app Android. -->
  <section v-if="state?.available" class="phone-health" aria-labelledby="phone-health-title">
    <h3 id="phone-health-title" class="title">Sono e passos</h3>
    <p class="note">
      O app lê o que a pulseira gravou no Health Connect e já marca o sono no check-in. Ao servidor vão
      só a duração do sono e a hora em que você acordou; os passos ficam no celular.
    </p>
    <button v-if="state.on" type="button" class="action" @click="turn(false)">Parar de usar</button>
    <button v-else type="button" class="action" @click="turn(true)">Usar sono e passos</button>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { phoneHealth, usePhoneHealth, type PhoneHealthStatus } from '~/composables/utils/phoneHealth';

const health = phoneHealth();
const { sync } = usePhoneHealth();
const state = ref<PhoneHealthStatus | null>(null);

async function turn(on: boolean) {
  if (!health) return;
  state.value = on ? await health.enable() : await health.disable();
  await sync();
}

onMounted(async () => {
  if (health) state.value = await health.status();
});
</script>

<style scoped>
.phone-health {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-top: 16px;
}
.title {
  font-size: 1.05rem;
  font-weight: 500;
}
.note {
  opacity: 0.8;
  font-size: 0.9rem;
}
.action {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid currentcolor;
  border-radius: 8px;
}
</style>
