<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ClientOnly>
      <NoticeHost />
      <ConfirmHost />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import NoticeHost from '~/components/shared/NoticeHost.vue';
import ConfirmHost from '~/components/shared/ConfirmHost.vue';
import { useAppBootstrap } from '~/composables/ui/useAppBootstrap';

onMounted(() => {
  void useAppBootstrap().runBootstrap();
});
</script>

<style>
body {
  background-image: url('/assets/img/background.jpg');
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

html,
body,
#app {
  height: 100%;
  margin: 0;
}

.guild-fade-enter-active,
.guild-fade-leave-active {
  transition: opacity 0.14s ease;
}

.guild-fade-enter-from,
.guild-fade-leave-to {
  opacity: 0;
}
</style>
