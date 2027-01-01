<!--
  O lado esquerdo da ficha: o retrato, o nível, os vitais, as moedas e a sequência de dias. Fica à vista em qualquer aba,
  então nenhuma delas repete esses números.
-->
<template>
  <div class="sheet-card">
    <div class="portrait">
      <HeroAvatar
        :level="player.level"
        :equipped="player.equipped"
        :mood="player.mood"
        :wound="wound"
        :tired="tired"
        :level-up="player.leveledUpTo !== null"
        :live="actorLiveParams"
        @level-up-done="player.clearLevelUp()"
      />
    </div>

    <header class="who">
      <h2 id="hero-sheet-title" class="sheet-title">{{ tier.name }}</h2>
      <p class="sheet-level">
        <span
          >Nível <strong>{{ player.level }}</strong></span
        >
        <span class="sign" :class="`mood-${player.mood}`">{{ MOOD_LABEL[player.mood] }}</span>
        <span v-if="wound !== 'none'" class="sign is-hurt">{{ WOUND_LABELS[wound] }}</span>
        <span v-if="tired" class="sign is-hurt">Cansado</span>
        <span v-if="gentle" class="sign" title="Neste modo a Vida não cai">modo Gentil</span>
      </p>
      <button
        v-if="partner"
        type="button"
        class="partner"
        aria-haspopup="dialog"
        @click="togetherOpen = true"
      >
        <PartnerImage class="partner-face" :partner="partner" part="face" />
        <span
          >com <strong>{{ partner.name }}</strong></span
        >
      </button>
      <PartnerPortraits v-if="partner" v-model="togetherOpen" :partner="partner" />
      <div
        class="xp-bar"
        role="progressbar"
        :aria-valuenow="player.xp"
        aria-valuemin="0"
        :aria-valuemax="player.xpForNext"
        aria-label="Experiência do nível"
      >
        <span class="xp-fill" :style="{ width: `${progress * 100}%` }"></span>
      </div>
      <p class="xp-caption">
        <span>{{ player.xp }}/{{ player.xpForNext }} XP</span>
        <span>{{ next ? `${next.name} no nível ${next.minLevel}` : 'Auge da guilda' }}</span>
      </p>
    </header>

    <ul v-if="bars.length" class="bars" aria-label="Vitais do herói">
      <li v-for="bar in bars" :key="bar.vital">
        <button
          type="button"
          class="bar"
          :title="`Ver ${VITAL_INFO[bar.vital].name} na aba Vitais`"
          @click="emit('vital', bar.vital)"
        >
          <span aria-hidden="true">{{ VITAL_INFO[bar.vital].icon }}</span>
          <span class="bar-name">{{ VITAL_INFO[bar.vital].name }}</span>
          <span
            class="track"
            role="progressbar"
            :aria-label="VITAL_INFO[bar.vital].name"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="bar.percent"
            :style="{ '--vital': `var(--vital-${bar.vital})` }"
          >
            <span class="fill" :style="{ width: `${bar.percent}%` }"></span>
          </span>
          <span class="bar-value">{{ bar.percent }}</span>
        </button>
      </li>
    </ul>

    <div v-if="character" class="purse">
      <p class="coins">
        <span aria-hidden="true">💰</span>
        <strong class="coins-value">{{ character.coins }}</strong>
        {{ character.coins === 1 ? 'moeda' : 'moedas' }}
      </p>
      <NuxtLink to="/shop" class="shop-link" @click="player.closeSheet()">Loja</NuxtLink>
      <p v-if="character.streak" class="streak">
        <span aria-hidden="true">🔥</span>
        <span>
          <strong>{{ character.streak.current }}</strong>
          {{ character.streak.current === 1 ? 'dia seguido' : 'dias seguidos' }} de ação
          <small>melhor {{ character.streak.best }} · {{ freezesText }}</small>
        </span>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { usePartnerCharacter } from '~/features/adventure/composables/usePartnerCharacter';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import PartnerImage from '~/features/hero/components/PartnerImage.vue';
import PartnerPortraits from '~/features/hero/components/PartnerPortraits.vue';
import { currentCharacter } from '~/composables/useCharacter';
import { WOUND_LABELS } from '~/composables/utils/character';
import { VITAL_INFO, hudVitals, type VitalId } from '~/composables/utils/vitals';
import { deriveActorParams } from '~/features/hero/composables/heroActor';
import {
  levelProgress,
  nextTier,
  tierForLevel,
  type HeroMood,
} from '~/features/hero/composables/useHeroAvatar';
import { useHeroTired, useHeroWound } from '~/features/hero/composables/useHeroWound';
import { useHeroActorStore } from '~/stores/heroActor';
import { usePlayerStore } from '~/stores/player';
import { useWellbeingStore } from '~/stores/wellbeing';

/** Clique numa barra: a aba Vitais abre nela. */
const emit = defineEmits<{ vital: [id: VitalId] }>();

const MOOD_LABEL: Record<HeroMood, string> = {
  produtivo: 'Focado',
  neutro: 'Sereno',
  distracao: 'Disperso',
};

const { partner, load: loadPartner } = usePartnerCharacter();
const togetherOpen = ref(false);
onMounted(loadPartner);

const player = usePlayerStore();
const wellbeing = useWellbeingStore();
const actor = useHeroActorStore();
const character = currentCharacter;
const wound = useHeroWound();
const tired = useHeroTired();
/** O corpo (energia e peso) mais o foco: tudo o que move o boneco. O espalhamento vira um objeto anônimo, que o TS aceita. */
const actorLiveParams = computed<Record<string, number>>(() => ({
  ...deriveActorParams(wellbeing.bodyParams, actor.focusing),
}));

