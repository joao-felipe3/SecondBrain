<template>
  <!-- Visão "agora": o centro da sala diz uma coisa só -->
  <div class="now">
    <p v-if="due" class="due">
      {{ due.name }} já aconteceu?
      <button type="button" class="link" @click="$emit('happened', due.blockId)">Sim</button>
      <button
        v-if="canSkipAnchor(due)"
        type="button"
        class="link skip"
        @click="$emit('skipped', due.blockId)"
      >
        Pulei
      </button>
    </p>

    <template v-if="awayUntil">
      <p class="eyebrow">Ausência</p>
      <h2 class="quest">Você está fora</h2>
      <p class="when">Nada vence nem é cobrado até {{ shortDay(awayUntil) }}.</p>
    </template>

    <template v-else-if="state.phase === 'over'">
      <p class="eyebrow">Agora</p>
      <h2 class="quest">O dia acabou</h2>
      <p class="when">Não há mais janela livre hoje.</p>
      <button type="button" class="go" @click="$emit('close-day')">Encerrar o dia</button>
    </template>

    <template v-else>
      <p class="eyebrow">{{ eyebrow }}</p>
      <h2 class="quest">{{ quest?.name ?? 'Nada pede pressa' }}</h2>
      <p class="when">{{ when }}</p>
      <template v-if="quest">
        <button type="button" class="go" @click="$emit('start', quest.id)">
          {{ state.phase === 'free' ? 'Começar' : 'Começar mesmo assim' }}
        </button>
      </template>
    </template>

    <div class="links">
      <button v-if="!awayUntil && state.quests.length > 1" type="button" class="link" @click="skip += 1">
        Trocar
      </button>
      <button v-if="canReschedule" type="button" class="link all" @click="$emit('reschedule')">
        Atrasei, reorganizar
      </button>
      <button type="button" class="link all" @click="$emit('full-day')">Ver o dia inteiro</button>
    </div>
    <CyclePlanLine class="link" :class="{ gone: due || debtNote(light) }" @open="$emit('open-plan')" />
    <WeekFitLine class="link" @open="$emit('open-plan')" />
    <HeldHeavyLine
      v-if="!awayUntil && state.phase !== 'over'"
      class="link held"
      :class="{ gone: due }"
      short
      :light="light"
    />
    <RecoveryDayLine
      v-if="!awayUntil && state.phase !== 'over'"
      class="link held"
      :class="{ gone: due }"
      short
      :cycle-day="cycleDay"
      :light="light"
    />
    <TrainingDayLine
      v-if="!awayUntil && state.phase !== 'over'"
      class="link held"
      :class="{ gone: due }"
      :training="training"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { canSkipAnchor } from '~/composables/utils/anchorStack';
import { clock } from '~/composables/utils/dayAllocation';
import { shortDay } from '~/composables/utils/waiting';
import { debtNote, type LightDayView } from '~/composables/utils/effort';
import type { CycleDayView, TrainingDayView } from '~/composables/useDayPlan';
import type { NowState } from '~/composables/utils/dayNow';
import CyclePlanLine from '~/features/mirror/components/CyclePlanLine.vue';
import RecoveryDayLine from '~/features/mirror/components/RecoveryDayLine.vue';
import TrainingDayLine from '~/features/training/components/TrainingDayLine.vue';
import HeldHeavyLine from '~/features/durability/components/HeldHeavyLine.vue';
import WeekFitLine from '~/features/mirror/components/WeekFitLine.vue';
import type { AnchorDayItem } from '~/features/day/composables/useDay';

const props = defineProps<{
  state: NowState;
  due: AnchorDayItem | null;
  canReschedule?: boolean;
  light?: LightDayView | null;
  cycleDay?: CycleDayView | null;
  training?: TrainingDayView | null;
  /** O último dia da ausência que cobre hoje. */
  awayUntil?: string;
}>();
defineEmits<{
  (e: 'start', taskId: string): void;
  (e: 'happened' | 'skipped', blockId: string): void;
  (e: 'full-day' | 'close-day' | 'reschedule' | 'open-plan'): void;
}>();

const skip = ref(0);
const quest = computed(() => {
  const list = props.state.quests;
  return list.length ? list[skip.value % list.length] : null;
});

const eyebrow = computed(() => {
  const { phase, block, window } = props.state;
  if (phase === 'free') return 'Agora';
  if (block) return `Agora: ${block.name} até ${clock(block.end)}`;
  return 'Daqui a pouco';
});

const when = computed(() => {
  const { phase, minutesLeft, window, next } = props.state;
  const until = next && next.start >= window!.end ? `até ${next.name}` : `até ${clock(window!.end)}`;
  const span =
    phase === 'free'
      ? `${minutesLeft} min livres ${until}`
      : `Às ${clock(window!.start)} você tem ${minutesLeft} min livres`;
  if (!quest.value) return span;
  const from = quest.value.stackedTo ? ` · preparada para depois de ${quest.value.stackedTo}` : '';
  return `${span} · pede ${quest.value.minutes} min${from}`;
});
</script>

<style scoped>
.now {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5cqw;
  padding: 0 2cqw;
  text-align: center;
  color: #35190a;
}
.eyebrow {
  margin: 0;
  font-size: max(11px, 0.85cqw);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #7a4a1c;
}
.quest {
  margin: 0;
  display: -webkit-box;
  flex: 0 0 auto;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(16px, 1.4cqw);
  line-height: 1.2;
}
.when {
  margin: 0;
  font-size: max(11px, 0.9cqw);
  font-style: italic;
}
.go {
  margin-top: 0.4cqw;
  padding: 0.55cqw 3cqw;
  border: 2px solid #5a130b;
  border-radius: 0.5cqw;
  background: linear-gradient(180deg, #9a2f1e, #62150c);
  color: #f8e3b4;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(13px, 1.15cqw);
  cursor: pointer;
}
.go:hover {
  filter: brightness(1.15);
}
.link {
  border: 0;
  background: none;
  color: #6a4520;
  font: inherit;
  font-size: max(11px, 0.8cqw);
  text-decoration: underline;
  cursor: pointer;
}
/* só o convite é sublinhado, não a frase */
.held {
  white-space: nowrap;
  text-decoration: none;
}
/* o pergaminho não tem altura para mais uma linha: a pergunta da âncora vem antes de todas, e a dívida, antes do plano */
.link.gone {
  display: none;
}
.links {
  display: flex;
  gap: 1.6cqw;
}
.all {
  opacity: 0.8;
}
.skip {
  margin-left: 0.6em;
}
.due {
  margin: 0;
  font-size: max(11px, 0.8cqw);
}
/* a letra tem um mínimo e o pergaminho não: na janela estreita, quem cede é a entrelinha */
@media (max-width: 1150px) {
  .now {
    line-height: 1.2;
  }
}
</style>
