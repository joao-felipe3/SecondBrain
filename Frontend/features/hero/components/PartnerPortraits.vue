<!-- Os dois retratos lado a lado, abertos pela ficha: o herói e o personagem querido, na mesma parede. -->
<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="together"
      role="dialog"
      aria-modal="true"
      :aria-label="`Você e ${partner.name}`"
      @click.self="open = false"
      @keydown.esc.stop.prevent="open = false"
      @keydown.tab="keepFocus"
    >
      <div class="together-pair">
        <figure>
          <div class="together-frame">
            <HeroAvatar :level="player.level" :equipped="player.equipped" />
          </div>
          <figcaption>Você</figcaption>
        </figure>
        <figure>
          <div class="together-frame">
            <PartnerImage class="together-art" :partner="partner" part="avatar" />
          </div>
          <figcaption>{{ partner.name }}</figcaption>
        </figure>
      </div>
      <p v-if="failed" class="together-error" role="alert">Não foi possível guardar. Tente de novo.</p>
      <div class="together-actions">
        <button v-if="accessory" ref="wearBtn" type="button" :disabled="busy" @click="toggle">
          {{ partner.wearing ? 'Tirar' : 'Pôr' }} {{ accessory.name }}
        </button>
        <button ref="closeBtn" type="button" @click="open = false">Fechar</button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import PartnerImage from '~/features/hero/components/PartnerImage.vue';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import {
  usePartnerCharacter,
  type PartnerCharacter,
} from '~/features/adventure/composables/usePartnerCharacter';
import { usePlayerStore } from '~/stores/player';

const props = defineProps<{ partner: PartnerCharacter }>();
const open = defineModel<boolean>({ required: true });
const player = usePlayerStore();
const closeBtn = ref<HTMLButtonElement | null>(null);
const wearBtn = ref<HTMLButtonElement | null>(null);

const { save } = usePartnerCharacter();
const accessory = computed(() => props.partner.art.accessory);
const busy = ref(false);
const failed = ref(false);
async function toggle() {
  busy.value = true;
  failed.value = false;
  try {
    await save({ name: props.partner.name, wearing: !props.partner.wearing });
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

/** O Tab anda só entre os botões daqui, sem cair na ficha que está atrás. */
function keepFocus(event: KeyboardEvent) {
  event.preventDefault();
  const next = document.activeElement === closeBtn.value ? wearBtn.value : closeBtn.value;
  (next ?? closeBtn.value)?.focus();
}
watch(open, async (now) => {
  failed.value = false;
  if (!now) return;
  await nextTick();
  closeBtn.value?.focus();
});
</script>

<style scoped>
.together {
  position: fixed;
  inset: 0;
  /* por cima da ficha */
  z-index: 10050;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(10, 6, 4, 0.86);
}
.together-pair {
  display: flex;
  gap: clamp(0.6rem, 3vw, 2rem);
  justify-content: center;
}
figure {
  /* os dois cabem na tela sem rolar, em pé ou deitada */
  width: min(44vw, calc((100vh - 9rem) * 2 / 3), 420px);
  margin: 0;
}
.together-frame {
  overflow: hidden;
  border: 5px solid var(--guild-wood-dark, hsl(20, 45%, 15%));
  border-radius: 6px;
  box-shadow:
    0 0 0 1px hsl(38, 55%, 55%),
    0 10px 26px rgba(0, 0, 0, 0.6);
}
.together-art {
  width: 100%;
  aspect-ratio: 2 / 3;
}
figcaption {
  margin-top: 0.5rem;
  overflow: hidden;
  font-family: var(--font-guild-title, serif);
  font-size: 1.25rem;
  color: #f6e7c4;
  text-align: center;
  text-overflow: ellipsis;
}
.together-error {
  margin: 0;
  color: #ffd0c4;
}
.together-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  justify-content: center;
}
.together-actions button {
  min-height: 44px;
  padding: 0.4rem 1.4rem;
  font: inherit;
  font-weight: 600;
  color: #fff3d6;
  background: hsl(26, 55%, 26%);
  border: 1px solid hsl(38, 55%, 45%);
  border-radius: 8px;
  cursor: pointer;
}
.together-actions button:focus-visible {
  outline: 2px solid hsl(45, 100%, 65%);
  outline-offset: 2px;
}
</style>
