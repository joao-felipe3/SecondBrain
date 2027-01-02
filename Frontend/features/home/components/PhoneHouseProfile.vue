<!-- O perfil da Cozinha no celular: gostos, dias de treino, metas em faixas e privacidade. Cada toque já guarda. -->
<template>
  <PhoneAcademyPage
    title="Perfil"
    sub="Gostos e metas"
    art="house-profile"
    back-label="Voltar à Casa"
    @close="$emit('close')"
  >
    <p v-if="!profile" class="lf-text">{{ loading ? 'Buscando o perfil…' : 'O perfil não abriu.' }}</p>
    <template v-else>
      <div class="hp-facts rows">
        <button type="button" @click="sheet = 'goal'">
          <span>Objetivo</span><strong>{{ GOAL_LABELS[profile.goal] }}</strong
          ><i aria-hidden="true">›</i>
        </button>
        <button v-for="(list, key) in PROFILE_LISTS" :key="key" type="button" @click="sheet = key">
          <span>{{ list.title }}</span
          ><strong>{{ listLine(profile[key]) }}</strong
          ><i aria-hidden="true">›</i>
        </button>
      </div>

      <div class="lf-field">
        Dias em que posso treinar
        <div class="days" role="group" aria-label="Dias em que posso treinar">
          <button
            v-for="(letter, i) in DAY_LETTERS"
            :key="letter"
            type="button"
            :aria-label="DAY_NAMES[i]"
            :aria-pressed="profile.trainingDays.includes((i + 1) % 7)"
            :disabled="busy"
            @click="toggleDay((i + 1) % 7)"
          >
            {{ letter }}
          </button>
        </div>
      </div>

      <button v-if="!profile.numberlessMode" type="button" class="hp-line" @click="sheet = 'targets'">
        <PhoneHouseMedal name="scales" />
        <span>
          <strong>Metas em faixas</strong><small>{{ targetsLine(profile) }}</small>
        </span>
        <i aria-hidden="true">›</i>
      </button>

      <div class="switches">
        <label v-for="item in switches" :key="item.label" class="lf-switch">
          <span>
            {{ item.label }}<small v-if="item.hint" class="lf-small">{{ item.hint }}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            :checked="item.on"
            :disabled="busy"
            @change="flip($event, item.change)"
          />
        </label>
      </div>
    </template>

    <template #foot>
      <div class="lf-row">
        <button type="button" class="lf-plain is-wide" :disabled="busy" @click="exportHealthData">
          Baixar dados
        </button>
        <button type="button" class="lf-plain is-wide is-danger" :disabled="busy" @click="wipe">
          Apagar tudo
        </button>
      </div>
    </template>

    <template v-if="profile">
      <PhoneTargets
        v-if="sheet === 'targets'"
        :targets="profile.nutritionTargets ?? null"
        :busy="busy"
        :error="error"
        :save="(nutritionTargets) => store({ nutritionTargets })"
        @close="sheet = ''"
      />
      <PhoneProfileGoal
        v-else-if="sheet === 'goal'"
        :profile="profile"
        :busy="busy"
        :error="error"
        :save="store"
        @close="sheet = ''"
      />
      <PhoneProfileList
        v-else-if="sheet"
        :key="sheet"
        :list="sheet"
        :words="profile[sheet]"
        :busy="busy"
        :error="error"
        :save="store"
        @close="sheet = ''"
      />
    </template>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import { DAY_LETTERS, DAY_NAMES } from '~/features/training/phoneTraining';
import type { useKitchen } from '../composables/useKitchen';
import { GOAL_LABELS, type HealthProfile } from '../kitchen.types';
import { listLine, PROFILE_LISTS, targetsLine, type ProfileList } from '../phoneHousePages';
import PhoneHouseMedal from './PhoneHouseMedal.vue';
import PhoneProfileGoal from './PhoneProfileGoal.vue';
import PhoneProfileList from './PhoneProfileList.vue';
import PhoneTargets from './PhoneTargets.vue';
import './PhoneHousePages.css';

// a Casa entrega as mesmas peças a todas as páginas; as que esta não usa não viram atributo do HTML
defineOptions({ inheritAttrs: false });
const props = defineProps<{ kitchen: ReturnType<typeof useKitchen> }>();
defineEmits<{ close: [] }>();
const { profile, loading, busy, notice, error, saveProfile, exportHealthData, deleteAllHealthData } =
  props.kitchen;

const sheet = ref<'' | 'goal' | 'targets' | ProfileList>('');

/** o que mudou já aparece na própria página: o aviso de "guardado" só cobriria o topo */
async function store(change: Partial<HealthProfile>) {
  const saved = await saveProfile(change);
  if (saved) notice.value = null;
  return saved;
}

function toggleDay(day: number) {
  const chosen = profile.value!.trainingDays;
  void store({
    trainingDays: chosen.includes(day)
      ? chosen.filter((item) => item !== day)
      : [...chosen, day].sort((a, b) => a - b),
  });
}

const switches = computed(() => {
  const { numberlessMode, privacy, measurementRemindersEnabled } = profile.value!;
  return [
    {
      label: 'Modo sem números',
      hint: 'Esconde calorias, peso e custo',
      on: numberlessMode,
      change: (on: boolean) => ({ numberlessMode: on }),
    },
    {
      label: 'IA pode ler estes dados',
      hint: privacy.allowHealthAi
        ? 'Ajuda a separar o que você escreve'
        : 'Desligado, nada vai para a IA',
      on: privacy.allowHealthAi,
      change: (on: boolean) => ({ privacy: { allowHealthAi: on } }),
    },
    {
      label: 'Lembrar das medidas',
      hint: '',
      on: measurementRemindersEnabled === true,
      change: (on: boolean) => ({ measurementRemindersEnabled: on }),
    },
  ];
});
async function flip(event: Event, change: (on: boolean) => Partial<HealthProfile>) {
  const box = event.target as HTMLInputElement;
  const on = box.checked;
  // não guardou: a chave volta para onde estava
  if (!(await store(change(on)))) box.checked = !on;
}

async function wipe() {
  const sure = await askConfirm({
    title: 'Apagar tudo da Cozinha?',
    message:
      'Perfil, receitas, cardápios, registros e medidas somem de vez. Se quiser uma cópia, baixe seus dados antes.',
    confirmText: 'Apagar tudo',
    danger: true,
  });
  if (sure) await deleteAllHealthData();
}
</script>

<style scoped>
.rows {
  margin-top: -6px;
}

.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 5px;
}

.days button {
  min-height: 44px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  color: #6b3a12;
  font: 600 0.78rem var(--font-guild-body);
  text-align: center;
}

.days [aria-pressed='true'] {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #6d2014);
  color: #fdeec6;
}

.switches {
  overflow: hidden;
  border: 1.25px solid #a67e48;
  border-radius: 11px;
  background: #fffaf0;
}

.switches .lf-switch {
  box-sizing: border-box;
  min-height: 48px;
  padding: 4px 11px 4px 12px;
  font-size: 0.83rem;
  font-weight: 600;
  line-height: 1.25;
}

.switches .lf-switch + .lf-switch {
  border-top: 1px solid #d3b27a88;
}

.switches small {
  font-weight: 400;
}

@media (max-height: 780px) {
  .switches .lf-switch {
    min-height: 44px;
    padding-block: 2px;
  }
}
</style>
