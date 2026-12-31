<template>
  <article class="profile-card">
    <div class="cycle-impact-head">
      <h3>📸 Diário de momentos ({{ moments.length }})</h3>
      <button
        v-if="moments.length > 0"
        type="button"
        class="kitchen-btn is-secondary is-xs"
        :disabled="busy"
        data-action="export-album"
        @click="emit('export-album')"
      >
        📖 Exportar em álbum (HTML)
      </button>
    </div>
    <p class="kitchen-muted">
      Texto, foto cifrada (AES-256-GCM) e data em linha do tempo. Tudo permanece trancado no Quarto.
    </p>

    <form class="review-form" @submit.prevent="submitMoment">
      <div class="editor-grid">
        <label>
          <span>Título (opcional)</span>
          <input
            v-model="form.title"
            type="text"
            class="kitchen-input"
            data-input="moment-title"
            placeholder="Ex.: Pôr do sol na serra"
          />
        </label>
        <label>
          <span>Data</span>
          <input v-model="form.date" type="date" class="kitchen-input" required />
        </label>
        <label>
          <span>Foto (PNG/JPEG/WebP — opcional)</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="kitchen-input"
            data-input="moment-photo"
            @change="onPhotoSelected"
          />
        </label>
        <label v-if="form.photoDataUrl">
          <span>Legenda da foto</span>
          <input v-model="form.photoCaption" type="text" class="kitchen-input" />
        </label>
      </div>

      <label>
        <span>O que aconteceu de bom neste momento? *</span>
        <textarea
          v-model="form.text"
          rows="3"
          class="kitchen-input"
          required
          data-input="moment-text"
          placeholder="Escreva com suas palavras para lembrar depois..."
        />
      </label>

      <p v-if="photoError" class="kitchen-banner is-error" role="alert">{{ photoError }}</p>

      <button
        type="submit"
        class="kitchen-btn is-primary is-sm"
        :disabled="busy || !form.text.trim()"
        data-action="add-moment"
      >
        + Guardar momento na linha do tempo
      </button>
    </form>

    <ul v-if="moments.length > 0" class="peri-workout-list" data-moments-timeline="true">
      <li v-for="m in moments" :key="m.id" class="peri-workout-item">
        <div>
          <strong>{{ m.title || 'Momento' }}</strong>
          <span class="kitchen-muted"> · {{ formatShortDate(m.date) }}</span>
          <p class="slot-active-meal">{{ m.text }}</p>
          <img
            v-if="m.photoDataUrl"
            :src="m.photoDataUrl"
            :alt="m.photoCaption || m.title || 'Foto do momento'"
            style="max-width: 240px; border-radius: 8px; margin-top: 0.4rem"
          />
        </div>
        <button
          type="button"
          class="kitchen-btn is-ghost is-xs"
          :disabled="busy"
          @click="emit('delete-moment', m.id)"
        >
          Remover
        </button>
      </li>
    </ul>
  </article>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import type { MomentView } from '../journal.types';

const props = defineProps<{
  personId: string;
  moments: MomentView[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-moment': [payload: Record<string, unknown>];
  'delete-moment': [id: string];
  'export-album': [];
}>();

const photoError = ref<string | null>(null);
const form = reactive({
  title: '',
  date: new Date().toISOString().slice(0, 10),
  text: '',
  photoDataUrl: null as string | null,
  photoCaption: '',
});

function onPhotoSelected(event: Event) {
  photoError.value = null;
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) {
    form.photoDataUrl = null;
    return;
  }
  if (file.size > 680_000) {
    photoError.value = 'A imagem deve ter no máximo ~680 KB para cifrar com agilidade.';
    form.photoDataUrl = null;
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    form.photoDataUrl = typeof reader.result === 'string' ? reader.result : null;
  };
  reader.readAsDataURL(file);
}

function submitMoment() {
  if (!form.text.trim()) return;
  emit('create-moment', {
    personId: props.personId,
    title: form.title.trim(),
    date: form.date,
    text: form.text.trim(),
    photoDataUrl: form.photoDataUrl,
    photoCaption: form.photoCaption.trim(),
  });
  form.title = '';
  form.text = '';
  form.photoDataUrl = null;
  form.photoCaption = '';
}
</script>
