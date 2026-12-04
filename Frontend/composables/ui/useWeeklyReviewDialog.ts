// Estado e atalho do diálogo da revisão semanal. A tecla `r` abre de qualquer sala (fora de campos de texto).
import { ref } from 'vue';
import { isTypingTarget } from '~/composables/ui/useSearchPalette';

const isOpen = ref(false);

export const openWeeklyReview = () => {
  isOpen.value = true;
};
export const closeWeeklyReview = () => {
  isOpen.value = false;
};

export function handleWeeklyReviewShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || isOpen.value) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.key.toLowerCase() !== 'r' || isTypingTarget(event.target)) return false;
  event.preventDefault();
  openWeeklyReview();
  return true;
}

export const useWeeklyReviewDialog = () => ({
  isOpen,
  open: openWeeklyReview,
  close: closeWeeklyReview,
});
