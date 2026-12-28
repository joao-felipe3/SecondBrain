<!-- Placa vermelha de "Iniciar Foco": a mesma no Saguão e no contrato em destaque do Mural -->
<template>
  <button type="button" class="hall-focus-banner">
    <span class="focus-plate">
      <span class="focus-sheen" aria-hidden="true" />
      <PhoneHallFiligree kind="focus-cap" class="focus-cap is-left" />
      <PhoneHallFiligree kind="focus-cap" class="focus-cap is-right" />
      <PhoneHallFiligree kind="focus-crest" class="focus-crest is-top" />
      <PhoneHallFiligree kind="focus-crest" class="focus-crest is-bottom" />
      <span class="focus-content">
        <PhoneIcon name="focus" :size="15" tone="light" />
        <span><slot /></span>
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
</script>

<style scoped>
/* botão placa heráldica chanfrada com ouro forjado, esmalte rubi guilhochê e filigranas */
.hall-focus-banner {
  position: relative;
  display: block;
  width: calc(100% - 6px);
  max-width: 318px;
  height: 46px;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  transition: transform 0.1s ease;
}

.hall-focus-banner:active {
  transform: translateY(1.5px) scale(0.99);
}

.focus-plate {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: 46px;
  padding: 0 38px;
  overflow: hidden;
  /* esmalte rubi guilhochê (micro-trama cruzada + veludo luminoso) */
  background:
    repeating-linear-gradient(45deg, rgba(255, 224, 174, 0.045) 0 1px, transparent 1px 6px),
    repeating-linear-gradient(-45deg, rgba(34, 4, 2, 0.08) 0 1px, transparent 1px 6px),
    radial-gradient(ellipse at 50% 6%, rgba(255, 214, 148, 0.34) 0%, transparent 56%),
    radial-gradient(ellipse at 50% 100%, rgba(182, 34, 20, 0.36) 0%, transparent 50%),
    linear-gradient(180deg, #bc3223 0%, #8d1a11 48%, #5b0d07 100%);
  clip-path: polygon(16px 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 16px 100%, 0 50%);
}

/* trilho horizontal em ouro forjado + sulco escuro (emenda contínua com os caps SVG de 36px) */
.focus-plate::before {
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

/* filete fino interno de filigrana ligando as duas pontas */
.focus-plate::after {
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

/* reflexo metálico sutil cruzando o esmalte periodicamente */
.focus-sheen {
  position: absolute;
  inset: -10px auto -10px -45%;
  z-index: 1;
  width: 34%;
  background: linear-gradient(90deg, transparent 0%, rgba(255, 240, 200, 0.16) 50%, transparent 100%);
  transform: skewX(-24deg);
  animation: focus-glint 7.5s ease-in-out infinite;
  pointer-events: none;
}

@keyframes focus-glint {
  0%,
  72% {
    transform: translateX(0) skewX(-24deg);
    opacity: 0;
  }
  78% {
    opacity: 1;
  }
  96%,
  100% {
    transform: translateX(480%) skewX(-24deg);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hall-scene {
    transition: none;
  }

  .focus-sheen {
    display: none;
  }
}

.focus-cap {
  position: absolute;
  top: 0;
  z-index: 3;
}

.focus-cap.is-left {
  left: 0;
}

.focus-cap.is-right {
  right: 0;
  transform: scaleX(-1);
}

.focus-crest {
  position: absolute;
  left: 50%;
  z-index: 3;
  transform: translateX(-50%);
}

.focus-crest.is-top {
  top: 2.5px;
}

.focus-crest.is-bottom {
  bottom: 2.5px;
  transform: translateX(-50%) scaleY(-1);
}

.focus-content {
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

.focus-content :deep(svg) {
  color: #fde9be;
  fill: rgba(253, 233, 190, 0.24);
  filter: drop-shadow(0 1px 1.5px rgba(24, 4, 2, 0.85));
}
</style>
