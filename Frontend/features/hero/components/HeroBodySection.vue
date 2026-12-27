<template>
  <!-- Corpo: exercício e peso registrados à mão. Não é do jogo, então aparece também no modo simples. -->
  <section class="body-section" aria-labelledby="hero-body-title">
    <div class="section-head">
      <h3 id="hero-body-title" class="section-title">Corpo</h3>
      <button type="button" class="btn" @click="openWellbeingLog()">Registrar peso e exercício</button>
    </div>
    <div class="facts">
      <dl>
        <div>
          <dt>Exercício</dt>
          <dd>{{ wellbeing.exercise7d }} min nesta semana</dd>
        </div>
        <div>
          <dt>Peso</dt>
          <dd>{{ weight }}</dd>
        </div>
      </dl>
      <label v-if="gameOn" class="body-toggle">
        <input
          type="checkbox"
          :checked="wellbeing.settings.bodyFollowsLogs"
          @change="wellbeing.setBodyFollowsLogs(($event.target as HTMLInputElement).checked)"
        />
        O corpo do herói segue meus registros
      </label>
    </div>
    <p class="note">
      Os registros ficam na sua conta e aparecem em todos os aparelhos. Peso e exercício não vão para a
      IA.
      <button v-if="wellbeing.entries.length" type="button" class="link" @click="clearLogs">
        Apagar registros
      </button>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import { openWellbeingLog } from '~/composables/ui/useWellbeingDialog';
import { useGameOn } from '~/composables/useGameSwitch';
import { useWellbeingStore } from '~/stores/wellbeing';

const wellbeing = useWellbeingStore();
const gameOn = useGameOn();

const weight = computed(() => {
  const kg = wellbeing.latestWeight;
  if (kg === null) return 'sem pesagem';
  const base = wellbeing.baseline;
  const fmt = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (!base || base === kg) return `${fmt(kg)} kg`;
  const d = kg - base;
  return `${fmt(kg)} kg (${d > 0 ? '+' : ''}${fmt(d)} kg da base)`;
});

async function clearLogs() {
  const ok = await askConfirm({
    title: 'Apagar os registros?',
    message:
      'Peso, exercício e energia serão apagados de todos os aparelhos, sem volta. O corpo do herói volta ao desenho.',
    confirmText: 'Apagar',
    danger: true,
  });
  if (ok) wellbeing.clearAll();
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.body-section {
  break-inside: avoid;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 1.5rem;
  margin-bottom: 0.45rem;
  font-size: 0.9rem;
}

dl {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 1.75rem;
  margin: 0;
}

dl > div {
  display: flex;
  gap: 0.45rem;
}

dt {
  color: var(--ink-soft);
}

dd {
  margin: 0;
  font-weight: 600;
}

.body-toggle {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  cursor: pointer;
}

.body-toggle input {
  accent-color: hsl(38, 70%, 35%);
}

/* com altura de dedo, no meio da frase ele abriria um vão entre as linhas */
html.is-phone .note .link {
  display: block;
}

html.is-phone .body-toggle {
  min-height: 44px;
}

html.is-phone .body-toggle input {
  width: 22px;
  height: 22px;
}
</style>
