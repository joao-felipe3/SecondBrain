<template>
  <!-- o que o observador viu no projeto; nada aqui muda o plano -->
  <ul v-if="lines.length" class="observer" data-testid="project-observer">
    <li v-for="(line, i) in lines" :key="i" :class="`observer-line observer-line--${line.level}`">
      <span aria-hidden="true">{{ ICON[line.kind] }}</span>
      <span>{{ line.text }}</span>
    </li>
  </ul>
  <p v-else-if="failed" class="observer-failed" data-testid="observer-failed">
    Não foi possível conferir riscos e dependências agora.
  </p>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useObserverApi } from '~/composables/api/useObserverApi';

interface Finding {
  kind: 'pace' | 'risk' | 'dependency';
  level: 'warn' | 'info';
  message: string;
  suggestion: string;
}

const props = defineProps<{ projectId: string }>();

const ICON = { pace: '⏳', risk: '⚠️', dependency: '🗺️' };

const findings = ref<Finding[]>([]);
const failed = ref(false);

// o conselho de ritmo do projeto já aparece logo acima: aqui entra só o que fazer
const lines = computed(() =>
  findings.value.map((f) => ({
    kind: f.kind,
    level: f.level,
    text: f.kind === 'pace' ? f.suggestion : `${f.message} ${f.suggestion}`,
  })),
);

onMounted(async () => {
  try {
    const report = await useObserverApi().report<{
      findings?: Finding[];
      unavailable?: unknown[];
    } | null>(props.projectId);
    findings.value = report?.findings ?? [];
    failed.value = Boolean(report?.unavailable?.length);
  } catch {
    failed.value = true;
  }
});
</script>

<style scoped>
.observer {
  margin: 0.25rem 0;
  padding: 0;
  list-style: none;
  font-size: 1.1rem;
}
.observer-line {
  display: flex;
  gap: 0.4rem;
  padding: 0.1rem 0 0.1rem 0.5rem;
  border-left: 3px solid rgba(36, 16, 2, 0.25);
}
.observer-line--warn {
  border-left-color: #8e1408;
}
.observer-failed {
  margin: 0.25rem 0;
  font-size: 1.05rem;
}
</style>
