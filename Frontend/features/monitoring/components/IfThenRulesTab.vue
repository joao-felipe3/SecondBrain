<!-- Regras Se-Então: quando algo acontece, o app lembra do que a pessoa decidiu fazer. Primeiro as que já existem. -->
<template>
  <div class="ifthen">
    <button v-if="composing" type="button" class="link" @click="composing = false">
      ← Voltar às regras
    </button>
    <template v-else>
      <ul v-if="ifThenRules.length" class="rows">
        <li v-for="r in ifThenRules" :key="r._id" class="rule" :class="{ 'is-off': !r.enabled }">
          <p class="rule-text">
            <strong>{{ r.name }}</strong>
            <span class="note">
              {{ r.action.message }}
              <template v-if="r.cooldownMinutes">
                · no máximo uma vez a cada {{ r.cooldownMinutes }} min
              </template>
            </span>
          </p>
          <button
            type="button"
            class="btn"
            :title="r.enabled ? 'Pausar esta regra' : 'Voltar a usar esta regra'"
            @click="attempt(() => toggleIfThenRule(r._id, !r.enabled))"
          >
            {{ r.enabled ? 'Ativa' : 'Pausada' }}
          </button>
          <button
            type="button"
            class="btn is-quiet"
            :aria-label="`Remover a regra ${r.name}`"
            @click="attempt(() => removeIfThenRule(r._id))"
          >
            Remover
          </button>
        </li>
      </ul>
      <p v-else class="lead">
        Um combinado para a hora H: quando algo acontece, o app lembra do que você decidiu fazer.
      </p>
    </template>

    <section class="block" aria-labelledby="ifthen-new">
      <h4 id="ifthen-new" class="sub-title">Nova regra</h4>
      <form class="ifthen-draft" @submit.prevent="onDraft">
        <label class="note" for="ifthen-text"
          >Escreva com as suas palavras, e o app monta a regra:</label
        >
        <div class="line">
          <input
            id="ifthen-text"
            v-model="ruleText"
            type="text"
            class="field grow"
            maxlength="140"
            placeholder="Se eu abrir o Instagram, então ler 1 página"
          />
          <button type="submit" class="btn" :disabled="drafting || ruleText.trim().length < 5">
            {{ drafting ? 'Montando…' : 'Montar regra' }}
          </button>
        </div>
      </form>
      <p v-if="draftNote" class="note" role="status">{{ draftNote }}</p>
      <template v-if="!composing">
        <p class="note">Ou use um modelo:</p>
        <div class="templates">
          <button
            v-for="tpl in templates"
            :key="tpl.name"
            type="button"
            class="btn ifthen-tpl-btn"
            :disabled="busy"
            @click="applyTemplate(tpl)"
          >
            {{ tpl.short }}
          </button>
        </div>
        <button type="button" class="link by-hand" @click="composing = true">Preencher à mão</button>
      </template>
    </section>

    <form v-if="composing" class="block rule-form" @submit.prevent="onCreate">
      <input
        v-model="name"
        type="text"
        class="field"
        maxlength="100"
        aria-label="Nome da regra"
        placeholder="Nome da regra (ex.: Destravar após 2 adiamentos)"
      />
      <div class="line">
        <select v-model="triggerType" class="field grow" aria-label="Gatilho Se">
          <option value="task-postponed">Se adiar tarefa (≥ 2x)</option>
          <option value="distraction-streak">Se 2 distrações seguidas</option>
          <option value="low-checkin">Se check-in baixo (≤ 2)</option>
          <option value="time-of-day">Se horário do dia</option>
          <option value="focus-interrupted">Se foco interrompido</option>
          <option value="dopamine-source">Se abrir uma fonte de dopamina</option>
          <option value="dopamine-quota">Se chegar perto da cota do dia</option>
        </select>
        <select v-model="actionType" class="field grow" aria-label="Ação Então">
          <option value="suggest-5min-sprint">Então sugerir sprint de 5 min</option>
          <option value="resume-mission">Então convidar a retomar missão</option>
          <option value="suggest-decompose">Então sugerir decompor missão</option>
          <option value="suggest-upkeep">Então sugerir upkeep leve</option>
          <option value="suggest-small-wins">Então sugerir pequenas vitórias</option>
          <option value="quick-checkin">Então check-in rápido</option>
          <option value="gentle-nudge">Então lembrete gentil</option>
          <option value="custom-message">Então mensagem própria</option>
          <template v-if="isDopamine">
            <option value="show-intention">Então mostrar a intenção</option>
            <option value="soft-block">Então bloqueio suave</option>
          </template>
        </select>
      </div>

      <label v-if="triggerType === 'time-of-day'" class="line small">
        Horário
        <input v-model="triggerHhmm" type="time" class="field" aria-label="Horário do gatilho" />
      </label>

      <div v-if="isDopamine" class="line small">
        <label class="line">
          Categoria
          <select v-model="category" class="field" aria-label="Categoria da fonte">
            <option value="">Qualquer uma</option>
            <option v-for="(label, id) in DOPAMINE_CATEGORY_LABELS" :key="id" :value="id">
              {{ label }}
            </option>
          </select>
        </label>
        <label v-if="triggerType === 'dopamine-quota'" class="line">
          A partir de
          <input v-model.number="quotaPercent" type="number" min="10" max="100" class="field short" />
          % da cota
        </label>
        <span class="note">Precisa do Guardião aberto no computador.</span>
      </div>

      <input
        v-model="message"
        type="text"
        class="field"
        maxlength="220"
        aria-label="Mensagem que aparece"
        placeholder="Mensagem gentil (sem cobrança)"
      />

      <div class="line small">
        <label class="line">
          Repetir só depois de
          <input v-model.number="cooldownMinutes" type="number" min="5" max="1440" class="field short" />
          min
        </label>
        <button type="submit" class="btn" :disabled="busy || !name.trim() || !message.trim()">
          Criar regra Se-Então
        </button>
      </div>
    </form>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { toApiError } from '~/composables/api/http';
