<template>
  <EvolutionPanel title="O que se repete comigo?" :state="state" @retry="load">
    <div v-if="view" class="block">
      <p class="hint">
        Últimos {{ view.windowDays }} dias. É uma contagem do que aconteceu, não uma prova da causa.
      </p>
      <p v-if="!view.patterns.length">
        Ainda não há um padrão. Algo precisa acontecer {{ view.minCount }} vezes na mesma situação, e
        mais do que nas outras. Conversas respondidas até agora: {{ view.conversations }}.
      </p>
      <ul v-else>
        <li v-for="pattern in view.patterns" :key="pattern.key" class="card">
          <strong>{{ patternTitle(pattern) }}</strong>
          <span class="hint">{{ patternBasis(pattern) }}</span>
          <p>{{ pattern.rule }}</p>
          <p v-if="pattern.ruleActive" class="active">
            ✓ Regra ativa. Dá para mudar ou desligar na Torre de Vigília.
          </p>
          <div class="actions">
            <template v-if="!pattern.ruleActive">
              <button type="button" class="btn" :disabled="busy" @click="choose(pattern, 'rule')">
                Usar esta regra
              </button>
              <button type="button" class="link" :disabled="busy" @click="choose(pattern, 'dismiss')">
                Deixar pra lá
              </button>
            </template>
            <button type="button" class="link" :disabled="busy" @click="keep(pattern)">
              Guardar como técnica
            </button>
          </div>
        </li>
      </ul>
      <p v-if="hasRule && !effective.monitoringEnabled" class="hint">
        O monitoramento está desligado: a regra fica guardada, mas os avisos só aparecem com ele ligado.
      </p>
      <p v-if="failed" class="hint" role="status">Não foi possível guardar agora.</p>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import {
  patternBasis,
  patternTitle,
  type PatternsView,
  type PatternView,
} from '~/features/mirror/utils/patterns';

/** `kept`: um padrão virou técnica, e a lista delas mudou. */
const emit = defineEmits<{ kept: [] }>();

const { effective } = useSettings();
const view = ref<PatternsView | null>(null);
const failed = ref(false);
const busy = ref(false);
const state = computed(() => (view.value ? 'ready' : failed.value ? 'failed' : 'loading'));
const hasRule = computed(() => view.value?.patterns.some((pattern) => pattern.ruleActive));

async function load() {
  failed.value = false;
  const { data, error } = await useApi('/mirror/patterns').get<PatternsView>();
  failed.value = !!error || !Array.isArray(data?.patterns);
  if (!failed.value) view.value = data;
}

async function keep(pattern: PatternView) {
  busy.value = true;
  const { error } = await useApi('/mirror/patterns/technique').post({ key: pattern.key });
  busy.value = false;
  failed.value = !!error;
  if (!error) emit('kept');
}

async function choose(pattern: PatternView, choice: 'rule' | 'dismiss') {
  busy.value = true;
  const { error } = await useApi(`/mirror/patterns/${choice}`).post({ key: pattern.key });
  busy.value = false;
  if (error) failed.value = true;
  else await load();
}

onMounted(load);
</script>

<style scoped src="./mirrorPanel.css"></style>
