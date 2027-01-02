<!--
  Uma reflexão, uma pergunta por vez. A da semana começa pelo que falta agradecer, quando há; a visão de fora só abre
  depois que a pessoa diz que já esfriou.
-->
<template>
  <PhoneRoomSheet
    :vault="vault"
    :title="reflectionTitle(kind)"
    :save="last ? 'Guardar' : 'Próxima'"
    :ready="intro === 'calm' ? cooled : !last || written"
    :dirty="written"
    @close="$emit('close')"
    @save="forward"
  >
    <div class="rp-steps" role="img" :aria-label="`Passo ${step + 1} de ${total}`">
      <i v-for="n in total" :key="n" :class="{ 'is-done': n <= step + 1 }" />
    </div>
    <template v-if="intro === 'calm'">
      <p class="lf-text">
        Sem placar nem quem tem razão. Se ainda dói na hora, respire, beba água e volte depois.
      </p>
      <label class="lf-switch is-boxed">
        <span>Já esfriou um pouco</span>
        <input v-model="cooled" type="checkbox" data-input="cooled" />
      </label>
    </template>
    <template v-else-if="intro === 'thanks'">
      <p class="lf-text">Desta semana, falta agradecer:</p>
      <ul class="lf-list">
        <li v-for="item in thanks" :key="item.id">
          <p class="lf-item">
            <strong>{{ item.title }}</strong>
          </p>
          <button
            type="button"
            class="lf-plain"
            :disabled="busy"
            @click="vault.updateCareItem(item.id, { thanked: true })"
          >
            Agradeci
          </button>
        </li>
      </ul>
      <p v-if="!thanks.length" class="lf-text">Tudo agradecido.</p>
    </template>
    <label v-else-if="question" :key="question.field" class="lf-field">
      {{ question.ask }}
      <textarea
        v-model="answers[question.field]"
        class="lf-input"
        rows="4"
        maxlength="2000"
        placeholder="Escreva do seu jeito"
        :data-input="`answer-${question.field}`"
      />
    </label>
    <p v-if="question" class="lf-small">
      {{
        kind === 'my_side'
          ? `Escreva como se ${person.displayName} pudesse ler.`
          : 'Pode pular qualquer uma.'
      }}
    </p>
    <button v-if="step" type="button" class="back" @click="step -= 1">‹ Voltar uma</button>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { ReflectionKind } from '../journal.types';
import { questionsOf, reflectionTitle, weekGratitudes } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  kind: ReflectionKind;
}>();
const emit = defineEmits<{ close: [] }>();

const { careItems, busy } = props.vault;
const week = computed(() => weekGratitudes(careItems.value, todayKey()));
const thanks = computed(() => week.value.filter((item) => !item.thanked));
const questions = questionsOf(props.kind, props.person.displayName);
/** o passo antes das perguntas */
const before =
  props.kind === 'after_fight'
    ? 'calm'
    : props.kind === 'weekly' && thanks.value.length
      ? 'thanks'
      : null;
const total = questions.length + (before ? 1 : 0);

const step = ref(0);
const intro = computed(() => (step.value === 0 ? before : null));
const question = computed(() => (intro.value ? null : questions[step.value - (before ? 1 : 0)]));
const last = computed(() => step.value === total - 1);
const cooled = ref(false);
const answers = reactive<Record<string, string>>(
  Object.fromEntries(questions.map(({ field }) => [field, ''])),
);
const written = computed(() => Object.values(answers).some((text) => text.trim()));

async function forward() {
  if (!last.value) {
    step.value += 1;
    return;
  }
  const saved = await props.vault.createReflection({
    personId: props.person.id,
    kind: props.kind,
    ...answers,
    ...(props.kind === 'after_fight' ? { cooledDown: true } : {}),
    ...(props.kind === 'weekly' ? { reviewedGratitudeIds: week.value.map((item) => item.id) } : {}),
  });
  if (saved) emit('close');
}
</script>

<style scoped>
.back {
  justify-self: start;
  padding: 0 4px;
  color: #7a2416;
  font-size: 0.8rem;
  font-weight: 600;
}
</style>
