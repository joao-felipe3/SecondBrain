<template>
  <!-- O que só aparece em alguns dias: o aviso de ruído e o modo vitórias pequenas. Num dia comum, nada. -->
  <div v-if="noise || smallWins?.active || offersWins" class="notices">
    <!-- aviso de ruído (item 24, opt-in): muitas triviais hoje; sugere uma missão profunda -->
    <div v-if="noise" class="callout is-noise" role="status">
      <p>
        Isso está virando ruído: {{ noise.trivialsToday }} tarefas triviais hoje, cada uma rendendo
        menos.
        <template v-if="noise.suggestion">
          Que tal uma missão profunda? <strong>{{ noise.suggestion.name }}</strong>
        </template>
      </p>
      <div class="callout-actions">
        <button v-if="noise.suggestion" type="button" class="btn" @click="startSuggestion">
          Encarar agora
        </button>
        <WhyLink id="noise" />
      </div>
    </div>

    <!-- modo vitórias pequenas (item 20): oferta opt-in depois de dias difíceis -->
    <div v-if="smallWins?.active" class="callout is-wins" role="status">
      <p>
        Modo vitórias pequenas ligado {{ untilLabel(smallWins.until) }}: missões fáceis e tarefas fáceis
        valendo o dobro.
      </p>
      <button type="button" class="btn" @click="stopSmallWins()">Encerrar agora</button>
    </div>
    <div v-else-if="offersWins" class="callout is-wins" role="status">
      <p>
        Os últimos dias foram difíceis. Quer ligar o modo vitórias pequenas? Missões bem fáceis e tarefas
        fáceis valendo o dobro, por um tempo.
      </p>
      <div class="callout-actions">
        <button
          v-for="hours in smallWins!.durations"
          :key="hours"
          type="button"
          class="btn"
          @click="startSmallWins(hours)"
        >
          {{ hours }} h
        </button>
        <button type="button" class="btn is-quiet" @click="stopSmallWins()">Agora não</button>
        <WhyLink id="small-wins" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { currentCharacter, useCharacter } from '~/composables/useCharacter';
import { useHelpOffer } from '~/composables/useHelpOffer';
import { playTask } from '~/composables/usePlayTask';
import { notify } from '~/composables/ui/useNotice';
import { untilLabel } from '~/composables/utils/character';
import { usePlayerStore } from '~/stores/player';
import { useTaskStore } from '~/stores/task';

const player = usePlayerStore();
const taskStore = useTaskStore();
/** Num dia ruim, uma oferta por vez: as outras esperam a da vez ser resolvida. */
const { help } = useHelpOffer();

const noise = computed(() =>
  currentCharacter.value?.noise?.warning ? currentCharacter.value.noise : null,
);
const smallWins = computed(() => currentCharacter.value?.smallWins);
const offersWins = computed(() => smallWins.value?.offered === true && help.value === 'small-wins');
// as ações pegam a API na hora: a ficha também monta onde ela não existe, como nos testes
const startSmallWins = (hours: number) => useCharacter().startSmallWins(hours);
const stopSmallWins = () => useCharacter().stopSmallWins();

/** "Encarar agora": começa um foco na missão profunda sugerida, e a ficha sai da frente. */
function startSuggestion() {
  const suggestion = noise.value?.suggestion;
  if (!suggestion) return;
  const task = taskStore.tasks.find((t) => (t._id ?? t.id) === suggestion.id) ?? {
    _id: suggestion.id,
    name: suggestion.name,
  };
  if (playTask(task) === 'busy') notify('Já há um foco em andamento: termine ou pare antes.', 'info');
  else player.closeSheet();
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.callout + .callout {
  margin-top: 0.5rem;
}

.is-wins {
  --tone: 145, 45%, 28%;
}
</style>
