<template>
  <v-dialog :model-value="!!alert" max-width="720" scrollable @update:model-value="close">
    <v-card v-if="alert" class="fix-card">
      <v-card-title class="fix-title">{{ title }}</v-card-title>
      <v-card-text class="fix-body">
        <p class="fix-problem">{{ alert.message }}</p>

        <!-- Hábito tarde / buraco longo: prévia antes de mudar o plano -->
        <template v-if="isSpread">
          <p v-if="busy && !preview" class="fix-note">Calculando a prévia…</p>
          <template v-else-if="preview">
            <h5 class="fix-subtitle">O que vai mudar</h5>
            <ul class="fix-lines">
              <li v-for="(line, i) in previewLines" :key="i">{{ line }}</li>
            </ul>
            <p v-if="preview.changed" class="fix-note">
              Só mexe em fatias ainda não detalhadas de ondas futuras: a onda atual, o que já virou
              tarefa e as datas das ondas não mudam. Se você usar "Replanejar ondas" depois, esta
              distribuição é refeita a partir da WBS.
            </p>
          </template>
        </template>

        <!-- Pacotes órfãos: o usuário escolhe (a IA pode sugerir) -->
        <template v-else-if="alert.kind === 'orphan_packages'">
          <p class="fix-note">
            Escolha o item da jornada que cada pacote executa. Deixe em branco o que ainda não souber ou
            que talvez não faça sentido manter.
          </p>
          <v-btn
            variant="flat"
            size="small"
            class="guild-btn guild-btn--wood"
            prepend-icon="mdi-creation"
            :loading="suggesting"
            :disabled="busy"
            @click="suggest"
          >
            Sugerir com IA
          </v-btn>
          <ul class="orphan-list">
            <li v-for="pkg in orphans" :key="pkg.id" class="orphan-row">
              <span class="orphan-name"
                >{{ pkg.name }} <small>{{ pkg.hours }}h</small></span
              >
              <select
                v-model="choices[pkg.id]"
                class="orphan-select"
                :aria-label="`Item da jornada do pacote ${pkg.name}`"
              >
                <option value="">— sem vínculo —</option>
                <option v-for="r in requirements" :key="r.id" :value="r.id">
                  {{ r.description }}
                </option>
              </select>
            </li>
          </ul>
        </template>

        <!-- Itens sem pacote: criar na WBS -->
        <template v-else>
          <p class="fix-note">
            A IA propõe pacotes novos na WBS para os itens sem pacote e os vincula. Depois, use
            "Replanejar ondas" na página da EAP para que eles entrem no cronograma.
          </p>
        </template>

        <p v-if="message" class="fix-message" :class="{ 'is-error': failed }">{{ message }}</p>
      </v-card-text>

      <v-card-actions class="fix-actions">
        <v-btn variant="flat" class="guild-btn guild-btn--ink" :disabled="busy" @click="close">
          Fechar
        </v-btn>
        <v-btn
          v-if="isSpread"
          variant="flat"
          class="guild-btn guild-btn--gold fix-apply"
          :loading="busy && !!preview"
          :disabled="busy || !preview?.changed"
          @click="applySpread"
        >
          Aplicar
        </v-btn>
        <v-btn
          v-else-if="alert.kind === 'orphan_packages'"
          variant="flat"
          class="guild-btn guild-btn--gold fix-apply"
          :loading="busy && !suggesting"
          :disabled="busy || chosenCount === 0"
          @click="saveLinks"
        >
          Salvar vínculos ({{ chosenCount }})
        </v-btn>
        <v-btn
          v-else
          variant="flat"
          class="guild-btn guild-btn--gold fix-apply"
          :loading="busy"
          :disabled="busy"
          @click="createPackages"
        >
          Criar pacotes com IA
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import {
  alertAction,
  spreadPreviewLines,
  type BalanceAlert,
  type SpreadSummary,
} from '~/features/projects/composables/useJourneyBalance';

const props = defineProps<{
  projectId: string;
  /** null = diálogo fechado */
  alert: BalanceAlert | null;
  requirements: Array<{ id: string; description: string }>;
  orphanPackages: Array<{ id: string; name: string; hours: number }>;
}>();

const emit = defineEmits<{
  close: [];
  /** algo foi gravado: a página recarrega os dados e mostra a mensagem */
  done: [message: string];
}>();

const busy = ref(false);
const suggesting = ref(false);
const failed = ref(false);
const message = ref('');
const preview = ref<SpreadSummary | null>(null);
const choices = reactive<Record<string, string>>({});

