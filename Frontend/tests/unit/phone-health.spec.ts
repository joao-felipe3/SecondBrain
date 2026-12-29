import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import PhoneHealthSection from '~/features/settings/components/PhoneHealthSection.vue';
import {
  heartNote,
  measuredNote,
  resetPhoneHealth,
  usePhoneHealth,
} from '~/composables/utils/phoneHealth';

const http = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useCharacter', () => ({ scheduleCharacterRefresh: refresh }));

enableAutoUnmount(afterEach);

const sleep = { minutes: 400, endedAt: '2026-12-29T09:00:00Z' };
const plugin = { status: vi.fn(), enable: vi.fn(), disable: vi.fn(), read: vi.fn() };

beforeEach(() => {
  for (const fn of [...Object.values(plugin), ...Object.values(http), refresh]) fn.mockReset();
  localStorage.clear();
  http.get.mockResolvedValue({ nights: 0 });
  http.remove.mockResolvedValue({ removed: 3 });
  resetPhoneHealth();
  plugin.status.mockResolvedValue({ available: true, on: false });
  plugin.enable.mockResolvedValue({ available: true, on: true });
  plugin.read.mockResolvedValue({ sleep, steps: 2989 });
  http.post.mockResolvedValue({ recorded: true });
  vi.stubGlobal('Capacitor', { Plugins: { Health: plugin } });
});
afterEach(() => vi.unstubAllGlobals());

describe('Sono e passos do celular', () => {
  it('ligar pede a permissão e conta o sono ao servidor, sem os passos', async () => {
    const wrapper = mount(PhoneHealthSection);
    await flushPromises();
    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(plugin.enable).toHaveBeenCalled();
    expect(http.post).toHaveBeenCalledWith('/durability/measured-sleep', sleep);
    expect(wrapper.text()).toContain('Parar de usar');
  });

  it('a mesma medida só vai uma vez, e uma falha é tentada de novo', async () => {
    const { sync } = usePhoneHealth();
    http.post.mockRejectedValueOnce(new Error('sem rede'));
    await sync();
    await sync();
    await sync();
    expect(http.post).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a medida desmarcada não é enviada nem mostrada', async () => {
    plugin.status.mockResolvedValue({ available: true, on: true });
    const wrapper = mount(PhoneHealthSection);
    await flushPromises();
    const [sleepBox] = wrapper.findAll('input[type="checkbox"]');
    await sleepBox!.setValue(false);
    await flushPromises();
    expect(http.post).not.toHaveBeenCalled();
    expect(measuredNote(usePhoneHealth().reading.value)).toBe('Pela pulseira: 2.989 passos hoje.');
  });

  it('apagar pede dois toques, e vale também fora do app', async () => {
    vi.unstubAllGlobals();
    http.get.mockResolvedValueOnce({ nights: 3 });
    const wrapper = mount(PhoneHealthSection);
    await flushPromises();
    expect(wrapper.text()).toContain('em 3 dias');
    await wrapper.find('button').trigger('click');
    expect(http.remove).not.toHaveBeenCalled();
    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(http.remove).toHaveBeenCalledWith('/durability/measured-sleep');
    expect(wrapper.find('section').exists()).toBe(false);
  });

  it('sem a permissão de batimentos pede, e com ela conta o que chegou', async () => {
    plugin.status.mockResolvedValue({ available: true, on: true, heart: false });
    plugin.enable.mockResolvedValue({ available: true, on: true, heart: true });
    plugin.read.mockResolvedValue({ sleep: null, steps: 10, heart: [[Date.now(), 72]] });
    const wrapper = mount(PhoneHealthSection);
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Permitir batimentos')!
      .trigger('click');
    await flushPromises();
    expect(plugin.enable).toHaveBeenCalled();
    expect(wrapper.text()).toContain('1 leitura,');
    expect(http.post).not.toHaveBeenCalled();
  });

  it('o intervalo típico ignora a hora sem a pulseira', () => {
    const at = new Date(2026, 11, 29, 14, 0).getTime();
    const minutes = [-300, -20, -10, 0];
    expect(heartNote(minutes.map((m) => [at + m * 60_000, 80]))).toBe(
      'Batimentos hoje: 4 leituras, a última às 14:00 (80 bpm), em geral uma a cada 10 min.',
    );
    expect(heartNote([])).toBe('Nenhum batimento chegou hoje.');
  });

  it('a nota diz o que foi medido', () => {
    expect(measuredNote({ sleep, steps: 2989 })).toBe(
      'Pela pulseira: 6 h 40 de sono e 2.989 passos hoje.',
    );
    expect(measuredNote({ sleep: null, steps: null })).toBe('');
  });
});
