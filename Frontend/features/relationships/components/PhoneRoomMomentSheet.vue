<!-- Um momento: o que aconteceu, o dia e, se quiser, uma foto cifrada junto. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="Novo momento"
    save="Guardar"
    :ready="Boolean(form.text.trim() && form.date) && !reading"
    :dirty="Boolean(form.text.trim() || form.photo)"
    @close="$emit('close')"
    @save="save"
  >
    <textarea
      v-model="form.text"
      class="lf-input"
      rows="3"
      maxlength="3000"
      aria-label="O que aconteceu"
      placeholder="O que aconteceu, com suas palavras"
      data-input="moment-text"
    />
    <div class="rp-two">
      <label class="lf-field">
        Título (opcional)
        <input v-model="form.title" type="text" class="lf-input" maxlength="160" />
      </label>
      <label class="lf-field">
        Dia
        <input v-model="form.date" type="date" class="lf-input" />
      </label>
    </div>
    <template v-if="form.photo">
      <img class="rp-photo preview" :src="form.photo" alt="Foto escolhida" />
      <label class="lf-field">
        Legenda (opcional)
        <input v-model="form.caption" type="text" class="lf-input" maxlength="200" />
      </label>
    </template>
    <p v-if="failed" class="lf-small is-wrong" role="alert">
      Esta foto não abriu. Tente outra, em JPEG ou PNG.
    </p>
    <label class="lf-plain pick">
      {{ reading ? 'Preparando a foto…' : form.photo ? 'Trocar a foto' : 'Juntar uma foto' }}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        @click="vault.expectPicker()"
        @change="choose"
      />
    </label>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { readPhoto } from '../photo.util';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
const emit = defineEmits<{ close: [] }>();

const form = reactive({
  text: '',
  title: '',
  date: todayKey(),
  photo: null as string | null,
  caption: '',
});
const reading = ref(false);
const failed = ref(false);
async function choose(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  failed.value = false;
  reading.value = true;
  try {
    form.photo = await readPhoto(file);
  } catch {
    failed.value = true;
  } finally {
    reading.value = false;
    // escolher a mesma foto de novo também conta
    input.value = '';
  }
}

async function save() {
  const saved = await props.vault.createMoment({
    personId: props.person.id,
    title: form.title.trim(),
    date: form.date,
    text: form.text.trim(),
    photoDataUrl: form.photo,
    photoCaption: form.photo ? form.caption.trim() : '',
  });
  if (saved) emit('close');
}
</script>

<style scoped>
.preview {
  height: 120px;
}
.pick {
  position: relative;
}
.pick input {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
}
.pick:focus-within {
  outline: 3px solid #b0451f;
}
</style>
