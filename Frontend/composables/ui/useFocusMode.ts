// Modo foco (item 14): uma tela escura por cima de tudo, só com a tarefa e o relógio. Enquanto está ligado, a
// navegação entre salas some e Esc sai. O estado é único para o app.
import { ref } from 'vue';

const isFocusMode = ref(false);

export const enterFocusMode = () => {
  isFocusMode.value = true;
};
export const exitFocusMode = () => {
  isFocusMode.value = false;
};

/** Esc sai do modo foco. Devolve se saiu (e já cancelou a tecla). */
export function handleFocusEscape(event: KeyboardEvent): boolean {
  if (!isFocusMode.value || event.key !== 'Escape' || event.defaultPrevented) return false;
  event.preventDefault();
  exitFocusMode();
  return true;
}

export const useFocusMode = () => ({ isFocusMode, enter: enterFocusMode, exit: exitFocusMode });
