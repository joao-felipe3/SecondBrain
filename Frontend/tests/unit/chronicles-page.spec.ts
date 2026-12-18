import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ApiError } from '~/composables/api/http';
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

const mountPage = async () => {
  const wrapper = mount(ChroniclesPage, {
    global: { stubs: { ChroniclesFlames: true, ChroniclesLife: true } },
  });
  await flushPromises();
  return wrapper;
};
const bardSeal = (w: Awaited<ReturnType<typeof mountPage>>) => w.findAll('.wax-seal')[0]!;
const mentorSeal = (w: Awaited<ReturnType<typeof mountPage>>) => w.findAll('.wax-seal')[1]!;

describe('Salão de Crônicas: recados nas folhas', () => {
  beforeEach(() => {
    http.get.mockReset().mockResolvedValue({ entries: [] });
    http.post.mockReset();
  });

  it('o Mestre não sela sem as duas respostas e diz o que falta', async () => {
    const w = await mountPage();
    await mentorSeal(w).trigger('click');
    expect(http.post).not.toHaveBeenCalled();
    expect(w.find('.sheet--mentor .sheet-note').text()).toBe(
      'Escreva o que aprendeu e o que ajustar antes de selar.',
    );
    expect(w.findAll('textarea[aria-invalid]')).toHaveLength(2);

    await w.findAll('textarea')[0]!.setValue('Dormir cedo');
    expect(w.find('.sheet--mentor .sheet-note').text()).toBe(
      'Escreva o que aprendeu e o que ajustar antes de selar.',
    );
    await mentorSeal(w).trigger('click');
    expect(w.find('.sheet--mentor .sheet-note').text()).toBe('Falta escrever o que ajustar.');
    expect(w.findAll('textarea[aria-invalid]')).toHaveLength(1);

    await w.findAll('textarea')[1]!.setValue('Menos reuniões');
    expect(w.find('.sheet--mentor .sheet-note').text()).toBe('uma conversa por semana');
    expect(w.findAll('textarea[aria-invalid]')).toHaveLength(0);
  });

  it('a recusa do Backend aparece como ele escreveu; servidor fora vira o texto da folha', async () => {
    const w = await mountPage();
    await w.findAll('textarea')[0]!.setValue('a');
    await w.findAll('textarea')[1]!.setValue('b');
    http.post.mockRejectedValueOnce(
      new ApiError(
        'A Cena com o Mestre já foi realizada nesta semana.',
        400,
        null,
        false,
        'A Cena com o Mestre já foi realizada nesta semana.',
      ),
    );
    await mentorSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.sheet--mentor .sheet-note').text()).toBe(
      'A Cena com o Mestre já foi realizada nesta semana.',
    );

    http.post.mockRejectedValueOnce(
      new ApiError('Internal server error', 500, null, false, 'Internal server error'),
    );
    await mentorSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.sheet--mentor .sheet-note').text()).toBe(
      'O Mestre não pôde registrar agora. Tente de novo mais tarde.',
    );
    expect(w.find('.sheet--mentor .sheet-note').classes()).toContain('is-warning');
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
