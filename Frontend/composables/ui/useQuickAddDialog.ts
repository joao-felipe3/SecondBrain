// Estado e atalho do diálogo do Quick Add. A tecla `n` abre de qualquer sala (fora de campos de texto).
import { ref } from 'vue';
import { isTypingTarget } from '~/composables/ui/useSearchPalette';

const isOpen = ref(false);
/** Projeto do filtro do mural: a tarefa rápida cai nele quando a frase não cita um. */
const defaultProjectId = ref<string | null>(null);

export function openQuickAdd() {
  isOpen.value = true;
}

export function closeQuickAdd() {
  isOpen.value = false;
}

export function setQuickAddDefaultProject(id: string | null | undefined) {
  defaultProjectId.value = id || null;
}

/** Trata o atalho; devolve se abriu o diálogo (e já cancelou a tecla). */
export function handleQuickAddShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || isOpen.value) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.key.toLowerCase() !== 'n' || isTypingTarget(event.target)) return false;
  event.preventDefault();
  openQuickAdd();
  return true;
}

export function useQuickAddDialog() {
  return { isOpen, defaultProjectId, open: openQuickAdd, close: closeQuickAdd };
}
