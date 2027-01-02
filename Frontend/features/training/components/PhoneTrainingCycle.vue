<!--
  O ciclo de treino no celular: a trilha até a data final, o bloco de agora com as semanas dele e os próximos blocos.
  Um ciclo por vez na tela; os outros ficam numa lista no fim.
-->
<template>
  <PhoneAcademyPage
    title="Ciclo"
    :sub="sub"
    art="training-cycle"
    back-label="Voltar ao Campo de Treino"
    @close="$emit('close')"
  >
    <div v-if="!macro" class="lf-blank">
      <PhoneTrainingMedal name="hourglass" />
      <p>
        <strong>Nenhum ciclo ainda</strong>
        Um ciclo junta semanas fortes e leves até uma data que importa para você.
      </p>
    </div>
    <template v-else>
      <section class="macro">
        <div class="title">
          <p>
            <strong>{{ macro.title }}</strong>
            <span class="lf-small">{{ macro.goal }}</span>
          </p>
          <em v-if="macro.active">ativo</em>
          <button
            v-else
            type="button"
            class="lf-plain follow"
            :aria-label="`Seguir o ciclo ${macro.title}`"
            :disabled="busy"
            @click="activateMacrocycle(macro.id)"
          >
            Seguir
          </button>
          <button
            type="button"
            class="tp-trash"
            :aria-label="`Remover o ciclo ${macro.title}`"
            @click="dropMacro(macro)"
          >
            <Trash2 :size="17" aria-hidden="true" />
          </button>
        </div>
        <svg viewBox="0 0 320 48" class="trail" role="img" :aria-label="trailText">
          <path :d="trailPath()" class="road" />
          <path v-if="progress?.ratio" :d="trailPath(progress.ratio)" class="walked" />
          <circle v-bind="at(0)" r="6" class="start" />
          <g v-if="progress?.ratio != null" :transform="`translate(${here.x} ${here.y})`">
            <circle r="13" fill="#e0552f33" />
            <circle r="8.5" class="now" />
          </g>
          <g :transform="`translate(${end.x} ${end.y})`">
            <path d="M0 8V-16" stroke="#3a1d0b" stroke-width="2.4" />
            <path d="M0-16L13-10.500L0-5z" fill="#b5301c" stroke="#5a160d" />
          </g>
          <text v-if="!(here.x < 62)" x="2" y="46">{{ formatShortDate(macro.startDate) }}</text>
          <text
            v-if="progress?.ratio != null"
            :x="Math.max(15, Math.min(305, here.x))"
            y="46"
            class="today"
          >
            hoje
          </text>
          <text v-if="!(here.x > 262)" x="318" y="46" text-anchor="end">
            {{ formatShortDate(macro.targetDate) }}
          </text>
        </svg>
      </section>

      <section
        v-for="(block, i) in macro.mesocycles"
        :key="block.id"
        class="block"
        :class="{ 'is-open': block.id === openBlock }"
      >
        <div class="title">
          <button
            type="button"
            class="fold"
            :aria-expanded="block.id === openBlock"
            @click="opened = block.id === openBlock ? 'none' : block.id"
          >
            <b>{{ i + 1 }}</b>
            <span>
              <strong>{{ block.title }}</strong>
              <span class="lf-small">{{ blockLine(block) }}</span>
            </span>
            <span v-if="block.id !== openBlock" class="tp-go" aria-hidden="true">›</span>
          </button>
          <button
            v-if="block.id === openBlock"
            type="button"
            class="tp-trash"
            :aria-label="`Remover o bloco ${block.title}`"
            @click="dropBlock(block)"
          >
            <Trash2 :size="17" aria-hidden="true" />
          </button>
        </div>
        <PhoneTrainingWeeks
          v-if="block.id === openBlock"
          :key="block.id"
          :block="block"
          :today="today"
          :busy="busy"
          @change="(number, plan) => updateMesocycleWeek(macro!.id, block.id, number, { ...plan })"
        />
      </section>

      <button type="button" class="tp-dash" @click="form = 'block'">
        {{ macro.mesocycles.length ? '+ Próximo bloco' : '+ Primeiro bloco' }}
      </button>
      <p v-if="!macro.mesocycles.length" class="lf-small">
        Um bloco são algumas semanas com o mesmo foco, como força ou fôlego.
      </p>

      <template v-if="macrocycles.length > 1">
        <h3 class="lf-heading">Outros ciclos</h3>
        <ul class="tp-rows">
          <li v-for="item in macrocycles.filter((m) => m.id !== macro!.id)" :key="item.id">
            <button type="button" class="tp-row other" @click="((picked = item.id), (opened = ''))">
              <span>
                <strong>{{ item.title }}</strong>
                <span class="lf-small"
                  >{{ formatShortDate(item.startDate) }} a {{ formatShortDate(item.targetDate)
                  }}{{ item.active ? ' · ativo' : '' }}</span
                >
              </span>
              <span class="tp-go" aria-hidden="true">›</span>
            </button>
          </li>
        </ul>
      </template>
    </template>

    <template #foot>
      <button type="button" :class="macro ? 'lf-plain' : 'lf-go'" @click="form = 'cycle'">
        Novo ciclo
      </button>
    </template>

    <PhoneTrainingBlockForm
      v-if="form === 'block' && macro"
      :macro="macro"
      :busy="busy"
      :error="error"
      :save="(payload) => addMesocycle(macro!.id, payload)"
      @close="form = ''"
    />
    <PhoneTrainingCycleForm
      v-if="form === 'cycle'"
      :active="macrocycles.find((m) => m.active)?.title ?? ''"
      :busy="busy"
      :error="error"
      :save="createCycle"
      @close="form = ''"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Trash2 } from 'lucide-vue-next';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import { formatShortDate, todayDateKeyLocal } from '~/features/home/kitchen.types';
