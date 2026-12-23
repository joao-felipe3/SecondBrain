import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ApiError } from '~/composables/api/http';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import ChroniclesPage from '~/pages/chronicles/index.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/utils/userId', () => ({ getUserId: () => 'u1' }));

const DAY = 24 * 60 * 60 * 1000;
const bardEntry = (extra = {}) => ({
  _id: 'b1',
  kind: 'bard-weekly',
  title: 'Canto',
  body: 'Versos',
  generationSource: 'ai',
  ...extra,
});

const mountPage = async (phone = false) => {
  resetPhoneLayout();
  vi.stubGlobal('matchMedia', () => ({
    matches: phone,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const wrapper = mount(ChroniclesPage, {
    // a folha do Mestre tem os próprios testes (mentor-sheet.spec.ts)
    global: { stubs: { ChroniclesFlames: true, ChroniclesLife: true, MentorSheet: true } },
  });
  await flushPromises();
  return wrapper;
};
afterEach(() => vi.unstubAllGlobals());
const bardSeal = (w: Awaited<ReturnType<typeof mountPage>>) => w.findAll('.wax-seal')[0]!;

describe('Salão de Crônicas: recados do Bardo', () => {
  beforeEach(() => {
    http.get.mockReset().mockResolvedValue({ entries: [] });
    http.post.mockReset();
  });

  it('o Bardo avisa quando não consegue compor', async () => {
    const w = await mountPage();
    http.post.mockRejectedValueOnce(new ApiError('fetch failed', 0));
    await bardSeal(w).trigger('click');
    await flushPromises();
    const verse = w.find('.bard-verse');
    expect(verse.text()).toBe('O Bardo não conseguiu compor agora. Tente de novo mais tarde.');
    expect(verse.classes()).toContain('is-warning');
    expect(w.find('.wax-seal').attributes('disabled')).toBeUndefined();
  });

  it('crônica da semana já escrita: diz quando sai a próxima, ou que a voz falhou', async () => {
    const existing = bardEntry({ createdAt: new Date(Date.now() - 2 * DAY).toISOString() });
    http.get.mockResolvedValue({ entries: [existing] });
    http.post.mockResolvedValueOnce(existing);
    const w = await mountPage();
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo já escreveu a crônica desta semana: está no Diário. A próxima sai em 5 dias.',
    );

    http.post.mockResolvedValueOnce({ ...existing, metadata: { songAttempts: 1 } });
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo escreveu a crônica desta semana, mas a voz falhou. Tente de novo mais tarde.',
    );
  });

  it('o Bardo anuncia a crônica nova, cantada ou não, e diz quando improvisou sem a IA', async () => {
    const w = await mountPage();
    http.post.mockResolvedValueOnce(bardEntry());
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo escreveu a crônica da semana, mas o canto não saiu: está no Diário.',
    );

    http.post.mockResolvedValueOnce(bardEntry({ _id: 'b2', generationSource: 'local' }));
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'A inspiração faltou e o Bardo improvisou versos simples: estão no Diário.',
    );

    const sung = bardEntry({ _id: 'b3', metadata: { song: { lines: [] } } });
    http.post.mockResolvedValueOnce(sung);
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo compôs o canto da semana: toque o lacre para ouvir.',
    );
  });

  it('com o canto da semana, o lacre do Bardo toca em vez de compor', async () => {
    const lines = [{ start: 2.4, end: 7.2, text: 'Na guilda acesa a chama não se apagou,' }];
    const recent = bardEntry({
      createdAt: new Date(Date.now() - DAY).toISOString(),
      metadata: { song: { lines } },
    });
    http.get.mockResolvedValue({ entries: [recent] });
    const w = await mountPage();
    expect(bardSeal(w).text()).toBe('Ouvir o canto');

    const old = bardEntry({
      createdAt: new Date(Date.now() - 8 * DAY).toISOString(),
      metadata: { song: { lines } },
    });
    http.get.mockResolvedValue({ entries: [old] });
    const w2 = await mountPage();
    expect(bardSeal(w2).text()).toBe('Compor crônica');
  });
});

describe('Salão de Crônicas: memórias', () => {
  it('a aba Memórias mostra só as memórias de marco', async () => {
    const memory = {
      _id: 'm1',
      kind: 'milestone',
      title: 'Memória do nível 5',
      body: 'x',
      generationSource: 'local',
    };
    http.get.mockReset().mockImplementation(async (url: string) => ({
      entries: url.includes('kind=milestone') ? [memory] : [bardEntry(), memory],
    }));
    const w = await mountPage();
    expect(w.findAll('.entry')).toHaveLength(2);
    await w.findAll('.diary-tabs button')[1]!.trigger('click');
    expect(w.findAll('.entry')).toHaveLength(1);
    expect(w.find('.entry').text()).toContain('Memória do nível 5');
  });
});

describe('Crônicas no celular', () => {
  it('mostra uma folha de cada vez, e o recado do Bardo sai na aba dele', async () => {
    http.get.mockReset().mockImplementation(async (path: string) => ({
      entries: path.includes('milestone')
        ? [{ _id: 'm', kind: 'milestone', title: 'Nível 5', body: '…', generationSource: 'local' }]
        : [bardEntry()],
    }));
    http.post.mockReset().mockRejectedValue(new ApiError('fetch failed', 0));
    const w = await mountPage(true);
    const tabs = w.findAll('.ph-tab');
    expect(tabs.map((t) => t.text())).toEqual(['Diário', 'Memórias', 'Bardo', 'Mestre']);
    expect(w.findAll('.entry-title').map((t) => t.text())).toEqual(['Canto']);

    await tabs[1]!.trigger('click');
    expect(w.findAll('.entry-title').map((t) => t.text())).toEqual(['Nível 5']);

    await tabs[2]!.trigger('click');
    expect(w.find('.entry-title').exists()).toBe(false);
    await w.find('.chronicle-bard .wax-seal').trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo não conseguiu compor agora. Tente de novo mais tarde.',
    );
  });
});
