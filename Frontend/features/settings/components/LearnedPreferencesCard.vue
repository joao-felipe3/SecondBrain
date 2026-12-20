<template>
  <div class="lp-card">
    <div class="lp-head">
      <strong>Padrões Aprendidos (Transparentes)</strong>
      <div class="lp-actions">
        <button type="button" class="lp-btn" @click="analyzeNow">Analisar viés agora</button>
        <button type="button" class="lp-btn lp-btn--danger" @click="resetAll">Resetar padrões</button>
      </div>
    </div>

    <p class="lp-hint">
      Horário de pico:
      <strong>{{ learned.peakHour !== null ? `${learned.peakHour}h` : 'não definido' }}</strong> · Foco
      preferido:
      <strong>{{
        learned.preferredFocusMinutes ? `${learned.preferredFocusMinutes} min` : 'padrão'
      }}</strong>
    </p>

    <div v-if="Object.keys(learned.tagMultipliers || {}).length" class="lp-tags">
      <span v-for="(mult, tag) in learned.tagMultipliers" :key="tag" class="lp-pill">
        #{{ tag }} ×{{ mult }}
      </span>
    </div>
    <p v-else class="lp-hint">Nenhum multiplicador por tag aplicado.</p>

    <div v-if="suggestions.length" class="lp-suggestions">
      <span class="lp-hint">Sugestões detectadas (≥ 3 tarefas):</span>
      <div class="lp-tags">
        <button
          v-for="cat in suggestions"
          :key="cat.tag"
          type="button"
          class="lp-btn"
          @click="applyTag(cat.tag, cat.suggestedMultiplier)"
        >
          Aplicar #{{ cat.tag }} {{ cat.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';
import type { LearnedPreferences } from '~/composables/useSettings';

const props = defineProps<{
  modelValue?: LearnedPreferences;
}>();

const emit = defineEmits<{
  'update:modelValue': [val: LearnedPreferences];
}>();

const { get, post, remove } = useApiFetch();
const suggestions = ref<Array<{ tag: string; label: string; suggestedMultiplier: number }>>([]);

const learned = computed<LearnedPreferences>(
  () =>
    props.modelValue ?? {
      tagMultipliers: {},
      peakHour: null,
      preferredFocusMinutes: null,
      updatedAt: null,
    },
);

async function analyzeNow() {
  try {
    const res = await get<{
      categories?: Array<{ tag: string; label: string; suggestedMultiplier: number }>;
    }>(`/tasks/${getUserId()}/estimation-bias`);
    if (Array.isArray(res?.categories)) suggestions.value = res.categories;
  } catch {
    // Sem rede/testes
  }
}

async function applyTag(tag: string, multiplier: number) {
  try {
    const updated = await post<LearnedPreferences>(`/tasks/${getUserId()}/learned-preferences/apply`, {
      tag,
      multiplier,
    });
    if (updated) emit('update:modelValue', updated);
  } catch {
    // Sem rede/testes
  }
}

async function resetAll() {
  try {
    const clean = await remove<LearnedPreferences>(`/tasks/${getUserId()}/learned-preferences`);
    if (clean) emit('update:modelValue', clean);
    else {
      emit('update:modelValue', {
        tagMultipliers: {},
        peakHour: null,
        preferredFocusMinutes: null,
        updatedAt: null,
      });
    }
  } catch {
    emit('update:modelValue', {
      tagMultipliers: {},
      peakHour: null,
      preferredFocusMinutes: null,
      updatedAt: null,
    });
  }
}
</script>

<style scoped>
.lp-card {
  margin-top: 0.75rem;
  padding: 0.75rem 0.9rem;
  border-radius: 8px;
  border: 1px solid rgba(212, 175, 55, 0.35);
  background: rgba(255, 232, 185, 0.06);
  color: #f4e4c1;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.lp-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.88rem;
  color: #f8e9c8;
}
.lp-actions,
.lp-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.lp-hint {
  margin: 0;
  font-size: 0.8rem;
  color: rgba(244, 228, 193, 0.88);
}
.lp-hint strong {
  color: #ffd88a;
}
.lp-pill {
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  background: rgba(212, 175, 55, 0.18);
  border: 1px solid rgba(212, 175, 55, 0.45);
  color: #ffe2a8;
  font-size: 0.78rem;
  font-weight: 700;
}
.lp-btn {
  padding: 0.24rem 0.62rem;
  border-radius: 6px;
  border: 1px solid rgba(212, 175, 55, 0.5);
  background: rgba(255, 244, 214, 0.92);
  color: #2c1506;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}
.lp-btn--danger {
  border-color: rgba(220, 96, 80, 0.6);
  background: rgba(142, 20, 8, 0.28);
  color: #ffd6cf;
}
</style>