import type { Training } from '../composables/useTraining';
import type { TrainingGym } from '../composables/useTrainingSession';
import { blockLine, cycleProgress, holdsDay, trailPath, trailPoint } from '../phoneTrainingPages';
import type { MacrocycleItem, MesocycleItem } from '../training.types';
import PhoneTrainingBlockForm from './PhoneTrainingBlockForm.vue';
import PhoneTrainingCycleForm from './PhoneTrainingCycleForm.vue';
import PhoneTrainingMedal from './PhoneTrainingMedal.vue';
import PhoneTrainingWeeks from './PhoneTrainingWeeks.vue';
import './PhoneTrainingPages.css';

const props = defineProps<{ training: Training; gym: TrainingGym }>();
defineEmits<{ close: [] }>();
const {
  macrocycles,
  busy,
  error,
  createMacrocycle,
  activateMacrocycle,
  deleteMacrocycle,
  addMesocycle,
  updateMesocycleWeek,
  deleteMesocycle,
} = props.training;

const today = todayDateKeyLocal();
const form = ref<'' | 'block' | 'cycle'>('');
const picked = ref('');
const macro = computed(
  () =>
    macrocycles.value.find((m) => m.id === picked.value) ??
    macrocycles.value.find((m) => m.active) ??
    macrocycles.value[0],
);
const progress = computed(() => (macro.value ? cycleProgress(macro.value, today) : null));

const sub = computed(() => {
  const now = progress.value;
  if (!macro.value || !now) return 'As semanas até o seu objetivo';
  if (now.week) return `Semana ${now.week} de ${now.total}`;
  return now.over
    ? `Terminou em ${formatShortDate(macro.value.targetDate)}`
    : `Começa em ${formatShortDate(macro.value.startDate)}`;
});
const trailText = computed(
  () =>
    `De ${formatShortDate(macro.value!.startDate)} a ${formatShortDate(macro.value!.targetDate)}. ${sub.value}.`,
);

const end = trailPoint(1);
const here = computed(() => trailPoint(progress.value?.ratio ?? 0.5));
function at(ratio: number) {
  const { x, y } = trailPoint(ratio);
  return { cx: x, cy: y };
}

