<template>
  <QuickCaptureAndThreadsTab
    v-if="activeTab === 'capture'"
    :person-id="activePerson.id"
    :notes="vault.notes.value"
    :threads="vault.threads.value"
    :busy="vault.busy.value"
    @quick-capture="vault.createNote"
    @organize-note="vault.updateNote"
    @delete-note="vault.deleteNote"
    @add-thread="vault.createThread"
    @update-thread="vault.updateThread"
    @delete-thread="vault.deleteThread"
  />

  <PartnerMapTab
    v-else-if="activeTab === 'map'"
    :person="activePerson"
    :notes="vault.notes.value"
    :busy="vault.busy.value"
    @save-person="vault.savePerson"
    @update-note="vault.updateNote"
    @delete-note="vault.deleteNote"
    @add-circle="vault.upsertCircleMember"
    @remove-circle="vault.removeCircleMember"
    @add-goal="vault.upsertGoal"
    @remove-goal="vault.removeGoal"
  />

  <DailyCareTab
    v-else-if="activeTab === 'care'"
    :person-id="activePerson.id"
    :items="vault.careItems.value"
    :past-helpful-ideas="vault.pastHelpfulIdeas.value"
    :busy="vault.busy.value"
    @create-care="vault.createCareItem"
    @update-care="vault.updateCareItem"
    @delete-care="vault.deleteCareItem"
  />

  <DatesAndGiftsTab
    v-else-if="activeTab === 'gifts'"
    :person-id="activePerson.id"
    :dates="vault.importantDates.value"
    :ideas="vault.giftIdeas.value"
    :history="vault.giftHistory.value"
    :off-date-treat="vault.offDateTreat.value"
    :notes="vault.notes.value"
    :busy="vault.busy.value"
    @create-date="vault.createImportantDate"
    @update-date="vault.updateImportantDate"
    @delete-date="vault.deleteImportantDate"
    @create-gift="(payload) => vault.createGift(payload, activePerson.id)"
    @update-gift="(id, payload) => vault.updateGift(id, payload, activePerson.id)"
    @delete-gift="(id) => vault.deleteGift(id, activePerson.id)"
    @preview-treat="vault.previewOffDateTreat(activePerson.id)"
  />

  <DateIdeasAndTimeTab
    v-else-if="activeTab === 'dates'"
    :person-id="activePerson.id"
    :ideas="vault.dateIdeas.value"
    :suggestions="vault.dateSuggestions.value"
    :blocks="vault.protectedBlocks.value"
    :week-warning="vault.weekSpaceWarning.value"
    :busy="vault.busy.value"
    @create-idea="vault.createDateIdea"
    @update-idea="vault.updateDateIdea"
    @delete-idea="vault.deleteDateIdea"
    @fetch-suggestions="vault.fetchDateSuggestions"
    @create-block="(payload) => vault.createProtectedBlock(payload, activePerson.id)"
    @update-block="(id, payload) => vault.updateProtectedBlock(id, payload, activePerson.id)"
    @delete-block="(id) => vault.deleteProtectedBlock(id, activePerson.id)"
  />

  <JournalAndReflectionsTab
    v-else-if="activeTab === 'journal'"
    :person-id="activePerson.id"
    :moments="vault.moments.value"
    :reflections="vault.reflections.value"
    :agreements="vault.agreements.value"
    :care-items="vault.careItems.value"
    :busy="vault.busy.value"
    @create-moment="vault.createMoment"
    @delete-moment="vault.deleteMoment"
    @picking-photo="vault.expectPicker"
    @export-album="vault.exportMomentsAlbum(activePerson.id)"
    @create-reflection="vault.createReflection"
    @delete-reflection="vault.deleteReflection"
    @toggle-gratitude-thanked="(id, thanked) => vault.updateCareItem(id, { thanked })"
    @create-agreement="vault.createAgreement"
    @review-agreement="vault.reviewAgreement"
    @delete-agreement="vault.deleteAgreement"
  />

  <FamilyAndFriendsTab
    v-else-if="activeTab === 'people'"
    :people="vault.people.value"
    :active-person-id="activePerson.id"
    :thought-of-you="vault.thoughtOfYou.value"
    :busy="vault.busy.value"
    @select-person="(id) => emit('select-person', id)"
    @touch-person="vault.recordContactTouch"
    @create-person="(payload) => vault.savePerson(payload)"
    @update-person="(id, payload) => vault.savePerson(payload, id)"
  />

  <ResearchAssistantTab
    v-else-if="activeTab === 'research'"
    :person-id="activePerson.id"
    :notes="vault.notes.value"
    :preview="vault.researchPreview.value"
    :result="vault.researchResult.value"
    :research-ai-enabled="vault.vaultStatus.value?.researchAiEnabled !== false"
    :busy="vault.busy.value"
    @preview-research="vault.previewResearch"
    @execute-research="vault.executeResearch"
    @save-as-gift="saveResearchAsGift"
    @save-as-date="saveResearchAsDate"
  />

  <VaultPrivacyTab
    v-else
    :status="vault.vaultStatus.value"
    :active-person="activePerson"
    :busy="vault.busy.value"
    @update-settings="vault.updateVaultSettings"
    @renew-recovery="vault.renewRecoveryCode"
    @pause-vault="vault.updateVaultSettings({ paused: true })"
    @enable-biometric="vault.enableBiometric"
    @disable-biometric="vault.disableBiometric"
    @export-person="vault.exportPerson"
    @delete-person="vault.deletePerson"
  />
</template>

<script setup lang="ts">
import { provide } from 'vue';
import { AFTER_SAVE } from '../composables/useAfterSave';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RelationshipPersonItem, ResearchOptionItem } from '../relationships.types';
import DailyCareTab from './DailyCareTab.vue';
import DateIdeasAndTimeTab from './DateIdeasAndTimeTab.vue';
import DatesAndGiftsTab from './DatesAndGiftsTab.vue';
import FamilyAndFriendsTab from './FamilyAndFriendsTab.vue';
import JournalAndReflectionsTab from './JournalAndReflectionsTab.vue';
import PartnerMapTab from './PartnerMapTab.vue';
import QuickCaptureAndThreadsTab from './QuickCaptureAndThreadsTab.vue';
import ResearchAssistantTab from './ResearchAssistantTab.vue';
import VaultPrivacyTab from './VaultPrivacyTab.vue';

export type RoomTabId =
  'capture' | 'map' | 'care' | 'gifts' | 'dates' | 'journal' | 'people' | 'research' | 'privacy';

const props = defineProps<{
  activeTab: RoomTabId;
  activePerson: RelationshipPersonItem;
  vault: ReturnType<typeof useRelationshipsVault>;
}>();

const emit = defineEmits<{
  'select-person': [personId: string];
}>();

provide(AFTER_SAVE, (done) => props.vault.afterSave(done));

function saveResearchAsGift(opt: ResearchOptionItem) {
  void props.vault.createGift(
    {
      personId: props.activePerson.id,
      title: opt.title,
      origin: 'ai_suggestion',
      kind: 'item',
      url: opt.url ?? '',
      notes: `${opt.summary} (${opt.linkedNoteReason})`.slice(0, 480),
    },
    props.activePerson.id,
  );
}

function saveResearchAsDate(opt: ResearchOptionItem) {
  void props.vault.createDateIdea({
    personId: props.activePerson.id,
    title: opt.title,
    notes: `${opt.summary} (${opt.linkedNoteReason})`.slice(0, 480),
  });
}
</script>
