<template>
  <section class="journey" data-testid="agent-journey">
    <v-checkbox
      :model-value="modelValue"
      density="compact"
      hide-details
      :disabled="disabled || !journey.links.length"
      data-testid="agent-approve-journey"
      @update:model-value="(v: boolean | null) => emit('update:modelValue', Boolean(v))"
    >
      <template #label><strong>🧭 Jornada</strong></template>
    </v-checkbox>
    <p class="journey-meta">
      {{ journey.links.length }} de {{ journey.totalPackages }} pacotes vinculados aos itens da jornada.
    </p>

    <details v-if="journey.links.length">
      <summary>Ver os vínculos</summary>
      <ul class="journey-list">
        <li v-for="link in journey.links" :key="link.packagePath">
          <strong>{{ link.packageName }}</strong> → {{ link.item }}
        </li>
      </ul>
    </details>
    <details v-if="journey.orphans.length" data-testid="agent-journey-orphans">
      <summary>⚠️ {{ journey.orphans.length }} pacote(s) sem item da jornada</summary>
      <ul class="journey-list">
        <li v-for="(name, i) in journey.orphans" :key="i">{{ name }}</li>
      </ul>
    </details>
    <details v-if="journey.uncovered.length" data-testid="agent-journey-uncovered">
      <summary>⚠️ {{ journey.uncovered.length }} item(ns) que nenhum pacote executa</summary>
      <ul class="journey-list">
        <li v-for="(item, i) in journey.uncovered" :key="i">{{ item }}</li>
      </ul>
      <p class="journey-meta">
        O agente não cria pacotes. Se quiser cobri-los, use "Criar pacotes que faltam" no Equilíbrio da
        Jornada.
      </p>
    </details>
    <ul v-if="alerts.length" class="journey-alerts" data-testid="agent-balance">
      <li v-for="(alert, i) in alerts" :key="i">⚖️ {{ alert }}</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  modelValue: boolean;
  journey: {
    links: { packagePath: string; packageName: string; item: string }[];
    orphans: string[];
    uncovered: string[];
    totalPackages: number;
  };
  alerts: string[];
  disabled?: boolean;
}>();
const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();
</script>

<style scoped>
.journey {
  border-top: 1px solid rgba(90, 52, 22, 0.25);
  padding: 0.55rem 0;
  font-size: 0.82rem;
}
.journey-meta {
  margin: 0.2rem 0;
  font-size: 0.78rem;
  color: #6b4a2b;
}
.journey summary {
  cursor: pointer;
  padding: 0.15rem 0;
}
.journey-list {
  max-height: 9rem;
  overflow-y: auto;
  margin: 0.2rem 0;
  padding-left: 1.25rem;
  font-size: 0.78rem;
}
.journey-alerts {
  margin: 0.3rem 0 0;
  padding: 0;
  list-style: none;
  color: #8a4b12;
}
</style>
