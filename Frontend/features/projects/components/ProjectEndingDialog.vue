<template>
  <v-dialog v-model="open" max-width="480">
    <v-card class="pa-4">
      <v-card-title class="text-h6">🏆 Escolha Narrativa do Desfecho</v-card-title>
      <v-card-text>
        <p class="mb-3">
          Como a guilda deve registrar a conclusão de <strong>{{ projectName }}</strong> no Salão de
          Crônicas?
        </p>
        <v-radio-group v-model="choice">
          <v-radio label="Triunfo — Estandarte da Conquista" value="triumph" />
          <v-radio label="Sabedoria — Tomo da Clareza" value="wisdom" />
          <v-radio label="Legado — Selo da Guilda Eterna" value="legacy" />
        </v-radio-group>
        <v-textarea
          v-model="customNote"
          label="Nota opcional do epílogo"
          rows="2"
          variant="outlined"
          density="compact"
        />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="open = false">Cancelar</v-btn>
        <v-btn color="primary" :loading="saving" @click="submit">Forjar Epílogo e Relíquia</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';

const open = defineModel<boolean>({ default: false });
const props = defineProps<{
  projectId: string;
  projectName: string;
}>();
const emit = defineEmits<{ (e: 'saved'): void }>();

const { post } = useApiFetch();
const choice = ref<'triumph' | 'wisdom' | 'legacy'>('triumph');
const customNote = ref('');
const saving = ref(false);

async function submit() {
  saving.value = true;
  try {
    const userId = encodeURIComponent(getUserId());
    await post(`/chronicles/${userId}/project-ending`, {
      projectId: props.projectId,
      projectName: props.projectName,
      endingChoice: choice.value,
      customNote: customNote.value,
    });
    open.value = false;
    emit('saved');
  } finally {
    saving.value = false;
  }
}
</script>