import {
  DOPAMINE_CATEGORY_LABELS,
  useMonitoring,
  type DopamineCategoryId,
  type IfThenActionType,
  type IfThenTriggerType,
} from '~/composables/useMonitoring';
import { useAttempt } from '~/features/monitoring/composables/useAttempt';

const {
  ifThenRules,
  loadIfThenRules,
  createIfThenRule,
  draftIfThenRule,
  toggleIfThenRule,
  removeIfThenRule,
} = useMonitoring();

const { busy, error, attempt } = useAttempt();
/** O formulário inteiro: aberto à mão ou com o que foi lido da frase. */
const composing = ref(false);
const name = ref('');
const triggerType = ref<IfThenTriggerType>('task-postponed');
const triggerHhmm = ref('14:00');
const actionType = ref<IfThenActionType>('suggest-5min-sprint');
const message = ref('');
const cooldownMinutes = ref(60);
const category = ref<DopamineCategoryId | ''>('');
const quotaPercent = ref(80);
/** números que o rascunho traz e o formulário não mostra */
const minPostpones = ref(2);
const sprintMinutes = ref(5);
const ruleText = ref('');
const draftNote = ref('');
const drafting = ref(false);

const isDopamine = computed(
  () => triggerType.value === 'dopamine-source' || triggerType.value === 'dopamine-quota',
);
watch(isDopamine, (dopamine) => {
  if (!dopamine && (actionType.value === 'show-intention' || actionType.value === 'soft-block')) {
    actionType.value = 'gentle-nudge';
  }
});

/** Preenche o formulário com a regra lida da frase. Salvar continua sendo o botão de criar. */
async function onDraft() {
  drafting.value = true;
  draftNote.value = '';
  try {
    const draft = await draftIfThenRule(ruleText.value.trim());
    name.value = draft.name;
    triggerType.value = draft.trigger.type;
    triggerHhmm.value = draft.trigger.hhmm ?? '14:00';
    category.value = draft.trigger.category ?? '';
    quotaPercent.value = draft.trigger.quotaPercent ?? 80;
    minPostpones.value = draft.trigger.minPostpones ?? 2;
    actionType.value = draft.action.type;
    message.value = draft.action.message;
    sprintMinutes.value = draft.action.sprintMinutes ?? 5;
    draftNote.value = ['Confira abaixo e crie a regra.', ...draft.warnings].join(' ');
    composing.value = true;
  } catch (err: unknown) {
    draftNote.value = toApiError(err).serverMessage || 'Não consegui montar a regra agora.';
  } finally {
    drafting.value = false;
  }
}

