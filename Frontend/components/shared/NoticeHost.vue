<template>
  <!-- Avisos do app, acima dos livros e diálogos: pergaminhos que caem do alto com um selo de cera -->
  <!-- `popover`: os livros põem todo diálogo no z-index máximo, e só a camada superior do navegador fica acima deles -->
  <TransitionGroup
    ref="host"
    name="notice"
    tag="div"
    class="notice-host"
    popover="manual"
    aria-live="polite"
  >
    <div
      v-for="notice in notices"
      :key="notice.id"
      class="notice"
      :class="`is-${notice.type}`"
      :role="notice.type === 'error' ? 'alert' : 'status'"
      @click.stop
    >
      <div class="notice-paper">
        <span class="notice-seal" aria-hidden="true">{{ SEALS[notice.type] }}</span>
        <div class="notice-body">
          <p class="notice-text">{{ notice.text }}</p>
          <button v-if="notice.action" type="button" class="notice-action" @click="notice.action.run()">
            {{ notice.action.label }}
          </button>
          <button
            v-if="notice.secondAction"
            type="button"
            class="notice-action"
            @click="notice.secondAction.run()"
          >
            {{ notice.secondAction.label }}
          </button>
        </div>
        <button type="button" class="notice-close" aria-label="Fechar aviso" @click="dismiss(notice.id)">
          ✕
        </button>
      </div>
    </div>
  </TransitionGroup>
</template>

<script setup lang="ts">
import { onMounted, ref, type ComponentPublicInstance } from 'vue';
import { useNotices, type NoticeType } from '~/composables/ui/useNotice';

/** Símbolo gravado no selo de cera: alerta, cumprido e recado */
const SEALS: Record<NoticeType, string> = { error: '!', success: '✓', info: '✦' };
const { notices, dismiss } = useNotices();

const host = ref<ComponentPublicInstance | null>(null);
onMounted(() => (host.value?.$el as HTMLElement | undefined)?.showPopover?.());
</script>

<style scoped>
.notice-host {
  position: fixed;
  inset: 1rem 1rem auto auto;
  z-index: 20000;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  overflow: visible;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  width: min(26rem, calc(100vw - 2rem));
  pointer-events: none;
}

/* o contêiner externo leva a sombra: o recorte rasgado do papel cortaria a sombra do próprio papel */
.notice {
  --wax: var(--guild-wax-blue, #20579a);
  --wax-light: #6aa6dd;
  --wax-dark: #0c2f5c;
  width: 100%;
  filter: drop-shadow(0 8px 10px rgba(30, 15, 4, 0.5));
  pointer-events: auto;
  transform-origin: 85% 0;
}

.notice.is-error {
  --wax: var(--guild-wax-red, #a61b2b);
  --wax-light: #e0685a;
  --wax-dark: #50060d;
}

.notice.is-success {
  --wax: var(--guild-wax-green, #1f8a4c);
  --wax-light: #6fd29b;
  --wax-dark: #0b4527;
}

.notice-paper {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1rem 0.9rem 1.05rem 0.8rem;
  color: #3d2814;
  background:
    radial-gradient(ellipse at 20% 0%, rgba(255, 252, 232, 0.9), transparent 60%),
    linear-gradient(180deg, hsl(40, 55%, 90%), hsl(36, 48%, 80%));
  /* borda de baixo rasgada */
  clip-path: polygon(
    0 0,
    100% 0,
    100% 92%,
    94% 100%,
    86% 93%,
    78% 100%,
    69% 94%,
    60% 100%,
    51% 93%,
    42% 100%,
    33% 94%,
    24% 100%,
    15% 93%,
    7% 100%,
    0 94%
  );
}

/* o rolo de pergaminho no topo */
.notice-paper::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 0.4rem;
  background: linear-gradient(180deg, hsl(34, 45%, 62%), hsl(38, 50%, 86%) 55%, hsl(33, 40%, 58%));
  box-shadow: 0 1px 0 rgba(90, 50, 15, 0.4);
}

.notice-seal {
  flex: none;
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  margin-top: 0.1rem;
  border-radius: 50%;
  font-size: 1rem;
  font-weight: 800;
  line-height: 1;
  color: rgba(255, 245, 225, 0.92);
  text-shadow: 0 -1px 0 rgba(0, 0, 0, 0.45);
  background: radial-gradient(circle at 35% 30%, var(--wax-light), var(--wax) 62%, var(--wax-dark));
  box-shadow:
    0 1px 2px rgba(40, 14, 4, 0.6),
    inset 0 0 0 2px rgba(0, 0, 0, 0.18);
}

.notice-body {
  flex: 1;
  min-width: 0;
}

.notice-action {
  /* alvo de 44px sem engordar o papel */
  min-height: 44px;
  margin: -0.35rem 0 -0.8rem -0.6rem;
  padding: 0 0.6rem;
  border: 0;
  background: none;
  color: #7a2412;
  font: inherit;
  font-size: 0.95rem;
  font-weight: 800;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}

.notice-action + .notice-action {
  margin-left: 0.6rem;
}

.notice-text {
  margin: 0.1rem 0 0;
  font-size: 0.9rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.notice-close {
  flex: none;
  border: 0;
  background: none;
  /* alvo de 44px sem engordar o papel */
  width: 44px;
  height: 44px;
  margin: -0.55rem -0.6rem -0.55rem -0.5rem;
  color: #6b4f3a;
  font-size: 0.9rem;
  cursor: pointer;
}

/* cai do alto, balança duas vezes e assenta; depois o selo é carimbado */
.notice-enter-active {
  animation: noticeDrop 0.75s cubic-bezier(0.25, 0.8, 0.35, 1) both;
}

.notice-enter-active .notice-seal {
  animation: sealStamp 0.35s cubic-bezier(0.3, 1.5, 0.5, 1) 0.5s both;
}

.notice-leave-active {
  position: absolute;
  transition:
    transform 0.32s ease-in,
    opacity 0.32s ease-in;
}

.notice-leave-to {
  opacity: 0;
  transform: translateX(8%) rotate(5deg) translateY(-30%);
}

.notice-move {
  transition: transform 0.3s ease;
}

@keyframes noticeDrop {
  0% {
    opacity: 0;
    transform: translateY(-150%) rotate(-9deg);
  }
  45% {
    opacity: 1;
    transform: translateY(4%) rotate(3deg);
  }
  68% {
    transform: translateY(-1.5%) rotate(-1.4deg);
  }
  85% {
    transform: translateY(0) rotate(0.6deg);
  }
  100% {
    opacity: 1;
    transform: translateY(0) rotate(0);
  }
}

@keyframes sealStamp {
  0% {
    opacity: 0;
    transform: scale(2.1);
  }
  60% {
    opacity: 1;
    transform: scale(0.85);
  }
  100% {
    transform: scale(1);
  }
}

/* no celular os avisos empilhados cobriam meia tela: só o mais novo abre inteiro, os de cima ficam numa linha */
html.is-phone .notice:not(:last-child) .notice-text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  line-clamp: 1;
}
</style>
