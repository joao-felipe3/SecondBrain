import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'guild-vibration';
const native = vi.fn();

/** como abrir a página de novo: o módulo lê a escolha guardada ao carregar */
async function reload() {
  vi.resetModules();
  return import('~/composables/ui/useHaptics');
}

describe('useHaptics', () => {
  beforeEach(() => {
    window.localStorage.removeItem(KEY);
    native.mockReset();
    Object.defineProperty(navigator, 'vibrate', { value: native, configurable: true });
  });
  afterEach(() => {
    delete (navigator as { vibrate?: unknown }).vibrate;
    window.localStorage.removeItem(KEY);
  });

  it('vem ligada, e desligar vale depois de recarregar', async () => {
    const first = await reload();
    first.vibrate('stamp');
    expect(native).toHaveBeenCalledTimes(1);
    first.toggleVibration();

    const second = await reload();
    expect(second.vibrationOn.value).toBe(false);
    second.vibrate('stamp');
    second.vibrate('bell');
    expect(native).toHaveBeenCalledTimes(1);

    second.toggleVibration(); // ao ligar, dá uma amostra
    expect(native).toHaveBeenCalledTimes(2);
  });

  it('num aparelho que não vibra (iPhone) nada acontece', async () => {
    delete (navigator as { vibrate?: unknown }).vibrate;
    const haptics = await reload();
    expect(haptics.canVibrate()).toBe(false);
    expect(() => haptics.vibrate('stamp')).not.toThrow();
  });
});