const isSpread = computed(() => props.alert?.kind === 'late_habit' || props.alert?.kind === 'long_gap');
const title = computed(() => (props.alert ? alertAction(props.alert.kind) : ''));
const previewLines = computed(() => (preview.value ? spreadPreviewLines(preview.value) : []));
const orphans = computed(() => {
  const ids = new Set(props.alert?.packageIds ?? []);
  return props.orphanPackages.filter((p) => ids.has(p.id));
});
const chosenCount = computed(() => orphans.value.filter((p) => choices[p.id]).length);

const base = () => `/projects/${props.projectId}`;

function fail(text: string) {
  failed.value = true;
  message.value = text;
}

async function spread(apply: boolean) {
  const { data, error } = await useApi(`${base()}/waves/spread`).post({
    packageIds: props.alert?.packageIds ?? [],
    apply,
  });
  if (error || !data) {
    fail('Não foi possível reorganizar as ondas agora.');
    return null;
  }
  return data as SpreadSummary;
}

async function applySpread() {
  busy.value = true;
  failed.value = false;
  try {
    const result = await spread(true);
    if (result?.changed) {
      emit('done', `Pronto: ${result.wavesAffected} ondas reorganizadas.`);
    } else if (result) {
      preview.value = result;
    }
  } finally {
    busy.value = false;
  }
}

async function suggest() {
  suggesting.value = true;
  busy.value = true;
  failed.value = false;
  message.value = '';
  try {
    const { data, error } = await useApi(`${base()}/requirements/orphans/suggest`).post({
      packageIds: orphans.value.map((p) => p.id),
    });
    const result = data as {
      success?: boolean;
      message?: string;
      suggestions?: Array<{ packageId: string; itemId: string | null }>;
    } | null;
    if (error || !result?.success) {
      fail(result?.message || 'A IA não conseguiu sugerir agora. Você pode escolher à mão.');
      return;
    }
    let found = 0;
    for (const s of result.suggestions ?? []) {
      if (s.itemId) {
        choices[s.packageId] = s.itemId;
        found++;
      }
    }
    message.value = `${found} sugestão(ões). Revise e salve.`;
  } finally {
    suggesting.value = false;
    busy.value = false;
  }
}

async function postAction(path: string, body: unknown, fallback: string) {
  busy.value = true;
  failed.value = false;
  try {
    const { data, error } = await useApi(`${base()}/requirements/${path}`).post(body);
    const result = data as { success?: boolean; message?: string } | null;
    if (error || !result?.success) {
      fail(result?.message || fallback);
      return;
    }
    emit('done', result.message || 'Pronto.');
  } finally {
    busy.value = false;
  }
}

const saveLinks = () =>
  postAction(
    'orphans/link',
    {
      links: orphans.value
        .filter((p) => choices[p.id])
        .map((p) => ({ packageId: p.id, itemId: choices[p.id]! })),
    },
    'Não foi possível salvar os vínculos.',
  );

const createPackages = () =>
  postAction('create-missing-packages', {}, 'Não foi possível criar os pacotes.');

function close() {
  emit('close');
}

watch(
  () => props.alert,
  async (alert) => {
    message.value = '';
    failed.value = false;
    preview.value = null;
    for (const key of Object.keys(choices)) delete choices[key];
    // começa mostrando "sem vínculo" em cada pacote (sem isso o campo aparece em branco)
    for (const pkg of orphans.value) choices[pkg.id] = '';
    if (alert && isSpread.value) {
      busy.value = true;
      try {
        preview.value = await spread(false);
      } finally {
        busy.value = false;
      }
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.fix-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.fix-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}

.fix-body {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.fix-body > .v-btn {
  align-self: flex-start;
}

.fix-problem {
  margin: 0;
  padding: 0.5rem 0.7rem;
  border-left: 5px solid var(--guild-wax-gold, #c9952b);
  border-radius: 6px;
  background: rgba(201, 149, 43, 0.14);
  font-size: 0.9rem;
}

.fix-subtitle {
  margin: 0;
  font-size: 0.92rem;
}

.fix-lines {
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.92rem;
}

.fix-note {
  margin: 0;
  font-size: 0.84rem;
  color: #6b4f3a;
}

.orphan-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  max-height: 44vh;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.orphan-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
  align-items: center;
  gap: 0.5rem;
}

.orphan-name {
  font-size: 0.86rem;
}

.orphan-name small {
  color: #8a6a4a;
}

.orphan-select {
  width: 100%;
  padding: 0.25rem 0.4rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font: inherit;
  font-size: 0.82rem;
}

.fix-message {
  margin: 0;
  font-size: 0.86rem;
  color: #2f5a3a;
}

.fix-message.is-error {
  color: var(--guild-wax-red, #a61b2b);
}

.fix-actions {
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
}
</style>
