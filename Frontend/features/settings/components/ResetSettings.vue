<template>
  <div class="reset">
    <h3>Recomeçar do zero</h3>
    <p>
      Apaga de vez o que você marcar, para começar limpo depois de testar. Antes, ele guarda uma cópia de
      tudo. Entrar no app, os aparelhos e os ajustes ficam.
    </p>
    <label v-for="group in GROUPS" :key="group.id">
      <input v-model="chosen" type="checkbox" :value="group.id" :disabled="busy" />
      <span
        ><strong>{{ group.name }}</strong> {{ group.what }}</span
      >
    </label>
    <div v-if="!asking">
      <button type="button" :disabled="!chosen.length" @click="asking = true">Apagar o marcado…</button>
    </div>
    <div v-else class="reset-confirm" role="alertdialog" aria-label="Confirmar">
      <p><strong>Isso não tem volta pelo app.</strong> Apagar: {{ chosenNames }}?</p>
      <button type="button" class="reset-danger" :disabled="busy" @click="run">
        {{ busy ? 'Apagando…' : 'Sim, apagar' }}
      </button>
      <button type="button" :disabled="busy" @click="asking = false">Cancelar</button>
    </div>
    <p v-if="error" class="reset-error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
// "Recomeçar do zero" (Fase 17).
import { computed, ref } from 'vue';
import { apiRequest } from '~/composables/api/http';
import { downloadExport, exportErrorMessage } from '~/composables/utils/downloadExport';
import { forgetTour } from '~/features/tour/composables/useTour';

const GROUPS = [
  { id: 'missoes', name: 'Missões e projetos', what: 'hábitos, lixeira, "Um dia" e Descarga' },
  { id: 'jogo', name: 'Jogo', what: 'nível, XP, moedas e aventura (as suas recompensas ficam)' },
  { id: 'historico', name: 'Histórico', what: 'foco, check-ins, sinais do corpo e crônicas' },
  { id: 'notas', name: 'Notas', what: '' },
  { id: 'academia', name: 'Academia', what: 'trilhas, cartões e questionários' },
  {
    id: 'cozinha',
    name: 'Cozinha',
    what: 'receitas, cardápios, despensa e compras (o perfil alimentar fica)',
  },
  { id: 'treino', name: 'Campo de Treino', what: 'macro/meso/microciclos e catálogo de exercícios' },
  {
    id: 'relacionamentos',
    name: 'Quarto & Diário',
    what: 'cofre trancado, pessoas, notas cifradas, fios abertos e o personagem querido da campanha',
  },
  { id: 'rotina', name: 'Rotina e agenda', what: 'blocos, compromissos, vencimentos e áreas' },
];

const chosen = ref<string[]>([]);
const asking = ref(false);
const busy = ref(false);
const error = ref('');

const chosenNames = computed(() =>
  GROUPS.filter((group) => chosen.value.includes(group.id))
    .map((group) => group.name)
    .join(', '),
);

async function run() {
  busy.value = true;
  error.value = '';
  try {
    // sem a cópia, nada é apagado
    await downloadExport();
    await apiRequest('/data-reset', {
      method: 'POST',
      body: { groups: chosen.value, confirm: 'APAGAR' },
    });
    // o cronômetro guardado no aparelho apontaria para uma missão que não existe mais
    localStorage.removeItem('secondbrain:pomodoro:state');
    // começar do zero traz o Foguinho de volta
    forgetTour();
    window.location.assign('/');
  } catch (cause) {
    error.value = exportErrorMessage(cause, 'Não foi possível apagar agora. Tente de novo.');
    busy.value = false;
  }
}
</script>

<style scoped>
.reset {
  display: grid;
  gap: 0.6rem;
  margin-top: 1.5rem;
}
h3 {
  margin: 0;
  font-size: 1.05rem;
}
p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.85rem;
}
label {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  font-size: 0.85rem;
}
input {
  width: 18px;
  height: 18px;
  flex: none;
}
.reset-confirm {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.reset-confirm p {
  width: 100%;
}
button {
  min-height: 32px;
  padding: 4px 10px;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}
button.reset-danger {
  background: #7d2418;
  color: #fff2cf;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.reset-error {
  color: #ffb4a8;
  font-weight: 700;
}
</style>
