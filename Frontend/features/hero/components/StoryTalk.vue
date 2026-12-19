<template>
  <!-- A fala de alguém da história, embaixo da cena: texto de verdade, que se ajusta à tela do celular -->
  <div class="story-talk">
    <img :src="`/sprites/people/${person}/portrait.webp`" alt="" width="96" height="96" />
    <div>
      <p class="story-name">
        {{ speaker.name }} <span>{{ speaker.role }}</span>
      </p>
      <p>{{ speaker.line }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { STORY_PEOPLE, type StoryPersonId } from '~/features/hero/composables/storyPeople';

const props = defineProps<{ person: StoryPersonId }>();
const speaker = computed(() => STORY_PEOPLE[props.person]);
</script>

<style scoped>
.story-talk {
  display: flex;
  gap: 16px;
  align-items: center;
  box-sizing: border-box;
  margin: 8px auto 0;
  padding: 10px 14px;
  border: 2px solid #b08448;
  border-radius: 4px;
  background: #1e1822;
  color: #ece4d6;
  line-height: 1.5;
}
.story-talk img {
  flex: none;
  image-rendering: pixelated;
}
.story-talk p {
  margin: 0;
}
.story-name {
  color: #eebe6e;
  font-weight: 700;
}
.story-name span {
  margin-left: 6px;
  color: #b9ab97;
  font-weight: 400;
  font-size: 0.85em;
}
</style>
