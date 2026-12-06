<template>
  <!-- Ciclo do projeto (itens 13 a 15): encerrar com dignidade um projeto que não deu certo, sempre por decisão sua.
       Encerrar arquiva o projeto e tira as tarefas abertas do mural (P-05); fica o relatório de legado, e o XP é
       mantido (a não ser que você escolha o contrário). Reabrir devolve tudo. -->
  <section v-if="visible" class="cycle-panel" aria-label="Ciclo do projeto">
    <template v-if="closed">
      <p class="cycle-state">
        Ciclo {{ closed.number }} encerrado em {{ dateLabel(closed.closedAt) }}. O projeto está
        arquivado.
        <button type="button" class="cycle-link" @click="legacyOpen = !legacyOpen">
          {{ legacyOpen ? 'Esconder o legado' : 'Ver o legado' }}
        </button>
        <button type="button" class="cycle-link" :disabled="busy" @click="reopen">Reabrir</button>
      </p>
      <div v-if="legacyOpen" class="cycle-legacy">
        <ul>
          <li v-for="line in closed.legacy.summary" :key="line">{{ line }}</li>
        </ul>
        <p v-if="closed.legacy.doneSample.length">
          <strong>Feito:</strong> {{ closed.legacy.doneSample.join(' · ') }}
        </p>
        <p v-if="closed.legacy.decisions"><strong>Decisões:</strong> {{ closed.legacy.decisions }}</p>
        <p v-if="closed.legacy.causes"><strong>Causas:</strong> {{ closed.legacy.causes }}</p>
        <p v-if="closed.legacy.learnings">
          <strong>Aprendizados:</strong> {{ closed.legacy.learnings }}
        </p>
      </div>
    </template>
    <button v-else type="button" class="cycle-link" @click="formOpen = !formOpen">
      Encerrar o ciclo deste projeto
    </button>

    <form v-if="formOpen && !closed" class="cycle-form" @submit.prevent="close">
      <p class="cycle-hint">
        Encerrar é uma decisão sua: o projeto vai para "Arquivado", as tarefas abertas saem do mural e a
        guilda guarda o legado do que foi feito. Reabrir devolve o projeto e as tarefas.
      </p>
      <label>
        <span>Decisões que você tomou</span>
        <textarea v-model="form.decisions" rows="2" maxlength="1000" />
      </label>
      <label>
        <span>O que levou a encerrar (causas)</span>
        <textarea v-model="form.causes" rows="2" maxlength="1000" />
      </label>
      <label>
        <span>Aprendizados para o próximo ciclo</span>
        <textarea v-model="form.learnings" rows="2" maxlength="1000" />
      </label>
      <label class="cycle-check">
        <input v-model="form.keepProgress" type="checkbox" />
        <span>Manter o XP ganho com este projeto (recomendado)</span>
      </label>
      <div class="cycle-actions">
        <button type="button" class="cycle-link" @click="formOpen = false">Cancelar</button>
        <button type="submit" class="cycle-btn" :disabled="busy">Encerrar o ciclo</button>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { closedCycleOf, useCycles } from '~/composables/useCycles';
import { currentCharacter } from '~/composables/useCharacter';
import { useProjectStore } from '~/stores/project';

const props = defineProps<{ projectId: string }>();
/** O projeto mudou de situação (arquivado ou de volta): quem mostra o projeto recarrega. */
const emit = defineEmits<{ changed: [] }>();

/** A lista de projetos (o mural esconde as tarefas abertas dos arquivados) e o projeto aberto se atualizam. */
async function refreshProject() {
  await useProjectStore()
    .loadProjects(true)
    .catch(() => undefined);
  emit('changed');
}

const { cycles, fetchCycles, closeCycle, reopenCycle } = useCycles();

const formOpen = ref(false);
const legacyOpen = ref(false);
const busy = ref(false);
const form = reactive({ decisions: '', causes: '', learnings: '', keepProgress: true });

/** Com o jogo desligado, não há ciclo de jogo a encerrar. */
const visible = computed(
  () => Boolean(props.projectId) && currentCharacter.value?.status !== 'disabled',
);
const closed = computed(() => closedCycleOf(cycles.value));

const dateLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR');
};

async function close() {
  busy.value = true;
  try {
    const cycle = await closeCycle(props.projectId, { ...form });
    if (cycle) {
      formOpen.value = false;
      legacyOpen.value = true;
      Object.assign(form, { decisions: '', causes: '', learnings: '', keepProgress: true });
      await refreshProject();
    }
  } finally {
    busy.value = false;
  }
}

async function reopen() {
  if (!closed.value) return;
  busy.value = true;
  try {
    const reopened = await reopenCycle(closed.value._id);
    legacyOpen.value = false;
    if (reopened) await refreshProject();
  } finally {
    busy.value = false;
  }
}

watch(
  () => props.projectId,
  (id) => {
    formOpen.value = false;
    legacyOpen.value = false;
    if (id) void fetchCycles(id);
  },
  { immediate: true },
);
</script>

<style scoped>
.cycle-panel {
  margin-top: 1rem;
  padding-top: 0.6rem;
  border-top: 1px dashed rgba(92, 58, 30, 0.35);
  font-size: 0.92rem;
}

.cycle-state {
  margin: 0;
}

.cycle-link {
  margin-left: 0.4rem;
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.cycle-panel > .cycle-link {
  margin-left: 0;
}

.cycle-link:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.cycle-legacy {
  margin-top: 0.5rem;
  padding: 0.5rem 0.7rem;
  border-left: 3px solid rgba(120, 70, 20, 0.45);
  background: rgba(120, 70, 20, 0.06);
}

.cycle-legacy ul {
  margin: 0 0 0.3rem;
  padding-left: 1.1rem;
}

.cycle-legacy p {
  margin: 0.25rem 0 0;
}

.cycle-form {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin-top: 0.6rem;
}

.cycle-form label {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.cycle-form textarea {
  padding: 0.35rem 0.5rem;
  border: 1px solid rgba(60, 30, 10, 0.45);
  border-radius: 5px;
  background: rgba(255, 250, 235, 0.85);
  color: inherit;
  font: inherit;
  resize: vertical;
}

.cycle-hint {
  margin: 0;
  font-style: italic;
}

.cycle-form .cycle-check {
  flex-direction: row;
  align-items: center;
  gap: 0.4rem;
}

.cycle-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.8rem;
}

.cycle-btn {
  min-height: 2.2rem;
  padding: 0.3rem 0.9rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(355, 50%, 32%), hsl(355, 55%, 20%));
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}

.cycle-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
</style>
