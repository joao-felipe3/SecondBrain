<template>
  <!-- Vitais do Herói (Fase 14, itens 5 e 6): os quatro com a semana de cada um e, embaixo, o que mexeu no escolhido -->
  <section class="vitals-panel" aria-label="Vitais do herói">
    <p v-if="failed && !data" class="note" role="alert">
      Não foi possível carregar os vitais.
      <button type="button" class="link retry" @click="load">Tentar de novo</button>
    </p>
    <p v-else-if="!data" class="note" role="status">Carregando os vitais…</p>
    <p v-else-if="data.status === 'disabled'" class="note">
      O jogo está desligado nas configurações, então os vitais não mudam.
    </p>

    <template v-else-if="current">
      <div class="cards" role="group" aria-label="Escolha um vital">
        <HeroVitalCard
          v-for="v in data.vitals"
          :key="v.vital"
          :vital="v"
          :selected="v.vital === current.vital"
          @select="chosen = v.vital"
        />
      </div>

      <div id="hero-vital-detail" ref="detail" class="detail" :data-detail="current.vital">
        <div class="section-head">
          <h3 class="section-title">{{ info.name }}</h3>
          <button type="button" class="btn recover" @click="openRecovery">
            🌬️ Quests de Recuperação
          </button>
        </div>
        <p class="note">
          {{ info.about }}
          <template v-if="!current.enabled"
            >Está desligada; você pode ligar nas configurações do jogo.</template
          >
          <template v-else-if="current.estimated"
            >O valor é o de partida, ainda sem registro seu.</template
          >
        </p>

        <template v-if="current.enabled">
          <HeroDurabilityDetail v-if="current.vital === 'durability'" />
          <p v-else-if="current.effect" class="effect" :class="`is-${current.effect.kind}`">
            <strong>{{ current.effect.name }}:</strong> {{ current.effect.description }}
          </p>
          <p v-if="current.vital === 'sanity' && data.pressure?.length" class="note pressure">
            Pesou em 7 dias:
            {{ data.pressure.map((p) => `${p.label} ${p.count}× (${signed(p.delta)})`).join(', ') }}
          </p>
          <div v-if="current.reasons.length" class="why">
            <h4 class="why-title">Por que mudou</h4>
            <!-- a Durabilidade traz só a nota do dia, curta: cabe em duas colunas -->
            <ul :class="{ 'is-notes': current.vital === 'durability' }">
              <li v-for="(r, i) in current.reasons" :key="`${r.at}:${i}`">
                <strong v-if="r.delta !== null" class="delta">{{ signed(r.delta) }}</strong>
                <span :title="r.label">{{ causeOf(r) }}</span>
                <small
                  >{{ dayName(dayKey(new Date(r.at)), today) }}, {{ SOURCE_LABELS[r.source] }}</small
                >
              </li>
            </ul>
          </div>
        </template>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import HeroDurabilityDetail from '~/features/hero/components/HeroDurabilityDetail.vue';
import HeroVitalCard from '~/features/hero/components/HeroVitalCard.vue';
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useApiFetch } from '~/composables/useApiFetch';
import { currentCharacter } from '~/composables/useCharacter';
import { useRecovery } from '~/composables/useRecovery';
import { dayKey, todayKey } from '~/composables/utils/dayKeys';
import { getUserId } from '~/composables/utils/userId';
import {
  SOURCE_LABELS,
  VITAL_INFO,
  type VitalId,
  type VitalsResponse,
} from '~/composables/utils/vitals';
import { dayName } from '~/composables/utils/waiting';

/** O vital aberto embaixo. Sem escolha, vale o que está pior. */
const chosen = defineModel<VitalId | null>('vital', { default: null });

const { get } = useApiFetch();
const { open: openRecovery } = useRecovery();
const data = ref<VitalsResponse | null>(null);
const failed = ref(false);
let request = 0;

const current = computed(() => {
  const vitals = data.value?.vitals ?? [];
  return (
    vitals.find((v) => v.vital === chosen.value) ??
    vitals.find((v) => v.enabled && v.level === 'critical') ??
    vitals.find((v) => v.enabled && v.level === 'low') ??
    vitals[0]
  );
});
const info = computed(() => VITAL_INFO[current.value?.vital ?? 'hp']);
const today = computed(() => data.value?.today ?? todayKey());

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

// o snapshot novo (check-in, foco, aviso ao vivo) quer dizer que algum vital pode ter mudado
watch(currentCharacter, () => void load(), { immediate: true });

// no celular os quatro cartões enchem a tela: escolher um, aqui ou no alto da ficha, leva até o detalhe dele
const detail = ref<HTMLElement | null>(null);
let shown: VitalId | null = null;
watch(
  [chosen, data],
  ([id, loaded]) => {
    if (!loaded || !id || id === shown) return;
    shown = id;
    if (isPhoneLayout()) detail.value?.scrollIntoView({ block: 'nearest' });
  },
  { flush: 'post' },
);

/** Num ganho, o que vem depois da primeira frase explica o XP, e não o vital (está inteiro na aba Jornada). */
const causeOf = ({ delta, label }: { delta: number | null; label: string }) =>
  (delta ?? 0) > 0 ? label.split(' · ')[0] : label;
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
  break-inside: avoid;
}

.detail {
  margin-top: 1rem;
}

.effect {
  margin: 0.4rem 0 0;
  font-size: 0.875rem;
}
.effect.is-buff {
  color: hsl(125, 45%, 22%);
}
.effect.is-debuff {
  color: hsl(4, 65%, 32%);
}

.pressure {
  margin-top: 0.4rem;
}

.why {
  margin-top: 0.5rem;
  break-inside: avoid;
}

.why-title {
  margin: 0 0 0.15rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--ink-soft);
}

.why ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.why li {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  padding: 0.12rem 0;
  font-size: 0.875rem;
  border-bottom: 1px solid rgba(92, 58, 30, 0.14);
  break-inside: avoid;
}

.why li:last-child {
  border-bottom: 0;
}

.why .is-notes {
  columns: 2;
  column-gap: 2rem;
}

.why small {
  flex: none;
  margin-left: auto;
  font-size: 0.8rem;
  color: var(--ink-soft);
}

.delta {
  flex: none;
  width: 1.75rem;
  font-variant-numeric: tabular-nums;
}

html.is-phone .cards {
  grid-template-columns: minmax(0, 1fr);
}

html.is-phone .detail {
  scroll-margin: 64px 0 20px;
}

/* celular: o quanto numa coluna; na outra, a causa e, embaixo dela, o dia */
html.is-phone .why li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0 0.6rem;
  padding: 0.35rem 0;
}

html.is-phone .why small {
  grid-column: 2;
  margin-left: 0;
}

html.is-phone .why .is-notes {
  columns: 1;
}

html.is-phone .why .is-notes small {
  justify-self: end;
}
</style>
