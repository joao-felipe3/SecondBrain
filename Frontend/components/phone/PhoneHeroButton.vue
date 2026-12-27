<!--
  Botão primário heráldico reutilizável no celular: placa chanfrada em ouro forjado, esmalte rubi guilhochê,
  pontas com gema facetada e pequenos brasões de topo/base (mesma assinatura do "Iniciar Foco" do Saguão).
-->
<template>
  <button
    :type="type"
    class="ph-hero-btn"
    :disabled="disabled"
    :aria-label="ariaLabel"
    @click="emit('click', $event)"
  >
    <span class="hero-btn-plate">
      <span class="hero-btn-sheen" aria-hidden="true" />
      <PhoneHallFiligree kind="focus-cap" class="hero-btn-cap is-left" />
      <PhoneHallFiligree kind="focus-cap" class="hero-btn-cap is-right" />
      <PhoneHallFiligree kind="focus-crest" class="hero-btn-crest is-top" />
      <PhoneHallFiligree kind="focus-crest" class="hero-btn-crest is-bottom" />
      <span class="hero-btn-content">
        <PhoneIcon v-if="icon" :name="icon" :size="15" tone="light" />
        <slot />
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import PhoneIcon, { type PhoneIconName } from '~/components/phone/PhoneIcon.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';

withDefaults(
  defineProps<{
    icon?: PhoneIconName;
    disabled?: boolean;
    type?: 'button' | 'submit';
    ariaLabel?: string;
  }>(),
  { icon: undefined, disabled: false, type: 'button', ariaLabel: undefined },
);
const emit = defineEmits<{ click: [event: MouseEvent] }>();
</script>

<style scoped>
.ph-hero-btn {
  position: relative;
  display: block;
  width: 100%;
  max-width: 340px;
  height: 46px;
  margin: 0 auto;
  padding: 0;
  border: 0;
  background: none;
  filter: drop-shadow(0 5px 10px rgba(0, 0, 0, 0.56)) drop-shadow(0 0 8px rgba(224, 166, 74, 0.16));
  transition: transform 0.1s ease;
}

.ph-hero-btn:active:not(:disabled) {
  transform: translateY(1.5px) scale(0.99);
}

.ph-hero-btn:disabled {
  opacity: 0.52;
  filter: saturate(0.5);
}

.ph-hero-btn:focus-visible {
  outline: 2px solid #ffd98a;
  outline-offset: 2px;
  border-radius: 6px;
}

.hero-btn-plate {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: 46px;
  padding: 0 38px;
  overflow: hidden;
  background:
    repeating-linear-gradient(45deg, rgba(255, 224, 174, 0.045) 0 1px, transparent 1px 6px),
    repeating-linear-gradient(-45deg, rgba(34, 4, 2, 0.08) 0 1px, transparent 1px 6px),
    radial-gradient(ellipse at 50% 6%, rgba(255, 214, 148, 0.34) 0%, transparent 56%),
    radial-gradient(ellipse at 50% 100%, rgba(182, 34, 20, 0.36) 0%, transparent 50%),
    linear-gradient(180deg, #bc3223 0%, #8d1a11 48%, #5b0d07 100%);
  clip-path: polygon(16px 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 16px 100%, 0 50%);
}

.hero-btn-plate::before {
  content: '';
  position: absolute;
  top: 0;
  right: 34px;
  bottom: 0;
  left: 34px;
  border-top: 2.4px solid #fae8b0;
  border-bottom: 2.4px solid #c6913b;
  box-shadow:
    inset 0 1.2px 0 #3b0905,
    inset 0 -1.2px 0 #3b0905;
  pointer-events: none;
}

.hero-btn-plate::after {
  content: '';
  position: absolute;
  top: 5.2px;
  right: 34px;
  bottom: 5.2px;
  left: 34px;
  border-top: 0.9px solid rgba(242, 214, 142, 0.72);
  border-bottom: 0.9px solid rgba(242, 214, 142, 0.62);
  pointer-events: none;
}

.hero-btn-sheen {
  position: absolute;
  inset: -10px auto -10px -45%;
  z-index: 1;
  width: 34%;
  background: linear-gradient(90deg, transparent 0%, rgba(255, 240, 200, 0.16) 50%, transparent 100%);
  transform: skewX(-24deg);
  animation: hero-btn-glint 8s ease-in-out infinite;
  pointer-events: none;
}

@keyframes hero-btn-glint {
  0%,
  74% {
    transform: translateX(0) skewX(-24deg);
    opacity: 0;
  }
  80% {
    opacity: 1;
  }
  96%,
  100% {
    transform: translateX(480%) skewX(-24deg);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-btn-sheen {
    display: none;
  }
}

.hero-btn-cap {
  position: absolute;
  top: 0;
  z-index: 3;
}

.hero-btn-cap.is-left {
  left: 0;
}

.hero-btn-cap.is-right {
  right: 0;
  transform: scaleX(-1);
}

.hero-btn-crest {
  position: absolute;
  left: 50%;
  z-index: 3;
  transform: translateX(-50%);
}

.hero-btn-crest.is-top {
  top: 2.5px;
}

.hero-btn-crest.is-bottom {
  bottom: 2.5px;
  transform: translateX(-50%) scaleY(-1);
}

.hero-btn-content {
  position: relative;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  color: #fff3d8;
  font: 600 0.89rem/1.15 var(--font-guild-body);
  letter-spacing: 0.015em;
  text-shadow:
    0 1px 2px rgba(24, 4, 2, 0.92),
    0 0 8px rgba(255, 218, 148, 0.22);
  white-space: nowrap;
}

.hero-btn-content :deep(svg) {
  color: #fde9be;
  fill: rgba(253, 233, 190, 0.22);
  filter: drop-shadow(0 1px 1.5px rgba(24, 4, 2, 0.85));
}
</style>
