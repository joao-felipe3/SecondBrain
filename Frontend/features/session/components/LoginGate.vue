<template>
  <!-- diálogo do Vuetify para o foco do teclado sair de qualquer outro que esteja aberto embaixo -->
  <v-dialog :model-value="locked" fullscreen persistent :z-index="GATE_Z" :scrim="false">
    <div class="gate" role="document" aria-labelledby="gate-title">
      <form class="gate-card" @submit.prevent="submit">
        <h1 id="gate-title" class="gate-title">Entrar na Guilda</h1>
        <p class="gate-text">Digite sua senha para continuar de onde você estava.</p>
        <!-- ajuda o gerenciador de senhas a guardar a senha com um nome -->
        <input
          type="text"
          name="username"
          value="dono"
          autocomplete="username"
          class="gate-username"
          tabindex="-1"
          aria-hidden="true"
          readonly
        />
        <label class="gate-label" for="gate-password">Senha</label>
        <input
          id="gate-password"
          ref="field"
          v-model="password"
          type="password"
          name="password"
          class="gate-input"
          autocomplete="current-password"
          maxlength="256"
          autofocus
          :aria-invalid="Boolean(error)"
          :aria-describedby="error ? 'gate-error' : undefined"
        />
        <p v-if="error" id="gate-error" class="gate-error" role="alert">{{ error }}</p>
        <button type="submit" class="gate-submit" :disabled="busy || !password">
          {{ busy ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ApiError, apiErrorMessage } from '~/composables/api/http';
import { useSession } from '~/composables/useSession';

/** Acima de tudo, inclusive da tela de carregamento (99999). */
const GATE_Z = 100_000;

const { locked, login, recheck } = useSession();
const password = ref('');
const error = ref('');
const busy = ref(false);
const field = ref<HTMLInputElement | null>(null);

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError && cause.status === 0) {
    return 'O servidor não respondeu. Tente de novo em instantes.';
  }
  return apiErrorMessage(cause, cause instanceof ApiError ? 'Não foi possível entrar.' : undefined);
}

async function submit() {
  if (busy.value || !password.value) return;
  busy.value = true;
  error.value = '';
  try {
    await login(password.value);
  } catch (cause) {
    error.value = messageOf(cause);
    await nextTick();
    field.value?.focus();
    field.value?.select();
  } finally {
    busy.value = false;
  }
}

function onReturn() {
  if (document.visibilityState === 'visible') void recheck();
}

watch(
  locked,
  async (isLocked) => {
    password.value = '';
    error.value = '';
    if (!isLocked) return;
    // a tela de carregamento só sairia depois dos dados, que agora esperam a senha
    (window as unknown as { __GUILD_SPLASH__?: { close?: () => void } }).__GUILD_SPLASH__?.close?.();
    await nextTick();
    field.value?.focus();
  },
  { immediate: true },
);

onMounted(() => document.addEventListener('visibilitychange', onReturn));
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onReturn));
</script>

<style scoped>
.gate {
  display: grid;
  place-items: center;
  min-height: 100%;
  padding: 1rem;
  /* opaco: com a sessão vencida, os dados da página não ficam à vista */
  background: radial-gradient(ellipse at 50% 30%, hsl(25, 36%, 16%), hsl(20, 45%, 6%));
  color: #f0e2c4;
  font-family: var(--font-guild-body, system-ui, sans-serif);
}

.gate-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: min(100%, 24rem);
  padding: 2rem 1.75rem;
  background: linear-gradient(180deg, hsl(25, 32%, 14%), hsl(22, 36%, 9%));
  border: 3px solid hsl(28, 40%, 30%);
  border-radius: 10px;
  box-shadow: inset 0 0 0 1px rgba(212, 165, 55, 0.4);
}

.gate-title {
  margin: 0;
  color: #d4a537;
  font-family: var(--font-guild-title, serif);
  font-size: 1.75rem;
  font-weight: 400;
}

.gate-text {
  margin: 0 0 0.5rem;
  font-size: 0.95rem;
}

.gate-username {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.gate-label {
  font-size: 0.9rem;
}

.gate-input {
  /* 16px ou mais: abaixo disso o iPhone dá zoom ao focar */
  font-size: 1rem;
  padding: 0.7rem 0.8rem;
  color: #f0e2c4;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid hsl(34, 35%, 48%);
  border-radius: 6px;
}

.gate-input:focus-visible,
.gate-submit:focus-visible {
  outline: 2px solid #f0c866;
  outline-offset: 2px;
}

.gate-error {
  margin: 0;
  color: #ffb4a2;
  font-size: 0.9rem;
}

.gate-submit {
  min-height: 44px;
  margin-top: 0.5rem;
  border: 1px solid hsl(38, 60%, 62%);
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(42, 70%, 52%), hsl(36, 65%, 42%));
  color: hsl(25, 55%, 12%);
  font-weight: 700;
  cursor: pointer;
}

.gate-submit:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
