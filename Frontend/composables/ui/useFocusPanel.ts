// O painel do pomodoro aberto ou fechado. No computador quem abre é o botão ⏳ do próprio painel; no celular, o Foco da
// barra de baixo e os botões "Começar foco" das salas, que já chegam com a missão escolhida.
import { ref } from 'vue';

const isOpen = ref(false);
const taskId = ref('');

export function openFocusPanel(task?: string | null) {
  if (task) taskId.value = task;
  isOpen.value = true;
}

export const useFocusPanel = () => ({ isOpen, taskId, open: openFocusPanel });
