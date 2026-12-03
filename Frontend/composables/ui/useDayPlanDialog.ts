// Estado e atalho do diálogo "Plano do dia". A tecla `h` abre de qualquer sala (fora de campos de texto).
import { ref } from 'vue';
import { isTypingTarget } from '~/composables/ui/useSearchPalette';

const isOpen = ref(false);

export const openDayPlan = () => {
  isOpen.value = true;
};
export const closeDayPlan = () => {
  isOpen.value = false;
};

/** Trata o atalho; devolve se abriu o diálogo (e já cancelou a tecla). */
export function handleDayPlanShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || isOpen.value) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.key.toLowerCase() !== 'h' || isTypingTarget(event.target)) return false;
  event.preventDefault();
  openDayPlan();
  return true;
}

export const useDayPlanDialog = () => ({ isOpen, open: openDayPlan, close: closeDayPlan });
