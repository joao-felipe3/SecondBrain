import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  closeQuickAdd,
  handleQuickAddShortcut,
  openQuickAdd,
  setQuickAddDefaultProject,
  useQuickAddDialog,
} from '~/composables/ui/useQuickAddDialog';

const key = (init: KeyboardEventInit, target?: Element) => {
  const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init });
  if (target) Object.defineProperty(event, 'target', { value: target });
  return event;
};

beforeEach(() => {
  closeQuickAdd();
  setQuickAddDefaultProject(null);
});
afterEach(() => closeQuickAdd());

describe('estado do diálogo', () => {
  it('abre, fecha e guarda o projeto padrão (vazio vira null)', () => {
    const { isOpen, defaultProjectId } = useQuickAddDialog();
    openQuickAdd();
    expect(isOpen.value).toBe(true);
    closeQuickAdd();
    expect(isOpen.value).toBe(false);
    setQuickAddDefaultProject('p1');
    expect(defaultProjectId.value).toBe('p1');
    setQuickAddDefaultProject('');
    expect(defaultProjectId.value).toBeNull();
    setQuickAddDefaultProject(undefined);
    expect(defaultProjectId.value).toBeNull();
  });
});

describe('atalho N', () => {
  it('"n" e "N" abrem e cancelam a tecla', () => {
    const event = key({ key: 'n' });
    expect(handleQuickAddShortcut(event)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(useQuickAddDialog().isOpen.value).toBe(true);
    closeQuickAdd();
    expect(handleQuickAddShortcut(key({ key: 'N' }))).toBe(true);
  });

  it('digitando num campo, "n" é só texto', () => {
    const input = document.createElement('input');
    const event = key({ key: 'n' }, input);
    expect(handleQuickAddShortcut(event)).toBe(false);
    expect(event.defaultPrevented).toBe(false);
    expect(useQuickAddDialog().isOpen.value).toBe(false);
  });

  it('com Ctrl, Cmd ou Alt, ou outra tecla, não abre', () => {
    expect(handleQuickAddShortcut(key({ key: 'n', ctrlKey: true }))).toBe(false);
    expect(handleQuickAddShortcut(key({ key: 'n', metaKey: true }))).toBe(false);
    expect(handleQuickAddShortcut(key({ key: 'n', altKey: true }))).toBe(false);
    expect(handleQuickAddShortcut(key({ key: 'm' }))).toBe(false);
  });

  it('tecla já tratada por outro, ou diálogo já aberto, não conta', () => {
    const handled = key({ key: 'n' });
    handled.preventDefault();
    expect(handleQuickAddShortcut(handled)).toBe(false);
    openQuickAdd();
    expect(handleQuickAddShortcut(key({ key: 'n' }))).toBe(false);
  });
});
