<!-- O Guardião neste celular (ADR-045). Só aparece dentro do app Android. -->
<template>
  <div v-if="guardian && state" class="phone-guardian">
    <h3 class="title">Guardião neste celular</h3>
    <p class="note">
      Num foco, numa pausa ou por uma regra sua, abrir um app das fontes de dopamina mostra a sua
      intenção. Usa as mesmas listas, regras e horários do computador. Também conta as cotas e vale para
      a trava, o contrato e a escalada.
    </p>

    <template v-if="!state.on">
      <button v-if="!state.usage" type="button" class="action" @click="ask('usage')">
        1. Deixar ver qual app está aberto
      </button>
      <button v-if="!state.overlay" type="button" class="action" @click="ask('overlay')">
        2. Deixar aparecer sobre outros apps
      </button>
      <button
        type="button"
        class="action"
        :disabled="busy || !state.usage || !state.overlay"
        @click="turnOn"
      >
        Ligar o Guardião
      </button>
    </template>
    <template v-else>
      <p class="note">
        <strong>{{ state.needsLogin ? 'Precisa ligar de novo' : 'Ligado' }}</strong>
      </p>
      <label v-if="state.hero !== undefined" class="note hero">
        <input type="checkbox" :checked="state.hero" @change="showHero" />
        Herói flutuante durante o foco
      </label>
      <button type="button" class="action" :disabled="busy" @click="turnOff">Desligar</button>
    </template>
    <template v-if="state.sites === false">
      <p class="note">
        Para cobrir também os sites no Chrome, o Android pede a Acessibilidade, uma permissão forte: o
        app lê só o endereço na barra do Chrome, e ele não sai do celular.
      </p>
      <button type="button" class="action" @click="ask('sites')">Cobrir sites no Chrome</button>
    </template>
    <p v-else-if="state.sites" class="note">Os sites no Chrome também são cobertos.</p>
    <p v-if="state.on && state.contract" class="note">
      Há um contrato de foco valendo: desligar o Guardião agora fica registrado como quebra.
    </p>
    <p v-if="problem" class="note" role="alert">{{ problem }}</p>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';
import { phoneGuardian, type PhoneGuardianStatus } from '~/composables/utils/phoneGuardian';

const guardian = phoneGuardian();
const { post, fetch } = useApiFetch();
const state = ref<PhoneGuardianStatus | null>(null);
const busy = ref(false);
const problem = ref('');

async function refresh() {
  if (guardian) state.value = await guardian.status();
}

const ask = (permission: 'usage' | 'overlay' | 'sites') => guardian?.ask({ permission });

async function showHero(event: Event) {
  await guardian?.hero({ on: (event.target as HTMLInputElement).checked });
  await refresh();
}

/** O Guardião roda sem a sessão da tela: ele ganha uma credencial própria, que pode ser cancelada. */
async function turnOn() {
  if (!guardian) return;
  busy.value = true;
  problem.value = '';
  try {
    const device = await post<{ id: string; token: string }>('/auth/devices', { name: 'Celular' });
    await guardian.start({ userId: getUserId(), token: device.token, deviceId: device.id });
  } catch (error) {
    // servidor sem login (no computador): não há credencial para criar
    if ((error as { statusCode?: number })?.statusCode === 409)
      await guardian.start({ userId: getUserId() });
    else problem.value = 'Não deu para ligar agora. Confira a conexão com o servidor.';
  } finally {
    busy.value = false;
    await refresh();
  }
}

async function turnOff() {
  if (!guardian) return;
  busy.value = true;
  const id = state.value?.deviceId;
  await guardian.stop();
  if (id)
    await fetch(`/auth/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
  busy.value = false;
  await refresh();
}

// a pessoa volta da tela de permissões do Android
const onVisible = () => document.visibilityState === 'visible' && void refresh();
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible);
  void refresh();
});
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible));
</script>

<style scoped>
.phone-guardian {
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
  border: 1px solid rgba(212, 165, 55, 0.5);
  border-radius: 8px;
}
.hero {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
.action:disabled {
  opacity: 0.45;
}
</style>
