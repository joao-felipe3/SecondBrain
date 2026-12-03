// Estado e atalho da paleta de busca. `/` e Ctrl/Cmd+K abrem de qualquer sala; `/` não abre enquanto se digita.
import { ref } from 'vue';

const isOpen = ref(false);
const query = ref('');

export function openSearch() {
  isOpen.value = true;
}

export function closeSearch() {
  isOpen.value = false;
  query.value = '';
}

/** Está digitando num campo? Aí as teclas são do texto, não de atalhos. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
}

/** Trata o atalho; devolve se abriu a busca (e já cancelou a tecla). */
export function handleSearchShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing) return false;

  const withCommand =
    (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k';
  const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;

  if (withCommand || (slash && !isTypingTarget(event.target))) {
    if (isOpen.value) return false;
    event.preventDefault();
    openSearch();
    return true;
  }
  return false;
}

export function useSearchPalette() {
  return { isOpen, query, open: openSearch, close: closeSearch };
}
