<template>
  <div class="partner-cfg">
    <h3>Personagem querido</h3>
    <p>
      Alguém especial que senta com você no acampamento da Aventura. Só faz companhia: não corre risco e
      não muda a história. O nome, as falas e as imagens ficam só no seu servidor.
    </p>
    <form v-if="art" @submit.prevent="save">
      <PartnerImage class="face" :partner="{ art, wearing: partner?.wearing }" part="face" />
      <label>
        Nome
        <input v-model="name" type="text" maxlength="40" required autocomplete="off" />
      </label>
      <label class="wide">
        Falas, uma por linha (em branco, o app usa as dele)
        <textarea v-model="lines" rows="4" />
      </label>
      <details class="wide story">
        <summary>Conversas da campanha (contém surpresas)</summary>
        <p>
          Uma fala por linha; entre parênteses, vira narração. Apague tudo para voltar ao texto do app.
        </p>
        <label v-for="(chapter, n) in PARTNER_CHAPTERS" :key="chapter.title">
          {{ n + 1 }}. {{ chapter.title }}
          <textarea v-model="story[n]" rows="6" maxlength="2000" />
        </label>
      </details>
      <div class="wide actions">
        <button type="submit" :disabled="busy || !name.trim()">
          {{ busy ? 'Aguarde…' : 'Guardar personagem' }}
        </button>
        <button v-if="partner" type="button" :disabled="busy" @click="remove">
          {{ confirming ? 'Tirar mesmo, com as imagens' : 'Tirar do app' }}
        </button>
      </div>
    </form>
    <label class="file">
      {{ art ? 'Trocar o arquivo do personagem' : 'Escolher o arquivo do personagem' }}
      <input type="file" accept=".json,application/json" :disabled="busy" @change="pick" />
    </label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="done" role="status">{{ done }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { PARTNER_CHAPTERS } from '~/features/adventure/composables/partnerStory';
import PartnerImage from '~/features/hero/components/PartnerImage.vue';
import {
  readPartnerFile,
  usePartnerCharacter,
  type PartnerArt,
} from '~/features/adventure/composables/usePartnerCharacter';

const props = defineProps<{ active: boolean }>();
const partnerCharacter = usePartnerCharacter();
const { partner } = partnerCharacter;

const name = ref('');
const lines = ref('');
/** o texto que vale em cada conversa: o da pessoa ou o do app */
const story = ref<string[]>([]);
/** arte do arquivo escolhido, ainda não guardada */
const picked = ref<PartnerArt | null>(null);
const busy = ref(false);
const confirming = ref(false);
const error = ref('');
const done = ref('');
const art = computed(() => picked.value ?? partner.value?.art ?? null);

function fill() {
  name.value = partner.value?.name ?? '';
  lines.value = partner.value?.lines.join('\n') ?? '';
  story.value = PARTNER_CHAPTERS.map(({ text }, n) => partner.value?.story?.[n] || text);
  picked.value = null;
  confirming.value = false;
}

watch(
  () => props.active,
  async (active) => {
    if (!active) return;
    error.value = '';
    done.value = '';
    await partnerCharacter.load();
    fill();
  },
  { immediate: true },
);

/** só o que foi reescrito vai para o servidor: o texto do app pode melhorar depois */
const ownStory = () =>
  PARTNER_CHAPTERS.map(({ text }, n) => {
    const written = (story.value[n] ?? '').trim();
    return written === text ? '' : written;
  });
const storyChanged = () =>
  ownStory().some((written, n) => written !== (partner.value?.story?.[n] ?? ''));

async function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  error.value = '';
  done.value = '';
  try {
    const data = readPartnerFile(await file.text());
    picked.value = data.art;
    // o que já foi escrito aqui vale mais do que o que veio no arquivo
    name.value ||= data.name ?? '';
    lines.value ||= data.lines?.join('\n') ?? '';
    done.value = 'Arquivo lido. Confira o nome e guarde.';
  } catch (cause) {
    error.value = (cause as Error).message;
  }
}

async function run(action: () => Promise<void>, message: string) {
  busy.value = true;
  error.value = '';
  done.value = '';
  try {
    await action();
    fill();
    done.value = message;
  } catch (cause) {
    error.value = apiErrorMessage(cause, 'Não foi possível guardar. Tente de novo.');
  } finally {
    busy.value = false;
  }
}

const save = () =>
  run(
    () =>
      partnerCharacter.save({
        name: name.value,
        lines: lines.value.split('\n').filter((line) => line.trim()),
        ...(storyChanged() ? { story: ownStory() } : {}),
        ...(picked.value ? { art: picked.value } : {}),
      }),
    'Guardado.',
  );

function remove() {
  if (!confirming.value) {
    confirming.value = true;
    return;
  }
  void run(() => partnerCharacter.remove(), 'O personagem saiu do app.');
}
</script>

<style scoped>
.partner-cfg {
  display: grid;
  gap: 0.6rem;
  margin: 1rem 0;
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
form {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  gap: 0.6rem 0.8rem;
  align-items: center;
}
.face {
  width: 64px;
  height: 64px;
  border: 2px solid #6a4520;
  border-radius: 50%;
}
label {
  display: grid;
  gap: 0.25rem;
  font-size: 0.85rem;
  font-weight: 600;
}
.wide {
  grid-column: 1 / -1;
}
.story {
  font-size: 0.85rem;
}
.story summary {
  padding: 0.5rem 0;
  font-weight: 600;
  cursor: pointer;
}
.story label {
  margin-top: 0.6rem;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
input[type='text'],
textarea {
  width: 100%;
  min-height: 40px;
  padding: 6px 10px;
  color: #35190a;
  font: inherit;
  font-size: 1rem;
  font-weight: 400;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
}
button,
.file {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  min-height: 40px;
  padding: 4px 12px;
  color: #35190a;
  font-size: 0.85rem;
  font-weight: 700;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.file {
  position: relative;
}
/* escondido, mas ainda alcançado pelo teclado */
.file input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.file:focus-within {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: 2px;
}
.error {
  color: #ffb4a8;
  font-weight: 700;
}
</style>
