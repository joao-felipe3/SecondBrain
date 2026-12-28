<template>
  <main class="city-plaza" :class="`is-${lightPeriod}`" :data-light-period="lightPeriod">
    <header class="plaza-heading">
      <div>
        <p class="eyebrow">Athenodora</p>
        <h1>Praça Central</h1>
        <p class="plaza-intro">Um lugar de passagem entre a Guilda e os caminhos da cidade.</p>
      </div>
      <span class="light-label" :aria-label="`Iluminação: ${lightLabels[lightPeriod]}`">
        {{ lightLabels[lightPeriod] }}
      </span>
    </header>

    <figure class="plaza-scene">
      <img
        v-if="!imageFailed"
        :src="PlazaIllustration"
        class="plaza-art"
        alt="Praça central de Athenodora em perspectiva 2.5D, com a Guilda a oeste, o Portão ao norte e construções ao redor"
        width="1344"
        height="768"
        loading="lazy"
        decoding="async"
        @error="imageFailed = true"
      >
      <div class="plaza-light" aria-hidden="true" />
      <div v-if="showResidents" class="plaza-residents" aria-hidden="true">
        <GuildPuppetCanvas
          class="plaza-resident resident-mentor"
          src="/vfx/chronicles-life/chronicles-mentor/puppet/puppet.json"
          standalone
        />
        <GuildPuppetCanvas
          class="plaza-resident resident-bard"
          src="/vfx/chronicles-life/chronicles-bard/puppet/puppet.json"
          standalone
        />
      </div>
      <span class="guild-sign" aria-hidden="true">Guilda</span>
      <NuxtLink to="/chronicles" class="gate-access">
        <span aria-hidden="true">🚪</span>
        Portão · Crônicas
      </NuxtLink>
      <figcaption class="sr-only">
        Ilustração decorativa da praça. Use o mapa para acessar a lista textual dos lugares abertos e em construção.
      </figcaption>
    </figure>

    <p v-if="imageFailed" class="plaza-error" role="alert">
      Não foi possível carregar a ilustração da praça. Você ainda pode usar o mapa com a lista acessível dos lugares.
    </p>
    <p v-if="lightweight" class="sr-only" role="status">
      Modo leve ativo: habitantes animados foram desativados neste dispositivo.
    </p>

    <nav class="plaza-actions" aria-label="Navegação da praça">
      <NuxtLink to="/" class="plaza-action" @click="playReturnSound">
        <span aria-hidden="true">←</span>
        Voltar à Guilda
      </NuxtLink>
      <NuxtLink to="/city" class="plaza-action secondary">
        Ver mapa e lista de lugares
      </NuxtLink>
    </nav>

    <div v-if="currentIntroStep" class="plaza-intro-backdrop">
      <section class="plaza-intro-dialog" role="dialog" aria-modal="true" aria-labelledby="intro-title">
        <p class="eyebrow">Bem-vindo a Athenodora · {{ currentIntroStep.position }} de {{ introSteps.length }}</p>
        <h2 id="intro-title">{{ currentIntroStep.title }}</h2>
        <p>{{ currentIntroStep.description }}</p>
        <div class="intro-actions">
          <button type="button" class="plaza-action secondary" @click="finishIntro">Pular apresentação</button>
          <button type="button" class="plaza-action" @click="advanceIntro">
            {{ currentIntroStep.position === introSteps.length ? 'Concluir' : 'Próximo' }}
          </button>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { cityLightPeriodForHour, type CityLightPeriod } from '../cityLight';
import GuildPuppetCanvas from '~/features/hall/components/GuildPuppetCanvas.vue';
import { getBrowserHallFallbackProfile } from '~/features/hall/composables/useHallLife';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import PlazaIllustration from '~/art-source/mockups/city-plaza-gemini-02.png?url';

const lightLabels: Record<CityLightPeriod, string> = {
  dawn: 'Amanhecer',
  day: 'Dia',
  dusk: 'Entardecer',
  night: 'Noite',
};
const imageFailed = ref(false);
const lightweight = ref(true);
const lightPeriod = ref<CityLightPeriod>('day');
const showResidents = ref(false);
const introStep = ref<number | null>(null);
const introSteps = [
  {
    title: 'A praça conecta os lugares',
    description: 'A ilustração é apenas um caminho visual; use o mapa para explorar os destinos abertos.',
  },
  {
    title: 'O mapa continua acessível',
    description: 'Abra a lista de lugares pelo botão do mapa ou pela navegação da Guilda.',
  },
  {
    title: 'Siga pelo Portão',
    description: 'O Portão leva ao Salão de Crônicas. Você pode voltar à Guilda a qualquer momento.',
  },
];
const currentIntroStep = computed(() => {
  if (introStep.value === null) return null;
  const step = introSteps[introStep.value];
  return step ? { ...step, position: introStep.value + 1 } : null;
});
const introStorageKey = 'secondbrain.city.plaza-intro-seen';
const { playDoorCloseSound, playFootstepsStoneSound } = useGuildAudio();
let lightTimer: ReturnType<typeof setInterval> | undefined;

function updateLighting() {
  lightPeriod.value = cityLightPeriodForHour(new Date().getHours());
}

function playReturnSound() {
  playDoorCloseSound(400);
  playFootstepsStoneSound();
}

function finishIntro() {
  introStep.value = null;
  try {
    localStorage.setItem(introStorageKey, 'true');
  } catch (error) {
    console.warn('Não foi possível salvar a conclusão da apresentação da praça.', error);
  }
}

function advanceIntro() {
  if (introStep.value === null) return;
  if (introStep.value === introSteps.length - 1) {
    finishIntro();
    return;
  }
  introStep.value += 1;
}

onMounted(() => {
  updateLighting();
  lightTimer = setInterval(updateLighting, 60_000);

  try {
    if (localStorage.getItem(introStorageKey) !== 'true') introStep.value = 0;
  } catch (error) {
    console.warn('Não foi possível verificar a apresentação da praça; ela será exibida.', error);
    introStep.value = 0;
  }

  const profile = getBrowserHallFallbackProfile();
  lightweight.value = profile.conservative || !profile.allowPuppets;
  showResidents.value = !lightweight.value;
});

onBeforeUnmount(() => {
  if (lightTimer) clearInterval(lightTimer);
});
</script>

<style scoped src="./CityPlazaScene.css"></style>
