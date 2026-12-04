<template>
  <div class="scroll-panel" role="dialog" :aria-label="title">
    <!-- Rolo de pergaminho velho (o mesmo da Lista de Tomos): rolos de madeira, folha envelhecida, selo de fechar -->
    <div class="scroll-rod is-top" aria-hidden="true"></div>

    <div class="scroll-paper">
      <button type="button" class="scroll-close" :aria-label="`Fechar ${title}`" @click="emit('close')">
        ✕
      </button>

      <header class="scroll-head">
        <h2 class="scroll-title">{{ title }}</h2>
        <div class="scroll-rule" aria-hidden="true"><span>❦</span></div>
        <p v-if="subtitle" class="scroll-subtitle">{{ subtitle }}</p>
      </header>

      <div class="scroll-body"><slot /></div>

      <div v-if="$slots.footer" class="scroll-footer"><slot name="footer" /></div>
    </div>

    <div class="scroll-rod is-bottom" aria-hidden="true"></div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<style scoped>
/* os algarismos da IM Fell são "de caixa baixa": só os números vêm de uma serifada alinhada */
@font-face {
  font-family: 'Tome Digits';
  src: local('Times New Roman'), local('Liberation Serif'), local('Tinos');
  unicode-range: U+0030-0039;
}

.scroll-panel {
  --ink: #241002;
  --ink-soft: #3f220a;
  --seal-red: #8e1408;
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  font-family: 'Tome Digits', 'IM Fell English', Georgia, serif;
  color: var(--ink);
}

.scroll-rod {
  position: relative;
  z-index: 2;
  flex: none;
  height: 24px;
  margin: 0 12px;
  border: 2px solid #3f1d05;
  border-radius: 12px;
  background:
    repeating-linear-gradient(90deg, transparent 0 37px, rgba(90, 46, 12, 0.16) 37px 39px),
    linear-gradient(180deg, #a87c42 0%, #f4e1b0 26%, #dcb876 55%, #9a6a30 82%, #5a3612 100%);
  box-shadow: 0 6px 10px rgba(0, 0, 0, 0.55);
}

.scroll-rod::before,
.scroll-rod::after {
  content: '';
  position: absolute;
  top: -5px;
  width: 18px;
  height: 30px;
  border: 2px solid #26100a;
  border-radius: 45%;
  background: radial-gradient(circle at 35% 30%, #b4743a, #6b3616 55%, #341507);
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.5);
}

.scroll-rod::before {
  left: -13px;
}

.scroll-rod::after {
  right: -13px;
}

.scroll-paper {
  position: relative;
  isolation: isolate;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.6rem;
  min-height: 0;
  margin: -10px 14px;
  /* as bordas da folha são irregulares: a margem interna mantém o conteúdo dentro delas */
  padding: 28px clamp(34px, 6%, 52px) 26px;
}

.scroll-paper::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  background: url('/svg/parchment-aged.svg') center / 100% 100% no-repeat;
  filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.6));
}

.scroll-head {
  text-align: center;
}

.scroll-title {
  margin: 0;
  padding: 0 2.2rem;
  font-family: 'Tome Digits', 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.75rem;
  font-weight: 400;
  line-height: 1.15;
  text-shadow: 0 1px 0 rgba(255, 243, 210, 0.7);
}

.scroll-rule {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--ink-soft);
}

.scroll-rule::before,
.scroll-rule::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--ink-soft));
}

.scroll-rule::after {
  transform: scaleX(-1);
}

.scroll-subtitle {
  margin: 0;
  font-size: 1.08rem;
  font-style: italic;
  color: var(--ink-soft);
}

.scroll-close {
  position: absolute;
  top: 18px;
  right: 20px;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 47% 53% 45% 55% / 52% 46% 54% 48%;
  background: radial-gradient(circle at 36% 30%, #d25540, #96241a 55%, #5c0f0a);
  box-shadow:
    inset 0 0 0 3px rgba(70, 8, 4, 0.45),
    0 3px 6px rgba(40, 12, 4, 0.55);
  font-size: 0.95rem;
  color: #f6d9a8;
  cursor: pointer;
}

.scroll-close:hover {
  filter: brightness(1.15);
}

.scroll-body {
  flex: 1;
  min-height: 0;
  padding: 4px 10px 12px 6px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(74, 36, 8, 0.5) transparent;
}

.scroll-footer {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.6rem;
}

/* celular: menos margem lateral (o pergaminho já cobre quase a largura toda) */
@media (max-width: 520px) {
  .scroll-rod {
    margin: 0 8px;
  }

  .scroll-paper {
    margin: -10px 8px;
    padding: 24px 24px 22px;
  }

  .scroll-title {
    font-size: 1.5rem;
  }

  .scroll-close {
    top: 14px;
    right: 14px;
    width: 40px;
    height: 40px;
  }
}
</style>
