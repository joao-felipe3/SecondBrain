import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import PhoneGuardianSection from '~/features/settings/components/PhoneGuardianSection.vue';

const http = vi.hoisted(() => ({ post: vi.fn(), fetch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/utils/userId', () => ({ getUserId: () => 'u1' }));

enableAutoUnmount(afterEach);

const plugin = {
  status: vi.fn(),
  ask: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  hero: vi.fn(),
};
const off = { usage: true, overlay: true, on: false, needsLogin: false };
const button = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll('button').find((b) => b.text().includes(text))!;

beforeEach(() => {
  for (const fn of [...Object.values(plugin), ...Object.values(http)]) fn.mockReset();
  plugin.status.mockResolvedValue(off);
  http.fetch.mockResolvedValue(undefined);
  vi.stubGlobal('Capacitor', { Plugins: { Guardian: plugin } });
});
afterEach(() => vi.unstubAllGlobals());

describe('Guardião neste celular', () => {
  it('fora do app Android não aparece', async () => {
    vi.stubGlobal('Capacitor', undefined);
    const wrapper = mount(PhoneGuardianSection);
    await flushPromises();
    expect(wrapper.text()).toBe('');
  });

  it('sem as permissões, pede cada uma e não deixa ligar', async () => {
    plugin.status.mockResolvedValue({ ...off, usage: false, overlay: false });
    const wrapper = mount(PhoneGuardianSection);
    await flushPromises();
    await button(wrapper, 'qual app').trigger('click');
    expect(plugin.ask).toHaveBeenCalledWith({ permission: 'usage' });
    expect(button(wrapper, 'Ligar o Guardião').attributes('disabled')).toBeDefined();
  });

  it('os sites são à parte: pede a Acessibilidade sem exigir', async () => {
    plugin.status.mockResolvedValue({ ...off, sites: false });
    const wrapper = mount(PhoneGuardianSection);
    await flushPromises();
    await button(wrapper, 'Cobrir sites').trigger('click');
    expect(plugin.ask).toHaveBeenCalledWith({ permission: 'sites' });
    expect(button(wrapper, 'Ligar o Guardião').attributes('disabled')).toBeUndefined();
  });

  it('com um contrato valendo, avisa que desligar é quebra', async () => {
    plugin.status.mockResolvedValue({ ...off, on: true, contract: true });
    const wrapper = mount(PhoneGuardianSection);
    await flushPromises();
    expect(wrapper.text()).toContain('fica registrado como quebra');
  });

  it('ligar cria a credencial do aparelho e a entrega ao app', async () => {
    http.post.mockResolvedValue({ id: 'd1', token: 'segredo' });
    const wrapper = mount(PhoneGuardianSection);
    await flushPromises();
    await button(wrapper, 'Ligar o Guardião').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/auth/devices', { name: 'Celular' });
    expect(plugin.start).toHaveBeenCalledWith({ userId: 'u1', token: 'segredo', deviceId: 'd1' });
  });

  it('desligar cancela a credencial', async () => {
    plugin.status.mockResolvedValue({ ...off, on: true, deviceId: 'd1' });
    const wrapper = mount(PhoneGuardianSection);
    await flushPromises();
    await button(wrapper, 'Desligar').trigger('click');
    await flushPromises();
    expect(plugin.stop).toHaveBeenCalled();
    expect(http.fetch).toHaveBeenCalledWith('/auth/devices/d1', { method: 'DELETE' });
  });
});

describe('Herói flutuante', () => {
  it('num APK antigo não aparece; no novo, liga e desliga', async () => {
    plugin.status.mockResolvedValue({ ...off, on: true });
    const old = mount(PhoneGuardianSection);
    await flushPromises();
    expect(old.find('input[type="checkbox"]').exists()).toBe(false);

    plugin.status.mockResolvedValue({ ...off, on: true, hero: false });
    const wrapper = mount(PhoneGuardianSection);
    await flushPromises();
    await wrapper.find('input[type="checkbox"]').setValue(true);
    expect(plugin.hero).toHaveBeenCalledWith({ on: true });
  });
});
