// Pedido para abrir as Configurações de qualquer tela (a ficha do herói tem o botão). O SettingsDialog global, montado
// no app.vue, atende o pedido e zera o sinal.
import { ref } from 'vue';

const requested = ref(false);
/** As configurações estão abertas (a ficha do herói não fecha com Esc por baixo delas). */
const active = ref(false);

export const openSettings = () => {
  requested.value = true;
};

export const useSettingsDialog = () => ({ requested, active, open: openSettings });
