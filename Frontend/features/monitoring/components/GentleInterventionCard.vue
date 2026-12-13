<template>
  <aside
    v-if="isEnabled && !isPaused && current"
    class="gentle-card"
    role="status"
    aria-live="polite"
    aria-label="Sugestão leve da Vigília"
  >
    <div class="gentle-head">
      <strong class="gentle-title">{{ current.title }}</strong>
      <button
        type="button"
        class="gentle-close"
        aria-label="Dispensar"
        @click="dismissIntervention(current._id)"
      >
        ✕
      </button>
    </div>

    <p class="gentle-msg">{{ current.message }}</p>

    <p v-if="current.suggestedTaskName" class="gentle-task">
      Missão sugerida: <strong>{{ current.suggestedTaskName }}</strong>
    </p>

    <p v-if="showActiveConfirm" class="gentle-warn">
      Há um foco ativo no momento. Deseja mesmo alternar para o sprint de {{ current.sprintMinutes }} min?
    </p>

    <div class="gentle-actions">
      <button type="button" class="gentle-btn is-primary" @click="onAccept">
        Retomar missão
      </button>
      <button
        v-if="current.suggestedTaskId"
        type="button"
        class="gentle-btn is-sprint"
        @click="onStart5Min"
      >
        {{ showActiveConfirm ? 'Confirmar 5 min' : `Destravar em ${current.sprintMinutes} min` }}
      </button>
      <button type="button" class="gentle-btn" @click="snoozeIntervention(current._id, 60)">
        Adiar 1h
      </button>
      <button type="button" class="gentle-btn" @click="dismissIntervention(current._id)">
        Dispensar
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useMonitoring } from '~/composables/useMonitoring';
import { usePomodoro } from '~/composables/usePomodoro';

const {
  isEnabled,
  isPaused,
  interventions,
  loadInterventions,
  acceptIntervention,
  snoozeIntervention,
  dismissIntervention,
} = useMonitoring();

const pomodoro = usePomodoro();
const confirmSwitch = ref(false);

const current = computed(() => interventions.value[0] ?? null);
const showActiveConfirm = computed(
  () => confirmSwitch.value || Boolean(current.value?.activeCombatWarning && !pomodoro.isIdle.value),
);

onMounted(() => {
  if (isEnabled.value && !isPaused.value) {
    void loadInterventions();
  }
});

async function onAccept() {
  if (!current.value) return;
  confirmSwitch.value = false;
  await acceptIntervention(current.value._id);
}

async function onStart5Min() {
  if (!current.value?.suggestedTaskId) return;
  if (!pomodoro.isIdle.value && !confirmSwitch.value) {
    confirmSwitch.value = true;
    return;
  }
  const seconds = Math.max(1, current.value.sprintMinutes || 5) * 60;
  pomodoro.startSprint(current.value.suggestedTaskId, seconds);
  confirmSwitch.value = false;
  await acceptIntervention(current.value._id);
}
</script>

<style scoped>
.gentle-card {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 960;
  width: min(350px, calc(100vw - 32px));
  background: radial-gradient(ellipse at top left, #f7dfae 0%, #e7c582 100%);
  color: #35190a;
  border: 2.5px solid #6a4520;
  border-radius: 12px;
  padding: 12px 14px;
  box-shadow: 0 12px 30px rgba(10, 4, 0, 0.45);
}

.gentle-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gentle-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.92rem;
}

.gentle-close {
  background: transparent;
  border: none;
  color: #5a3414;
  cursor: pointer;
  font-weight: 700;
}

.gentle-msg {
  margin: 6px 0;
  font-size: 0.8rem;
  line-height: 1.4;
}

.gentle-task,
.gentle-warn {
  margin: 4px 0 8px;
  font-size: 0.75rem;
  color: #5a3414;
}

.gentle-warn {
  color: #7d1b15;
  font-weight: 600;
}

.gentle-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gentle-btn {
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid rgba(106, 69, 32, 0.45);
  background: rgba(255, 248, 228, 0.55);
  color: #35190a;
  font-size: 0.73rem;
  font-weight: 600;
  cursor: pointer;
}

.gentle-btn.is-primary,
.gentle-btn.is-sprint {
  border: 1.5px solid #6a4520;
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
  font-weight: 700;
}
</style>