const templates: Array<{
  short: string;
  name: string;
  triggerType: IfThenTriggerType;
  actionType: IfThenActionType;
  message: string;
}> = [
  {
    short: 'Adiou → 5 min',
    name: 'Desbloqueio após adiamentos',
    triggerType: 'task-postponed',
    actionType: 'suggest-5min-sprint',
    message: 'Essa missão já foi adiada algumas vezes. Topa só 5 minutos para destravar?',
  },
  {
    short: '2 distrações → retomar',
    name: 'Retomada gentil após dispersão',
    triggerType: 'distraction-streak',
    actionType: 'resume-mission',
    message: 'Pequena dispersão detectada. Vamos voltar para um passo curto na missão?',
  },
  {
    short: 'Pouca energia → pausa',
    name: 'Acolhimento em energia baixa',
    triggerType: 'low-checkin',
    actionType: 'gentle-nudge',
    message: 'Energia baixa hoje: reduza o escopo ou faça um sprint leve de 5 minutos.',
  },
  {
    short: 'Foco cortado → tarefa curta',
    name: 'Retomada com pequena vitória',
    triggerType: 'focus-interrupted',
    actionType: 'suggest-small-wins',
    message: 'Foco interrompido: feche uma tarefa curta para recuperar o embalo.',
  },
];

onMounted(() => {
  void loadIfThenRules();
});

const applyTemplate = (tpl: (typeof templates)[number]) =>
  attempt(() =>
    createIfThenRule({
      name: tpl.name,
      trigger: { type: tpl.triggerType, minPostpones: 2, minStreak: 2, maxRating: 2 },
      action: { type: tpl.actionType, message: tpl.message, sprintMinutes: 5 },
      cooldownMinutes: 60,
    }),
  );

async function onCreate() {
  if (!name.value.trim() || !message.value.trim()) return;
  const created = await attempt(() =>
    createIfThenRule({
      name: name.value.trim(),
      trigger: {
        type: triggerType.value,
        minPostpones: minPostpones.value,
        minStreak: 2,
        maxRating: 2,
        hhmm: triggerType.value === 'time-of-day' ? triggerHhmm.value : undefined,
        category: isDopamine.value && category.value ? category.value : undefined,
        quotaPercent: triggerType.value === 'dopamine-quota' ? quotaPercent.value : undefined,
      },
      action: {
        type: actionType.value,
        message: message.value.trim(),
        sprintMinutes: sprintMinutes.value,
      },
      cooldownMinutes: cooldownMinutes.value,
    }),
  );
  if (!created) return;
  composing.value = false;
  name.value = '';
  message.value = '';
  ruleText.value = '';
  draftNote.value = '';
  minPostpones.value = 2;
  sprintMinutes.value = 5;
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.ifthen > * + * {
  margin-top: 0.8rem;
}

.rule {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0;
  break-inside: avoid;
}

.rule-text {
  flex: 1;
  min-width: 0;
  margin: 0;
}

.rule-text strong {
  display: block;
  font-size: 0.95rem;
  font-weight: 600;
}

.rule-text .note {
  display: block;
}

.is-off .rule-text {
  opacity: 0.65;
}

.ifthen-draft > * + * {
  margin-top: 0.3rem;
}

.templates {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.4rem;
  break-inside: avoid;
}

.templates .btn {
  min-width: 0;
}

.by-hand {
  display: block;
}

.rule-form {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  break-inside: avoid;
}

.rule-form > * + * {
  margin-top: 0;
}

.small {
  font-size: 0.9rem;
}

.field.short {
  width: 5rem;
}

html.is-phone .rule {
  flex-wrap: wrap;
}

html.is-phone .rule-text {
  flex-basis: 100%;
}
</style>