const tier = computed(() => tierForLevel(player.level));
const next = computed(() => nextTier(player.level));
const progress = computed(() => levelProgress(player.xp, player.xpForNext));
const gentle = computed(() => character.value?.modifiers?.includes('gentle') === true);
const bars = computed(() => hudVitals(character.value));

const freezesText = computed(() => {
  const streak = character.value?.streak;
  if (!streak?.freezesPerMonth) return 'sem congelamentos';
  return streak.freezesLeft === 1
    ? '1 congelamento no mês'
    : `${streak.freezesLeft} congelamentos no mês`;
});
</script>

<style scoped>
.sheet-card {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  min-width: 0;
  min-height: 0;
}

/* o herói num quadro de madeira, como um retrato pendurado; em janela baixa ele encolhe e corta os pés */
.portrait {
  flex: 0 1 auto;
  min-height: 0;
  overflow: hidden;
  border: 4px solid var(--guild-wood-dark, hsl(20, 45%, 15%));
  border-radius: 6px;
  box-shadow:
    0 0 0 1px hsl(38, 55%, 55%),
    0 5px 12px rgba(0, 0, 0, 0.35);
}

.who,
.bars,
.purse {
  flex: none;
}

.sheet-title {
  margin: 0;
  font-family: var(--font-guild-title, serif);
  font-size: 1.7rem;
  font-weight: 400;
  line-height: 1.1;
}

.sheet-level {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.5rem;
  margin: 0.2rem 0 0.45rem;
  font-size: 0.95rem;
}

.sign {
  padding: 0.05rem 0.5rem;
  font-size: 0.75rem;
  color: var(--ink-soft);
  border: 1px solid currentColor;
  border-radius: 999px;
}
.sign.mood-produtivo {
  color: hsl(34, 85%, 26%);
}
.sign.mood-distracao {
  color: hsl(220, 35%, 34%);
}
.sign.is-hurt {
  color: hsl(5, 70%, 32%);
}

.partner {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 100%;
  margin: 0 0 0.45rem;
  padding: 0.15rem 0.7rem 0.15rem 0.15rem;
  overflow: hidden;
  font: inherit;
  font-size: 0.85rem;
  color: inherit;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--slip);
  border: 1px solid hsl(38, 55%, 45%);
  border-radius: 999px;
  cursor: pointer;
}
.partner:hover {
  border-color: hsl(26, 55%, 26%);
}
.partner-face {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
}

.xp-bar {
  height: 0.65rem;
  overflow: hidden;
  background: hsla(25, 40%, 25%, 0.2);
  border-radius: 999px;
}

.xp-fill {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, hsl(38, 85%, 42%), var(--guild-gold-glow, hsl(45, 100%, 55%)));
  border-radius: inherit;
  transition: width 0.6s ease;
}

.xp-caption {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 0.6rem;
  margin: 0.25rem 0 0;
  font-size: 0.78rem;
  color: var(--ink-soft);
}

.bars {
  margin: 0;
  padding: 0.45rem 0;
  list-style: none;
  border: solid var(--line);
  border-width: 1px 0;
}

.bar {
  display: grid;
  grid-template-columns: 1.35rem 6.1rem minmax(0, 1fr) 1.9rem;
  align-items: center;
  width: 100%;
  padding: 0.16rem 0.2rem;
  font: inherit;
  font-size: 0.85rem;
  line-height: 1.35;
  text-align: left;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}

.bar:hover {
  background: var(--slip);
}

.track {
  height: 0.5rem;
  overflow: hidden;
  background: color-mix(in srgb, var(--vital) 22%, transparent);
  border-radius: 999px;
}

.fill {
  display: block;
  height: 100%;
  background: var(--vital);
  border-radius: inherit;
  transition: width 0.6s ease;
}

.bar-value {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.purse {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.35rem 0.6rem;
  font-size: 0.875rem;
  line-height: 1.3;
}

.purse p {
  margin: 0;
}

.coins-value {
  font-size: 1.05rem;
}

.shop-link {
  padding: 0.2rem 0.85rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: #fff3d6;
  text-decoration: none;
  background: hsl(26, 55%, 26%);
  border-radius: 8px;
}

.shop-link:hover {
  background: hsl(26, 55%, 33%);
}

.streak {
  display: flex;
  grid-column: 1 / -1;
  gap: 0.3rem;
}

.streak small {
  display: block;
  font-size: 0.78rem;
  color: var(--ink-soft);
}

:is(.bar, .shop-link, .partner):focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: 1px;
}

/* celular: o retrato pequeno ao lado do nome, as barras duas a duas e uma linha só para moedas e dias */
html.is-phone .sheet-card {
  display: grid;
  grid-template-columns: 84px minmax(0, 1fr);
  gap: 12px 14px;
  align-items: start;
  margin-bottom: 8px;
}

html.is-phone .portrait {
  border-width: 3px;
}

/* a linha do nome tem a altura da engrenagem e do fechar, que ficam no canto dela */
html.is-phone .sheet-title {
  margin-right: 92px;
  font-size: 1.5rem;
  line-height: 40px;
}

html.is-phone .sign,
html.is-phone .xp-caption,
html.is-phone .streak small {
  font-size: 0.8rem;
}

html.is-phone .bars {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 14px;
  padding: 2px 0;
}

html.is-phone .bar {
  grid-template-columns: 1.4rem minmax(0, 1fr) auto;
}

html.is-phone .track {
  grid-row: 2;
  grid-column: 1 / -1;
}

html.is-phone .purse {
  grid-column: 1 / -1;
}

html.is-phone .partner {
  min-height: 44px;
}
html.is-phone .partner-face {
  width: 38px;
  height: 38px;
}

html.is-phone .shop-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}

@media (prefers-reduced-motion: reduce) {
  .xp-fill,
  .fill {
    transition: none;
  }
}
</style>
