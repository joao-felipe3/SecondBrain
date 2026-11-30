<template>
  <!-- Avisos do app, acima dos livros e diálogos -->
  <div class="notice-host" aria-live="polite">
    <div
      v-for="notice in notices"
      :key="notice.id"
      class="notice"
      :class="`is-${notice.type}`"
      :role="notice.type === 'error' ? 'alert' : 'status'"
      @click.stop
    >
      <span class="notice-icon" aria-hidden="true">{{ ICONS[notice.type] }}</span>
      <p class="notice-text">{{ notice.text }}</p>
      <button type="button" class="notice-close" aria-label="Fechar aviso" @click="dismiss(notice.id)">
        ✕
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useNotices, type NoticeType } from '~/composables/ui/useNotice';

const ICONS: Record<NoticeType, string> = { error: '⚠️', success: '✅', info: '📜' };
const { notices, dismiss } = useNotices();
</script>

<style scoped>
.notice-host {
  position: fixed;
  top: 1rem;
  right: 1rem;
  z-index: 20000;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: min(26rem, calc(100vw - 2rem));
  pointer-events: none;
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.7rem 0.8rem;
  border: 1px solid rgba(110, 70, 30, 0.45);
  border-left: 6px solid var(--guild-wax-blue, #20579a);
  border-radius: 8px;
  background: hsl(38, 45%, 93%);
  color: #3d2814;
  box-shadow: 0 8px 24px rgba(30, 15, 4, 0.45);
  pointer-events: auto;
}

.notice.is-error {
  border-left-color: var(--guild-wax-red, #a61b2b);
}

.notice.is-success {
  border-left-color: var(--guild-wax-green, #1f8a4c);
}

.notice-text {
  flex: 1;
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.4;
  white-space: pre-line;
}

.notice-close {
  flex: none;
  border: 0;
  background: none;
  color: #6b4f3a;
  font-size: 0.9rem;
  cursor: pointer;
}
</style>
