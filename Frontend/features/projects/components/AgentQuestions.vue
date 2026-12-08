<template>
  <div class="questions" data-testid="agent-questions">
    <button
      v-if="!interview.asked.value"
      type="button"
      class="questions-btn"
      :disabled="interview.loading.value"
      data-testid="agent-ask"
      @click="interview.load()"
    >
      {{ interview.loading.value ? 'Preparando…' : '🎙️ Ver o que falta saber' }}
    </button>
    <p v-if="!interview.asked.value" class="questions-hint">
      Opcional (uma chamada de IA): o agente pergunta só o que o projeto e os materiais não dizem.
    </p>

    <p v-else-if="!interview.items.value.length" class="questions-hint" data-testid="agent-nothing">
      ✅ Nada importante falta: pode montar o plano.
    </p>
    <template v-else>
      <p class="questions-hint">
        Confira as sugestões e responda o que souber. Com respostas, o objetivo SMART é refeito com elas.
      </p>
      <label
        v-for="(item, i) in interview.items.value"
        :key="item.question"
        class="questions-item"
        :data-testid="`agent-question-${i}`"
      >
        <span>{{ item.question }}</span>
        <textarea v-model="item.answer" rows="2" maxlength="700" />
        <small v-if="item.source">Sugestão tirada de: {{ item.source }}</small>
      </label>
    </template>
    <p v-if="interview.error.value" class="questions-error" data-testid="agent-ask-error">
      {{ interview.error.value }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { useAgentQuestions } from '~/features/projects/composables/useAgentQuestions';

defineProps<{ interview: ReturnType<typeof useAgentQuestions> }>();
</script>

<style scoped>
.questions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.45rem;
  margin-top: 0.8rem;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(90, 52, 22, 0.25);
}
.questions-btn {
  align-self: flex-start;
  padding: 0.35rem 0.9rem;
  border-radius: 6px;
  background: #5a3416;
  color: #fff3d6;
  font-size: 0.82rem;
}
.questions-btn:disabled {
  opacity: 0.5;
}
.questions-hint {
  margin: 0;
  font-size: 0.78rem;
  color: #6b4a2b;
}
.questions-error {
  margin: 0;
  font-size: 0.8rem;
  color: #9a2a1a;
}
.questions-item {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.85rem;
  font-weight: 600;
}
.questions-item textarea {
  padding: 0.35rem 0.5rem;
  border: 1px solid rgba(90, 52, 22, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font-weight: 400;
}
.questions-item small {
  font-weight: 400;
  color: #6b4a2b;
}
</style>
