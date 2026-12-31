<template>
  <section class="profile-form" aria-label="Diário de momentos, reflexões e combinados">
    <MomentsDiaryCard
      :person-id="personId"
      :moments="moments"
      :busy="busy"
      @create-moment="(p) => emit('create-moment', p)"
      @delete-moment="(id) => emit('delete-moment', id)"
      @picking-photo="emit('picking-photo')"
      @export-album="emit('export-album')"
    />

    <ReflectionsCard
      :person-id="personId"
      :reflections="reflections"
      :care-items="careItems"
      :busy="busy"
      @create-reflection="(p) => emit('create-reflection', p)"
      @delete-reflection="(id) => emit('delete-reflection', id)"
      @toggle-gratitude-thanked="(id, thanked) => emit('toggle-gratitude-thanked', id, thanked)"
    />

    <AgreementsCard
      :person-id="personId"
      :agreements="agreements"
      :busy="busy"
      @create-agreement="(p) => emit('create-agreement', p)"
      @review-agreement="(id, p) => emit('review-agreement', id, p)"
      @delete-agreement="(id) => emit('delete-agreement', id)"
    />
  </section>
</template>

<script setup lang="ts">
import type { CareItemView } from '../care-gifts.types';
import type {
  AgreementReviewOutcome,
  AgreementView,
  MomentView,
  ReflectionView,
} from '../journal.types';
import AgreementsCard from './AgreementsCard.vue';
import MomentsDiaryCard from './MomentsDiaryCard.vue';
import ReflectionsCard from './ReflectionsCard.vue';

defineProps<{
  personId: string;
  moments: MomentView[];
  reflections: ReflectionView[];
  agreements: AgreementView[];
  careItems: CareItemView[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-moment': [payload: Record<string, unknown>];
  'delete-moment': [id: string];
  'export-album': [];
  'create-reflection': [payload: Record<string, unknown>];
  'delete-reflection': [id: string];
  'toggle-gratitude-thanked': [careId: string, thanked: boolean];
  'create-agreement': [payload: Record<string, unknown>];
  'review-agreement': [
    id: string,
    payload: { outcome: AgreementReviewOutcome; nextReviewDate?: string },
  ];
  'picking-photo': [];
  'delete-agreement': [id: string];
}>();
</script>
