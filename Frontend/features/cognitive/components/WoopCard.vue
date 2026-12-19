<template>
  <section v-if="isEnabled" class="woop-card" aria-label="Plano WOOP">
    <header class="woop-head">
      <div>
        <strong>🧭 Plano WOOP (Desejo → Se-Então)</strong>
        <span v-if="plan?.linkedRuleId" class="woop-linked">✓ Regra Se-Então ativa</span>
      </div>
      <button
        v-if="collapsible"
        type="button"
        class="woop-toggle"
        @click="toggleExpand"
      >
        {{ expanded ? 'Recolher' : 'Abrir WOOP' }}
      </button>
    </header>

    <div v-if="expanded" class="woop-body">
      <div class="woop-actions-top">
        <button type="button" class="woop-btn woop-btn--ai" :disabled="busy" @click="generate">
          {{ busy ? 'Gerando…' : '✨ Gerar com IA' }}
        </button>
        <span v-if="statusMsg" class="woop-status">{{ statusMsg }}</span>
      </div>

      <label class="woop-field">
        <span>Desejo (Wish)</span>
        <input v-model="form.wish" type="text" maxlength="240" placeholder="O que você quer alcançar?" />
      </label>
      <label class="woop-field">
        <span>Resultado (Outcome)</span>
        <input
          v-model="form.outcome"
          type="text"
          maxlength="300"
          placeholder="Qual o melhor resultado concreto disso?"
        />
      </label>
      <label class="woop-field">
        <span>Obstáculo Interno (Obstacle)</span>
        <input
          v-model="form.obstacle"
          type="text"
          maxlength="300"
          placeholder="O que em você costuma travar isso?"
        />
      </label>
      <div class="woop-if-then">
        <label class="woop-field">
          <span>Se… (gatilho do obstáculo)</span>
          <input
            v-model="form.planIf"
            type="text"
            maxlength="200"
            placeholder="eu sentir vontade de adiar…"
          />
        </label>
        <label class="woop-field">
          <span>Então… (ação imediata)</span>
          <input
            v-model="form.planThen"
            type="text"
            maxlength="220"
            placeholder="vou abrir só o 1º passo por 5 min"
          />
        </label>
      </div>

      <div class="woop-footer">
        <button type="button" class="woop-btn" :disabled="busy || !isComplete" @click="save">
          Salvar WOOP
        </button>
        <button
          type="button"
          class="woop-btn woop-btn--rule"
          :disabled="busy || !isComplete"
          @click="saveAsRule"
        >
          ⚡ Salvar como Regra Se-Então
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { useSettings } from '~/composables/useSettings';
import { getUserId } from '~/composables/utils/userId';

interface WoopRecord {
  _id?: string;
  wish: string;
  outcome: string;
  obstacle: string;
  planIf: string;
  planThen: string;
  linkedRuleId?: string | null;
}

const props = withDefaults(
  defineProps<{
    projectId?: string | null;
    taskId?: string | null;
    targetName?: string;
    targetDescription?: string;
    collapsible?: boolean;
  }>(),
  {
    projectId: null,
    taskId: null,
    targetName: '',
    targetDescription: '',
    collapsible: false,
  },
);

const { get, post, fetch } = useApiFetch();
const { effective } = useSettings();
const isEnabled = computed(() => effective.value.enabledModules?.woop !== false);

const expanded = ref(!props.collapsible);
const loaded = ref(false);
const busy = ref(false);
const statusMsg = ref('');
const plan = ref<WoopRecord | null>(null);
const form = reactive({ wish: '', outcome: '', obstacle: '', planIf: '', planThen: '' });

const isComplete = computed(() =>
  Boolean(
    form.wish.trim() &&
      form.outcome.trim() &&
      form.obstacle.trim() &&
      form.planIf.trim() &&
      form.planThen.trim(),
  ),
);

function applyPlan(rec: WoopRecord | null) {
  plan.value = rec;
  if (!rec) return;
  form.wish = rec.wish || '';
  form.outcome = rec.outcome || '';
  form.obstacle = rec.obstacle || '';
  form.planIf = rec.planIf || '';
  form.planThen = rec.planThen || '';
}

async function loadExisting() {
  if (!props.projectId && !props.taskId) return;
  try {
    const q = new URLSearchParams();
    if (props.projectId) q.set('projectId', props.projectId);
    if (props.taskId) q.set('taskId', props.taskId);
    const res = await get<WoopRecord | null>(`/cognitive/${getUserId()}/woop?${q.toString()}`);
    applyPlan(res ?? null);
  } catch {
    // Sem rede / testes
  } finally {
    loaded.value = true;
  }
}

function toggleExpand() {
  expanded.value = !expanded.value;
  if (expanded.value && !loaded.value) void loadExisting();
}

async function generate() {
  busy.value = true;
  statusMsg.value = '';
  try {
    const res = await post<WoopRecord>(`/cognitive/${getUserId()}/woop/generate`, {
      projectId: props.projectId || undefined,
      taskId: props.taskId || undefined,
      targetName: props.targetName || undefined,
      targetDescription: props.targetDescription || undefined,
      existingWish: form.wish || undefined,
      existingObstacle: form.obstacle || undefined,
      tzOffsetMinutes: new Date().getTimezoneOffset(),
    });
    applyPlan(res ?? null);
    statusMsg.value = 'Plano preenchido.';
  } catch {
    statusMsg.value = 'Não foi possível gerar agora.';
  } finally {
    busy.value = false;
  }
}

async function save(): Promise<WoopRecord | null> {
  if (!isComplete.value) return null;
  busy.value = true;
  statusMsg.value = '';
  try {
    const res = await fetch<WoopRecord>(`/cognitive/${getUserId()}/woop`, {
      method: 'PUT',
      body: {
        projectId: props.projectId || undefined,
        taskId: props.taskId || undefined,
        wish: form.wish,
        outcome: form.outcome,
        obstacle: form.obstacle,
        planIf: form.planIf,
        planThen: form.planThen,
      },
    });
    applyPlan(res ?? null);
    statusMsg.value = 'WOOP salvo.';
    return res ?? null;
  } catch {
    statusMsg.value = 'Erro ao salvar.';
    return null;
  } finally {
    busy.value = false;
  }
}

async function saveAsRule() {
  const saved = plan.value?._id ? plan.value : await save();
  const woopId = saved?._id;
  if (!woopId) return;
  busy.value = true;
  statusMsg.value = '';
  try {
    const res = await post<{ plan: WoopRecord }>(`/cognitive/${getUserId()}/woop/${woopId}/create-rule`, {});
    if (res?.plan) applyPlan(res.plan);
    statusMsg.value = 'Regra Se-Então criada na Vigília!';
  } catch {
    statusMsg.value = 'Erro ao criar regra.';
  } finally {
    busy.value = false;
  }
}

watch(
  () => [props.projectId, props.taskId],
  () => {
    loaded.value = false;
    if (expanded.value) void loadExisting();
  },
  { immediate: true },
);
</script>

<style scoped src="./WoopCard.css"></style>
