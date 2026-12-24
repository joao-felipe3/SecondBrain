// Pedido para abrir as Configurações de qualquer tela (a ficha do herói tem o botão). O SettingsDialog global, montado
// no app.vue, atende o pedido e zera o sinal.
import { ref } from 'vue';

const requested = ref(false);
/** Em qual categoria abrir; vazio abre onde estava. */
const requestedSection = ref('');
/** Parte da categoria que deve ficar à vista; quem a desenha rola até si e zera. */
const requestedPart = ref('');
/** As configurações estão abertas (a ficha do herói não fecha com Esc por baixo delas). */
const active = ref(false);

/** `section`: o id da categoria no SettingsDialog (ex.: `vigilia`). */
export const openSettings = (section?: string, part = '') => {
  requestedSection.value = typeof section === 'string' ? section : '';
  requestedPart.value = typeof part === 'string' ? part : '';
  requested.value = true;
};

export const useSettingsDialog = () => ({
  requested,
  requestedSection,
  requestedPart,
  active,
  open: openSettings,
});
