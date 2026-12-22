<template>
  <div class="ifthen-tab">
    <div class="ifthen-templates">
      <p class="ifthen-caption">Modelos prontos em 1 clique:</p>
      <div class="ifthen-template-row">
        <button
          v-for="tpl in templates"
          :key="tpl.name"
          type="button"
          class="ifthen-tpl-btn"
          @click="applyTemplate(tpl)"
        >
          + {{ tpl.short }}
        </button>
      </div>
    </div>

    <form class="ifthen-form ifthen-draft" @submit.prevent="onDraft">
      <label class="ifthen-caption" for="ifthen-text">Ou escreva com as suas palavras:</label>
      <div class="ifthen-row">
        <input
          id="ifthen-text"
          v-model="ruleText"
          type="text"
          class="ifthen-input"
          maxlength="140"
          placeholder="Se eu abrir o Instagram, então ler 1 página"
        />
        <button type="submit" class="ifthen-submit" :disabled="drafting || ruleText.trim().length < 5">
          {{ drafting ? 'Montando…' : 'Montar regra' }}
        </button>
      </div>
      <p v-if="draftNote" class="ifthen-draft-note" role="status">{{ draftNote }}</p>
    </form>

    <form class="ifthen-form" @submit.prevent="onCreate">
      <input
        v-model="name"
        type="text"
        class="ifthen-input"
        maxlength="100"
        placeholder="Nome da regra (ex.: Destravar após 2 adiamentos)"
      />
      <div class="ifthen-row">
        <select v-model="triggerType" class="ifthen-select" aria-label="Gatilho Se">
          <option value="task-postponed">Se adiar tarefa (≥ 2x)</option>
          <option value="distraction-streak">Se 2 distrações seguidas</option>
          <option value="low-checkin">Se check-in baixo (≤ 2)</option>
          <option value="time-of-day">Se horário do dia</option>
          <option value="focus-interrupted">Se foco interrompido</option>
          <option value="dopamine-source">Se abrir uma fonte de dopamina</option>
          <option value="dopamine-quota">Se chegar perto da cota do dia</option>
        </select>

        <select v-model="actionType" class="ifthen-select" aria-label="Ação Então">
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

      <div v-if="triggerType === 'time-of-day'" class="ifthen-row">
        <label class="ifthen-cool">
          <span>Horário (HH:MM):</span>
          <input v-model="triggerHhmm" type="time" class="ifthen-num" aria-label="Horário do gatilho" />
        </label>
      </div>

      <div v-if="isDopamine" class="ifthen-row">
        <label class="ifthen-cool">
          <span>Categoria:</span>
          <select v-model="category" class="ifthen-select" aria-label="Categoria da fonte">
            <option value="">Qualquer uma</option>
            <option v-for="(label, id) in DOPAMINE_CATEGORY_LABELS" :key="id" :value="id">
              {{ label }}
            </option>
          </select>
        </label>
        <label v-if="triggerType === 'dopamine-quota'" class="ifthen-cool">
          <span>A partir de (%):</span>
          <input v-model.number="quotaPercent" type="number" min="10" max="100" class="ifthen-num" />
        </label>
      </div>
      <p v-if="isDopamine" class="ifthen-draft-note">
        Passa a valer quando o Guardião do computador for instalado.
      </p>

      <input
        v-model="message"
        type="text"
        class="ifthen-input"
        maxlength="220"
        placeholder="Mensagem gentil (sem cobrança)"
      />

      <div class="ifthen-row">
        <label class="ifthen-cool">
          <span>Cooldown (min):</span>
          <input v-model.number="cooldownMinutes" type="number" min="5" max="1440" class="ifthen-num" />
        </label>
        <button type="submit" class="ifthen-submit" :disabled="!name.trim() || !message.trim()">
          Criar regra Se-Então
        </button>
      </div>
    </form>

    <ul v-if="ifThenRules.length" class="ifthen-list">
      <li v-for="r in ifThenRules" :key="r._id" class="ifthen-item">
        <div class="ifthen-item-top">
          <strong>{{ r.name }}</strong>
          <span class="ifthen-meta">{{ r.cooldownMinutes }}m</span>
        </div>
        <p class="ifthen-item-msg">{{ r.action.message }}</p>
        <div class="ifthen-item-actions">
          <button type="button" class="ifthen-mini" @click="toggleIfThenRule(r._id, !r.enabled)">
            {{ r.enabled ? 'Ativa' : 'Pausada' }}
          </button>
          <button type="button" class="ifthen-mini" @click="removeIfThenRule(r._id)">Remover</button>
        </div>
      </li>
    </ul>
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

