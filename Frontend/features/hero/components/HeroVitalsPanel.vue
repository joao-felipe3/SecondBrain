<template>
  <!-- Vitais do Herói (Fase 14, itens 5 e 6): as quatro barras, a semana e o que mexeu em cada uma -->
  <section class="vitals-panel" aria-labelledby="hero-vitals-panel-title">
    <h3 id="hero-vitals-panel-title" class="section-title">Vitais do herói</h3>

    <p v-if="failed && !data" class="note" role="alert">
      Não foi possível carregar os vitais.
      <button type="button" class="retry" @click="load">Tentar de novo</button>
    </p>
    <p v-else-if="!data" class="note" role="status">Carregando os vitais…</p>
    <p v-else-if="data.status === 'disabled'" class="note">
      O jogo está desligado nas configurações, então os vitais não mudam.
    </p>

    <template v-else>
      <button type="button" class="recover" @click="openRecovery">🌬️ Quests de Recuperação</button>
      <ul class="list">
        <li v-for="v in data.vitals" :key="v.vital" class="vital" :data-vital="v.vital">
          <div class="head">
            <span class="name"
              ><span aria-hidden="true">{{ VITAL_INFO[v.vital].icon }}</span>
              {{ VITAL_INFO[v.vital].name }}</span
            >
            <template v-if="v.enabled">
              <span v-if="LEVEL_LABELS[v.level]" class="level" :class="`is-${v.level}`">{{
                LEVEL_LABELS[v.level]
              }}</span>
              <strong class="value">{{ v.value }}/{{ v.max }}</strong>
            </template>
          </div>

          <p v-if="!v.enabled" class="note">Desligada. Você pode ligar nas configurações do jogo.</p>
          <template v-else>
            <div class="row">
              <div
                class="track"
                role="progressbar"
                :aria-label="VITAL_INFO[v.vital].name"
                aria-valuemin="0"
                :aria-valuemax="v.max"
                :aria-valuenow="v.value"
              >
                <span
                  class="fill"
                  :class="`is-${v.vital}`"
                  :style="{ width: `${percentOf(v.value, v.max)}%` }"
                ></span>
              </div>
              <div class="spark" role="img" :aria-label="`Tendência: ${trendSummary(v.trend)}`">
                <i
                  v-for="p in v.trend"
                  :key="p.day"
                  :class="p.value === null ? 'is-unknown' : `is-${v.vital}`"
                  :style="{ height: p.value === null ? '2px' : `${barHeight(p.value, v.max)}%` }"
                ></i>
              </div>
            </div>
            <p class="note">
              <template v-if="v.estimated">Valor de partida, ainda sem registro seu. </template>
              <template v-else>{{ trendSummary(v.trend) }}. </template>
              {{ VITAL_INFO[v.vital].about }}
            </p>
            <p v-if="v.effect" class="effect" :class="`is-${v.effect.kind}`">
              <strong>{{ v.effect.name }}:</strong> {{ v.effect.description }}
            </p>
            <p v-if="v.vital === 'sanity' && data.pressure?.length" class="note pressure">
              Pesou em 7 dias:
              {{ data.pressure.map((p) => `${p.label} ${p.count}× (${signed(p.delta)})`).join(' · ') }}
            </p>
            <details v-if="v.reasons.length" class="why">
              <summary>Por que mudou</summary>
              <ul>
                <li v-for="(r, i) in v.reasons" :key="`${r.at}:${i}`">
                  <strong v-if="r.delta !== null" class="delta">{{ signed(r.delta) }}</strong>
                  <span>{{ r.label }}</span>
                  <small>{{ dayLabel(r.at) }}, {{ SOURCE_LABELS[r.source] }}</small>
                </li>
              </ul>
            </details>
          </template>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { currentCharacter } from '~/composables/useCharacter';
import { useRecovery } from '~/composables/useRecovery';
import { getUserId } from '~/composables/utils/userId';
import {
  LEVEL_LABELS,
  SOURCE_LABELS,
  VITAL_INFO,
  percentOf,
  trendSummary,
  type VitalsResponse,
} from '~/composables/utils/vitals';

const { get } = useApiFetch();
const { open: openRecovery } = useRecovery();
const data = ref<VitalsResponse | null>(null);
const failed = ref(false);
let request = 0;

async function load() {
  const mine = ++request;
  try {
    const tz = new Date().getTimezoneOffset();
    const next = await get<VitalsResponse>(
      `/character/${encodeURIComponent(getUserId())}/vitals?tzOffsetMinutes=${tz}`,
    );
    // uma resposta atrasada não pode passar por cima da mais nova
    if (mine !== request) return;
    data.value = next;
    failed.value = false;
  } catch {
    if (mine === request) failed.value = true;
  }
}

// o snapshot novo (check-in, foco, aviso ao vivo) quer dizer que alguma barra pode ter mudado
watch(currentCharacter, () => void load(), { immediate: true });

const barHeight = (value: number, max: number) => Math.max(8, percentOf(value, max));
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const dayLabel = (at: string) =>
  new Date(at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
</script>

<style scoped>
.recover {
  min-height: 2.5rem;
  margin: 0 0 12px;
  padding: 4px 16px;
  font: inherit;
  font-weight: 700;
  color: #35190a;
  background: #f3d27a;
  border: 1.5px solid #6a4520;
  border-radius: 9px;
  cursor: pointer;
}

.recover:focus-visible {
  outline: 2px solid #6a3412;
  outline-offset: 2px;
}

.list,
.why ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.list {
  display: grid;
  gap: 0.9rem;
}

.head,
.row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.name {
  flex: 1;
  font-weight: 700;
}

.value {
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.level {
  padding: 0.05rem 0.45rem;
  font-size: 0.72rem;
  border: 1px solid currentColor;
  border-radius: 999px;
}
.level.is-low {
  color: hsl(28, 80%, 28%);
}
.level.is-critical {
  color: hsl(4, 70%, 32%);
  font-weight: 700;
}

.track {
  flex: 1;
  height: 0.7rem;
  overflow: hidden;
  background: hsla(25, 40%, 25%, 0.25);
  border-radius: 999px;
}

.fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.6s ease;
}

.spark {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  width: 4.6rem;
  height: 1.6rem;
}

.spark i {
  flex: 1;
  border-radius: 1px;
  opacity: 0.8;
}

.is-hp {
  background: hsl(4, 62%, 45%);
}
.is-energy {
  background: hsl(38, 80%, 42%);
}
.is-sanity {
  background: hsl(262, 38%, 48%);
}
.is-durability {
  background: hsl(205, 35%, 42%);
}
.is-unknown {
  background: hsla(25, 28%, 36%, 0.4);
}

.note,
.effect {
  margin: 0.25rem 0 0;
  font-size: 0.8rem;
  color: var(--ink-soft);
}

.effect.is-buff {
  color: hsl(110, 45%, 24%);
}
.effect.is-debuff {
  color: hsl(4, 60%, 32%);
}

.why {
  margin-top: 0.3rem;
  font-size: 0.8rem;
}

.why summary {
  width: fit-content;
  cursor: pointer;
  text-decoration: underline;
}

.why li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 0.5rem;
  padding: 0.2rem 0;
}

.why small {
  color: var(--ink-soft);
}

.delta {
  min-width: 2.2rem;
  font-variant-numeric: tabular-nums;
}

.retry {
  padding: 0;
  font: inherit;
  color: inherit;
  text-decoration: underline;
  background: none;
  border: none;
  cursor: pointer;
}

.why summary:focus-visible,
.retry:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .fill {
    transition: none;
  }
}
</style>
