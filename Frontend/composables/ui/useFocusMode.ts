// Modo foco (item 14): uma tela escura por cima de tudo, só com a tarefa e o relógio. Enquanto está ligado, a
// navegação entre salas some e Esc sai. O estado é único para o app.
import { ref } from 'vue';

const isFocusMode = ref(false);
// quem tem a própria tela (o Modo de Estudo) só esconde o resto do app, sem abrir a do relógio
const hasOwnScreen = ref(false);

export const enterFocusMode = () => {
  isFocusMode.value = true;
  hasOwnScreen.value = false;
};
export const enterOwnFocusScreen = () => {
  isFocusMode.value = true;
  hasOwnScreen.value = true;
};
export const exitFocusMode = () => {
  isFocusMode.value = false;
  hasOwnScreen.value = false;
};

/** Esc sai do modo foco. Devolve se saiu (e já cancelou a tecla). */
export function handleFocusEscape(event: KeyboardEvent): boolean {
  if (!isFocusMode.value || event.key !== 'Escape' || event.defaultPrevented) return false;
  event.preventDefault();
  exitFocusMode();
  return true;
}

export const useFocusMode = () => ({
  isFocusMode,
  hasOwnScreen,
  enter: enterFocusMode,
  exit: exitFocusMode,
});
