import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  closeSearch,
  handleSearchShortcut,
  isTypingTarget,
  openSearch,
  useSearchPalette,
} from '~/composables/ui/useSearchPalette';

const key = (init: KeyboardEventInit, target?: Element) => {
  const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init });
  if (target) Object.defineProperty(event, 'target', { value: target });
  return event;
};

beforeEach(() => closeSearch());
afterEach(() => {
  closeSearch();
  document.body.innerHTML = '';
});

describe('estado da paleta', () => {
  it('abrir liga o estado e fechar desliga e limpa a consulta', () => {
    const { isOpen, query } = useSearchPalette();
    openSearch();
    query.value = 'chinês';
    expect(isOpen.value).toBe(true);
    closeSearch();
    expect(isOpen.value).toBe(false);
    expect(query.value).toBe('');
  });
});

describe('isTypingTarget', () => {
  it('campos de texto, listas e áreas editáveis contam como digitação', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    expect([input, textarea, select, editable].map(isTypingTarget)).toEqual([true, true, true, true]);
  });

  it('botões, divs comuns e alvos ausentes não contam', () => {
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(document.createElement('div'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
  });
});

describe('handleSearchShortcut', () => {
  it('"/" abre a busca e cancela a tecla', () => {
    const event = key({ key: '/' });
    expect(handleSearchShortcut(event)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(useSearchPalette().isOpen.value).toBe(true);
  });

  it('Ctrl+K e Cmd+K abrem, mesmo digitando num campo', () => {
    const input = document.createElement('input');
    expect(handleSearchShortcut(key({ key: 'k', ctrlKey: true }, input))).toBe(true);
    closeSearch();
    expect(handleSearchShortcut(key({ key: 'K', metaKey: true }))).toBe(true);
  });

  it('"/" digitado num campo de texto é só texto', () => {
    const textarea = document.createElement('textarea');
    const event = key({ key: '/' }, textarea);
    expect(handleSearchShortcut(event)).toBe(false);
    expect(event.defaultPrevented).toBe(false);
    expect(useSearchPalette().isOpen.value).toBe(false);
  });

  it('"/" com Ctrl, Cmd ou Alt não é atalho', () => {
    expect(handleSearchShortcut(key({ key: '/', ctrlKey: true }))).toBe(false);
    expect(handleSearchShortcut(key({ key: '/', metaKey: true }))).toBe(false);
    expect(handleSearchShortcut(key({ key: '/', altKey: true }))).toBe(false);
  });

  it('Ctrl+Alt+K não é atalho', () => {
    expect(handleSearchShortcut(key({ key: 'k', ctrlKey: true, altKey: true }))).toBe(false);
  });

  it('outras teclas e teclas já tratadas por outro não abrem', () => {
    expect(handleSearchShortcut(key({ key: 'a' }))).toBe(false);
    const handled = key({ key: '/' });
    handled.preventDefault();
    expect(handleSearchShortcut(handled)).toBe(false);
    expect(useSearchPalette().isOpen.value).toBe(false);
  });

  it('com a busca já aberta, o atalho não age de novo', () => {
    openSearch();
    const event = key({ key: 'k', ctrlKey: true });
    expect(handleSearchShortcut(event)).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });
});
