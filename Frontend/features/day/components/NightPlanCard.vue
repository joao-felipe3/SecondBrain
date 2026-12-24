<template>
  <!-- A sugestão da noite (Fase 16): no pergaminho da sala ou numa folha do celular, até a pessoa responder -->
  <section class="night" :class="{ 'is-phone': phone }" aria-label="Sugestão para hoje">
    <header class="head">
      <h2 class="title">Sugestão para hoje</h2>
      <WhyLink id="night-plan" />
    </header>
    <ol class="focuses">
      <li v-for="focus in focuses" :key="focus.id" class="focus">
        <span class="text">
          <strong class="name" :title="focus.name">{{ focus.name }}</strong>
          <span class="why" :title="focus.why">{{ focus.why }}</span>
        </span>
        <span class="size">
          <span>{{ sizeText(focus) }}</span>
          <span>{{ whenText(focus) }}</span>
        </span>
        <button
          type="button"
          class="link"
          :disabled="busy"
          :aria-label="`${focus.canSwap ? 'Trocar' : 'Tirar'} ${focus.name}`"
          @click="$emit('swap', focus.id)"
        >
          {{ focus.canSwap ? 'Trocar' : 'Tirar' }}
        </button>
      </li>
    </ol>
    <div class="actions">
      <button type="button" class="go" :disabled="busy" @click="$emit('accept')">Aceitar</button>
      <button type="button" class="link" :disabled="busy" @click="$emit('ignore')">Ignorar</button>
      <button v-if="swapped" type="button" class="link" :disabled="busy" @click="$emit('undo')">
        Desfazer troca
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import WhyLink from '~/components/shared/WhyLink.vue';
import { clock } from '~/composables/utils/dayAllocation';
import type { NightFocus } from '~/features/day/composables/useNightPlan';
import { minutesText } from '~/features/tasks/composables/taskRow';

defineProps<{ focuses: NightFocus[]; swapped: boolean; busy: boolean; phone?: boolean }>();
defineEmits<{ (e: 'swap', taskId: string): void; (e: 'accept' | 'ignore' | 'undo'): void }>();

const sizeText = ({ minutes, cost }: NightFocus): string =>
  minutesText(minutes) + (cost === null ? '' : ` · Energia ${cost}`);
const whenText = ({ start, end }: NightFocus): string =>
  start === null || end === null ? 'não cabe numa janela' : `${clock(start)} às ${clock(end)}`;
</script>

<style scoped>
.night {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.35cqw;
  height: 100%;
  padding: 0 2cqw;
  color: #35190a;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0 1.2cqw;
}
.title {
  margin: 0;
  font-size: max(11px, 0.85cqw);
  font-weight: 400;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #7a4a1c;
}
.focuses {
  display: flex;
  flex-direction: column;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.focus {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 0.9cqw;
  padding: 0.2cqw 0;
}
.focus + .focus {
  border-top: 1px solid rgba(106, 69, 32, 0.35);
}
.text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
/* o pergaminho não cresce: o que não couber fica no título, ao passar o mouse */
.name,
.why {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  line-clamp: 1;
}
.name {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(13px, 0.95cqw);
  line-height: 1.25;
}
.why,
.size {
  font-size: max(11px, 0.72cqw);
  line-height: 1.25;
}
.why {
  -webkit-line-clamp: 2;
  line-clamp: 2;
}
.size {
  display: flex;
  flex-direction: column;
  color: #6a4520;
  text-align: right;
  white-space: nowrap;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.3cqw 1.4cqw;
}
.go {
  padding: 0.4cqw 2.4cqw;
  border: 2px solid #5a130b;
  border-radius: 0.5cqw;
  background: linear-gradient(180deg, #9a2f1e, #62150c);
  color: #f8e3b4;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(13px, 1cqw);
  cursor: pointer;
}
.go:hover {
  filter: brightness(1.15);
}
.link {
  flex: 0 0 auto;
  padding: 0;
  border: 0;
  background: none;
  color: #6a4520;
  font: inherit;
  font-size: max(11px, 0.8cqw);
  text-decoration: underline;
  cursor: pointer;
}
.night button:disabled {
  opacity: 0.6;
  cursor: default;
}

.is-phone {
  gap: 6px;
  height: auto;
  margin-top: 8px;
  padding: 14px 16px 6px;
}
.is-phone .head {
  justify-content: space-between;
}
.is-phone .title {
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
  color: inherit;
}
.is-phone .focus {
  grid-template-columns: 1fr auto;
  gap: 2px 12px;
  padding: 8px 0;
}
.is-phone .size {
  flex-direction: row;
  flex-wrap: wrap;
  grid-row: 2;
  text-align: left;
}
.is-phone .size span + span::before {
  content: '\00a0· ';
}
.is-phone .link {
  grid-row: 1 / 3;
  grid-column: 2;
}
.is-phone .name,
.is-phone .why {
  -webkit-line-clamp: none;
  line-clamp: none;
}
.is-phone .name {
  font-family: inherit;
  font-size: 1rem;
}
.is-phone .why,
.is-phone .size {
  font-size: 0.88rem;
}
.is-phone .actions {
  justify-content: flex-start;
  gap: 4px 18px;
}
.is-phone .go {
  min-height: 48px;
  padding: 8px 26px;
  border-radius: 8px;
  font: inherit;
  font-weight: 600;
}
.is-phone .link {
  min-width: 48px;
  min-height: 48px;
  font-size: 0.94rem;
}
</style>
