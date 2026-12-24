<template>
  <section class="patterns" aria-label="Padrões">
    <p v-if="!view && !failed" class="hint">Procurando o que se repete…</p>
    <p v-else-if="!view" class="hint" role="status">
      Não foi possível ler agora.
      <button type="button" class="link" @click="load">Tentar de novo</button>
    </p>
    <template v-else>
      <div class="block">
        <h4>O que se repete</h4>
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
          O monitoramento está desligado: a regra fica guardada, mas os avisos só aparecem com ele
          ligado.
        </p>
        <p v-if="failed" class="hint" role="status">Não foi possível guardar agora.</p>
      </div>
      <div v-if="view.helped.length" class="block">
        <h4>O que tem ajudado</h4>
        <p>{{ helpedText(view.helped) }}</p>
      </div>
    </template>
    <StartScoreSection />
    <TechniquesSection :refresh="kept" />
    <PortraitSection />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import PortraitSection from '~/features/mirror/components/PortraitSection.vue';
import StartScoreSection from '~/features/mirror/components/StartScoreSection.vue';
import TechniquesSection from '~/features/mirror/components/TechniquesSection.vue';
import {
  helpedText,
  patternBasis,
  patternTitle,
  type PatternsView,
  type PatternView,
} from '~/features/mirror/utils/patterns';

const { effective } = useSettings();
const view = ref<PatternsView | null>(null);
const failed = ref(false);
const busy = ref(false);
/** Quantos padrões viraram técnica aqui: a lista de baixo se atualiza. */
const kept = ref(0);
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
  if (!error) kept.value += 1;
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
