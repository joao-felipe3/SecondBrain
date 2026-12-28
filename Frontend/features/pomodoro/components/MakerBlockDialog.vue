<template>
  <div
    v-if="phase === 'kit' || phase === 'warmup'"
    class="maker-overlay"
    role="dialog"
    aria-label="Preparar Bloco Maker"
  >
    <div class="maker-card">
      <header class="maker-head">
        <h3>Bloco Maker (Deep Work)</h3>
        <button type="button" class="maker-close" aria-label="Cancelar" @click="emit('cancel')">
          ✕
        </button>
      </header>

      <div class="duration-row" role="group" aria-label="Duração do bloco">
        <button
          v-for="min in MAKER_DURATIONS_MIN"
          :key="min"
          type="button"
          class="dur-pill"
          :class="{ 'is-active': duration === min }"
          @click="emit('update:duration', min)"
        >
          {{ min }} min
        </button>
      </div>

      <p v-if="rhythmNote || recoveryDay" class="maker-note maker-rhythm">
        {{ rhythmNote || 'Hoje é seu dia de recuperação deliberada.' }}
        <button v-if="recoveryDay" type="button" class="maker-use" @click="emit('openRecovery')">
          Fazer Quest de Recuperação
        </button>
      </p>

      <p v-if="nextStep" class="maker-note">
        Da última vez, você deixou anotado: “{{ nextStep }}”
        <button
          v-if="phase === 'warmup' && firstTouch !== nextStep"
          type="button"
          class="maker-use"
          @click="emit('update:firstTouch', nextStep.slice(0, 200))"
        >
          Usar como primeiro toque
        </button>
      </p>

      <template v-if="phase === 'kit'">
        <p class="maker-note">
          Kit sugerido para esta missão profunda. Você pode preparar agora ou começar mesmo assim.
        </p>
        <ul class="kit-list">
          <li v-for="(item, idx) in kit" :key="idx">
            <label>
              <input v-model="item.ready" type="checkbox" />
              <span>{{ item.label }}</span>
            </label>
          </li>
        </ul>
        <div class="maker-actions">
          <button type="button" class="pw-btn pw-btn--main" @click="emit('next')">
            {{ hasIncompleteKit ? 'Começar mesmo assim' : 'Ir para o aquecimento' }}
          </button>
        </div>
      </template>

      <template v-else>
        <p class="maker-timer">Aquecimento: {{ warmupRemaining }} s</p>
        <label class="maker-field">
          <span>Qual é a intenção única deste bloco?</span>
          <input
            :value="intention"
            type="text"
            maxlength="200"
            placeholder="Ex.: fechar a API de autenticação"
            @input="emit('update:intention', ($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="maker-field">
          <span>Qual é o primeiro toque (primeira ação em 30 s)?</span>
          <input
            :value="firstTouch"
            type="text"
            maxlength="200"
            placeholder="Ex.: abrir auth.service.ts na linha 40"
            @input="emit('update:firstTouch', ($event.target as HTMLInputElement).value)"
          />
        </label>
        <div class="maker-actions">
          <button type="button" class="pw-btn pw-btn--main" @click="emit('launch')">
            {{ warmupRemaining > 0 ? 'Pular aquecimento e iniciar' : 'Iniciar Bloco Maker' }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { MAKER_DURATIONS_MIN, type MakerDurationMin } from '~/features/pomodoro/makerMode';
import type { MakerKitItem, MakerPhase } from '~/features/pomodoro/composables/useMakerBlock';

const props = defineProps<{
  phase: MakerPhase;
  duration: MakerDurationMin;
  kit: MakerKitItem[];
  intention: string;
  firstTouch: string;
  warmupRemaining: number;
  /** O próximo passo anotado no último bloco desta tarefa. */
  nextStep?: string;
  /** Dica do ritmo de periodização do ciclo (semana pesada/leve ou dia de recuperação). */
  rhythmNote?: string;
  /** Hoje é dia de recuperação deliberada: oferece atalho para Quest de Recuperação. */
  recoveryDay?: boolean;
}>();

const emit = defineEmits<{
  'update:duration': [value: MakerDurationMin];
  'update:intention': [value: string];
  'update:firstTouch': [value: string];
  next: [];
  launch: [];
  cancel: [];
  openRecovery: [];
}>();

const hasIncompleteKit = computed(() => props.kit.some((item) => !item.ready));
</script>

<style scoped>
.maker-overlay {
  position: fixed;
  inset: 0;
  z-index: 2600;
  background: rgba(10, 10, 14, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.maker-card {
  width: min(440px, 100%);
  background: #1e1b18;
  color: #f4efe6;
  border: 1px solid rgba(201, 162, 82, 0.45);
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.maker-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.maker-head h3 {
  margin: 0;
  font-size: 1rem;
}

.maker-close {
  cursor: pointer;
  background: transparent;
  border: none;
  color: inherit;
  font-size: 1rem;
}

.duration-row {
  display: flex;
  gap: 8px;
}

.dur-pill {
  cursor: pointer;
  flex: 1;
  padding: 6px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: transparent;
  color: inherit;
}

.dur-pill.is-active {
  border-color: #d97706;
  background: rgba(217, 119, 6, 0.25);
}

.maker-timer {
  margin: 0;
  font-weight: 700;
  color: #fbbf24;
}

.maker-note {
  margin: 0;
  font-size: 0.85rem;
  opacity: 0.9;
}

.maker-use {
  cursor: pointer;
  padding: 2px 0;
  border: none;
  background: transparent;
  color: #fbbf24;
  font: inherit;
  text-decoration: underline;
}

.kit-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.kit-list label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.88rem;
}

.maker-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.84rem;
}

.maker-field input {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(0, 0, 0, 0.25);
  color: inherit;
}

.maker-actions {
  display: flex;
  justify-content: flex-end;
}
</style>