/** o bloco aberto: o que a pessoa tocou ou, antes disso, o de agora */
const opened = ref('');
const openBlock = computed(() => {
  const blocks = macro.value?.mesocycles ?? [];
  if (opened.value === 'none' || blocks.some((b) => b.id === opened.value)) return opened.value;
  return (blocks.find((b) => holdsDay(b, today)) ?? blocks.find((b) => b.startDate > today))?.id ?? '';
});

async function createCycle(payload: Record<string, unknown>) {
  const created = await createMacrocycle(payload);
  if (created) picked.value = created.id;
  return created;
}

async function dropMacro(item: MacrocycleItem) {
  const sure = await askConfirm({
    title: 'Remover este ciclo?',
    message: `"${item.title}" e os blocos dele são apagados. Os treinos já marcados ficam.`,
    confirmText: 'Remover',
    danger: true,
  });
  if (sure) await deleteMacrocycle(item.id);
}
async function dropBlock(block: MesocycleItem) {
  const id = macro.value!.id;
  const sure = await askConfirm({
    title: 'Remover este bloco?',
    message: `"${block.title}" e as semanas planejadas dele são apagados.`,
    confirmText: 'Remover',
    danger: true,
  });
  if (sure) await deleteMesocycle(id, block.id);
}
</script>

<style scoped>
.macro,
.block {
  flex: none;
  border: 1.25px solid #a67e48;
  border-radius: 12px;
  background: #fffaf0aa;
}

.macro {
  padding: 9px 13px 10px;
  box-shadow: 0 2px 5px #46280a2e;
}

.title {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.title > p {
  flex: 1;
  min-width: 0;
}

.macro strong {
  display: block;
  color: #5a2412;
  font: 400 1.32rem/1.15 var(--font-guild-title);
  overflow-wrap: anywhere;
}

.macro em {
  margin-top: 2px;
  padding: 1px 9px;
  border-radius: 99px;
  background: #35703f;
  color: #fff6dc;
  font: 600 0.68rem/1.5 var(--font-guild-body);
}

.follow {
  margin-top: -3px;
  padding: 0 11px;
  box-shadow: none;
  font-size: 0.78rem;
}

.macro .tp-trash {
  margin-block: -9px;
}

.trail {
  display: block;
  width: 100%;
  max-width: 480px;
  margin: 5px auto 0;
}

.trail text {
  fill: #6d4c2c;
  font: 400 11px var(--font-guild-body);
}

.trail .today {
  fill: #8a2413;
  font-weight: 700;
  text-anchor: middle;
}

.road {
  fill: none;
  stroke: #b9935a;
  stroke-width: 2.4;
  stroke-dasharray: 6 5;
}

.walked {
  fill: none;
  stroke: #3f7f4c;
  stroke-width: 3.6;
}

.start {
  fill: #4b8a55;
  stroke: #1f4428;
  stroke-width: 1.5;
}

.now {
  fill: #b5301c;
  stroke: #e5b65c;
  stroke-width: 2.4;
}

/* ---------- blocos ---------- */
.block {
  padding: 5px 12px;
  border-color: #c9a46a;
}

.block.is-open {
  padding: 7px 12px 12px;
  border: 1.5px solid #9a3524;
  background: #f8dfc9b0;
  box-shadow: 0 0 0 3px #e0552f1c;
}

.fold {
  display: flex;
  flex: 1;
  gap: 10px;
  align-items: center;
  min-width: 0;
  color: inherit;
  text-align: left;
}

.fold > span:nth-child(2) {
  flex: 1;
  min-width: 0;
}

.fold strong {
  display: block;
  font-size: 0.94rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.fold b {
  display: grid;
  flex: none;
  place-items: center;
  width: 27px;
  height: 27px;
  border: 2px solid #8a5f2c;
  border-radius: 50%;
  background: #fff7e2;
  color: #6b3a12;
  font-size: 0.8rem;
}

.is-open .fold b {
  border-color: #e5b65c;
  background: #b5301c;
  color: #fff0cf;
}

.tp-go {
  color: #8a5f2c;
  font-size: 1.15rem;
}

.other {
  grid-template-columns: minmax(0, 1fr) auto;
}
</style>
