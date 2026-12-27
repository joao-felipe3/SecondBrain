<!-- Como o Guardião está agora, com a pausa à mão. -->
<template>
  <section class="status" aria-label="O Guardião agora">
    <div class="line">
      <p class="status-name" role="status">
        <span class="dot" :class="`is-${status.tone}`" aria-hidden="true"></span>{{ status.name }}
      </p>
      <button type="button" class="btn" :disabled="busy" @click="attempt(() => togglePause(!isPaused))">
        {{ isPaused ? 'Voltar a observar' : 'Pausar' }}
      </button>
    </div>
    <p v-if="status.why" class="note">{{ status.why }}</p>
    <p v-if="active && !isPaused" class="note">
      Com o contrato valendo, mais de 1 minuto de pausa conta como quebra.
    </p>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>
    <button v-if="isEnabled && !isPaused" type="button" :class="isPhone ? 'btn' : 'link'" @click="log">
      Registrar contexto agora
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useMonitoring } from '~/composables/useMonitoring';
import { useSourceLock } from '~/composables/useSourceLock';
import { useAttempt } from '~/features/monitoring/composables/useAttempt';
import { useFocusContracts } from '~/features/monitoring/composables/useFocusContracts';

const { isEnabled, isPaused, togglePause, askNow, closeDrawer } = useMonitoring();
const { lock } = useSourceLock();
const { active } = useFocusContracts();
const { isPhone } = usePhoneLayout();
const { busy, error, attempt } = useAttempt();

/** O que o computador contou na última conversa; sem notícia dele, vale só a pausa daqui. */
const status = computed<{ tone: 'on' | 'off' | 'warn'; name: string; why?: string }>(() => {
  const guardian = lock.value?.guardian;
  if (isPaused.value) return { tone: 'off', name: 'Pausado', why: 'Nada é contado nem aparece.' };
  if (guardian && !guardian.connected)
    return {
      tone: 'warn',
      name: 'Guardião fechado',
      why: 'Ele só observa com o programa aberto no computador.',
    };
  if (guardian?.paused)
    return {
      tone: 'off',
      name: 'Pausado no computador',
      why: 'Para voltar, use o ícone dele ao lado do relógio do Windows.',
    };
  if (guardian?.extension === false)
    return {
      tone: 'warn',
      name: 'Observando',
      why: 'A extensão do navegador não responde: ele vê os programas, mas não os sites.',
    };
  return { tone: 'on', name: 'Observando' };
});

/** Quem pergunta é a pílula da Vigília, atrás desta folha. */
function log() {
  closeDrawer();
  askNow();
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.status > * + * {
  margin-top: 0.4rem;
}

.line {
  justify-content: space-between;
}

.status-name {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin: 0;
  font-weight: 600;
}

.dot {
  flex: none;
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 50%;
}

.dot.is-on {
  background: #2f7d46;
}

.dot.is-warn {
  background: #b26a00;
}

/* vazado: a pausa não se confunde com os outros nem sem a cor */
.dot.is-off {
  border: 2px solid var(--ink-soft);
}
</style>