const {
  ifThenRules,
  loadIfThenRules,
  createIfThenRule,
  draftIfThenRule,
  toggleIfThenRule,
  removeIfThenRule,
} = useMonitoring();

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
    short: 'Adiamento → 5 min',
    name: 'Desbloqueio após adiamentos',
    triggerType: 'task-postponed',
    actionType: 'suggest-5min-sprint',
    message: 'Essa missão já foi adiada algumas vezes. Topa só 5 minutos para destravar?',
  },
  {
    short: '2 distrações → Retomar',
    name: 'Retomada gentil após dispersão',
    triggerType: 'distraction-streak',
    actionType: 'resume-mission',
    message: 'Pequena dispersão detectada. Vamos voltar para um passo curto na missão?',
  },
  {
    short: 'Check-in baixo → Pausa',
    name: 'Acolhimento em energia baixa',
    triggerType: 'low-checkin',
    actionType: 'gentle-nudge',
    message: 'Energia baixa hoje: reduza o escopo ou faça um sprint leve de 5 minutos.',
  },
  {
    short: 'Foco interrompido → Vitória rápida',
    name: 'Retomada com pequena vitória',
    triggerType: 'focus-interrupted',
    actionType: 'suggest-small-wins',
    message: 'Foco interrompido: feche uma tarefa curta para recuperar o embalo.',
  },
];

onMounted(() => {
  void loadIfThenRules();
});

async function applyTemplate(tpl: (typeof templates)[number]) {
  await createIfThenRule({
    name: tpl.name,
    trigger: { type: tpl.triggerType, minPostpones: 2, minStreak: 2, maxRating: 2 },
    action: { type: tpl.actionType, message: tpl.message, sprintMinutes: 5 },
    cooldownMinutes: 60,
  });
}

async function onCreate() {
  if (!name.value.trim() || !message.value.trim()) return;
  await createIfThenRule({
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
  });
  name.value = '';
  message.value = '';
  ruleText.value = '';
  draftNote.value = '';
  minPostpones.value = 2;
  sprintMinutes.value = 5;
}
</script>

<style scoped>
.ifthen-tab {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ifthen-caption {
  margin: 0 0 6px;
  font-size: 12px;
  font-weight: 700;
  color: #46230d;
}
.ifthen-template-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ifthen-tpl-btn,
.ifthen-mini,
.ifthen-submit {
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
  border: 1.5px solid #6a4520;
  color: #35190a;
  border-radius: 7px;
  padding: 4px 9px;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.ifthen-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  background: rgba(255, 246, 224, 0.45);
  border: 1.5px solid rgba(106, 69, 32, 0.35);
  border-radius: 10px;
}
.ifthen-draft-note {
  margin: 0;
  font-size: 11.5px;
  color: #4d2911;
}
.ifthen-row {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.ifthen-input,
.ifthen-select,
.ifthen-num {
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid rgba(106, 69, 32, 0.45);
  background: rgba(255, 252, 242, 0.85);
  color: #35190a;
  font-size: 12px;
}
.ifthen-input,
.ifthen-select {
  flex: 1;
  min-width: 140px;
}
.ifthen-num {
  width: 64px;
}
.ifthen-cool {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 600;
}
.ifthen-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ifthen-item {
  padding: 10px;
  background: rgba(255, 246, 224, 0.45);
  border: 1.5px solid rgba(106, 69, 32, 0.35);
  border-radius: 9px;
}
.ifthen-item-top {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
}
.ifthen-meta {
  font-size: 11px;
  opacity: 0.75;
}
.ifthen-item-msg {
  margin: 4px 0 8px;
  font-size: 12px;
  color: #4d2911;
}
.ifthen-item-actions {
  display: flex;
  gap: 6px;
}
</style>
