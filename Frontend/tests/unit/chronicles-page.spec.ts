import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ApiError } from '~/composables/api/http';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { dayLabel, groupByDay, type TimelineItem } from '~/features/chronicles/composables/useTimeline';
import ChroniclesPage from '~/pages/chronicles/index.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const effective = vi.hoisted(() => ({ value: { gamificationEnabled: true } }));
vi.mock('~/composables/useSettings', () => ({
  useSettings: () => ({ effective, ensureSettings: () => Promise.resolve() }),
}));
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

const item = (id: string, extra: Partial<TimelineItem> = {}): TimelineItem => ({
  id,
  kind: 'task',
  title: id,
  body: null,
  project: null,
  ai: false,
  occurredAt: '2026-12-22T15:00:00.000Z',
  ...extra,
});
/** A linha do tempo responde por `answer`; o resto (as crônicas do Bardo), com `entries`. */
const serve = (answer: (query: URLSearchParams) => unknown, entries: unknown[] = []) =>
  http.get.mockReset().mockImplementation(async (path: string) => {
    const [url, query] = path.split('?');
    return url!.endsWith('/timeline') ? answer(new URLSearchParams(query)) : { entries };
  });

let wrapper: ReturnType<typeof mount>;
const mountPage = async (phone = false) => {
  resetPhoneLayout();
  vi.stubGlobal('matchMedia', () => ({
    matches: phone,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  wrapper = mount(ChroniclesPage, {
    attachTo: document.body,
    // a folha do Mestre tem os próprios testes (mentor-sheet.spec.ts)
    global: { stubs: { ChroniclesFlames: true, ChroniclesLife: true, MentorSheet: true } },
  });
  await flushPromises();
  return wrapper;
};
beforeEach(() => {
  effective.value = { gamificationEnabled: true };
});
afterEach(() => {
  wrapper.unmount();
  vi.unstubAllGlobals();
});
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text);
const click = async (text: string) => {
  await button(text)!.trigger('click');
  await flushPromises();
};
/** A sala, com a folha do Bardo aberta. */
const visitBard = async () => {
  const w = await mountPage();
  await click('Ouvir o Bardo');
  return w;
};
const bardSeal = (w: Awaited<ReturnType<typeof mountPage>>) => w.findAll('.wax-seal')[0]!;

describe('Salão de Crônicas: recados do Bardo', () => {
  beforeEach(() => {
    http.get.mockReset().mockResolvedValue({ entries: [] });
    http.post.mockReset();
  });

  it('o Bardo avisa quando não consegue compor', async () => {
    const w = await visitBard();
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
    const w = await visitBard();
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo já escreveu a crônica desta semana: está na linha do tempo. A próxima sai em 5 dias.',
    );

    http.post.mockResolvedValueOnce({ ...existing, metadata: { songAttempts: 1 } });
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo escreveu a crônica desta semana, mas a voz falhou. Tente de novo mais tarde.',
    );
  });

  it('o Bardo anuncia a crônica nova, cantada ou não, e diz quando improvisou sem a IA', async () => {
    const w = await visitBard();
    http.post.mockResolvedValueOnce(bardEntry());
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo escreveu a crônica da semana, mas o canto não saiu: está na linha do tempo.',
    );

    http.post.mockResolvedValueOnce(bardEntry({ _id: 'b2', generationSource: 'local' }));
    await bardSeal(w).trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'A inspiração faltou e o Bardo improvisou versos simples: estão na linha do tempo.',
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
    const w = await visitBard();
    expect(bardSeal(w).text()).toBe('Ouvir o canto');

    const old = bardEntry({
      createdAt: new Date(Date.now() - 8 * DAY).toISOString(),
      metadata: { song: { lines } },
    });
    w.unmount();
    http.get.mockResolvedValue({ entries: [old] });
    const w2 = await visitBard();
    expect(bardSeal(w2).text()).toBe('Compor crônica');
  });
});

describe('a linha do tempo', () => {
  it('cada dia tem o nome dele e conta as tarefas quando são mais de uma', () => {
    const now = new Date(2026, 11, 24, 10);
    expect(dayLabel(new Date(2026, 11, 24, 1), now)).toBe('Hoje');
    expect(dayLabel(new Date(2026, 11, 23, 23), now)).toBe('Ontem');
    expect(dayLabel(new Date(2026, 11, 22), now)).toBe('Terça, 22 de dezembro');
    expect(dayLabel(new Date(2025, 11, 20), now)).toBe('Sábado, 20 de dezembro de 2025');

    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    const days = groupByDay(
      [
        item('a', { occurredAt: at(24, 9) }),
        item('n', { kind: 'memory', occurredAt: at(24, 8) }),
        item('b', { occurredAt: at(24, 7) }),
        item('c', { occurredAt: at(23, 7) }),
      ],
      now,
    );
    expect(days.map((d) => [d.label, d.done, d.items.length])).toEqual([
      ['Hoje', '2 feitas', 3],
      ['Ontem', '', 1],
    ]);
  });

  it('mostra projeto, texto e o que a IA escreveu; o filtro pede só aquele tipo', async () => {
    serve((query) => ({
      timeline: query.get('kind')
        ? [item('m', { kind: 'memory', title: 'Memória do nível 5' })]
        : [
            item('t', { title: 'Capítulo 2', project: 'TCC' }),
            item('b', { kind: 'bard', title: 'A semana', body: 'Versos', ai: true }),
          ],
      nextBefore: null,
    }));
    const w = await mountPage();
    const rows = () => w.findAll('.day li').map((li) => li.text().replace(/\s+/g, ' '));
    expect(rows()).toEqual(['Capítulo 2 · TCC', 'A semana · escrito por IAVersos']);
    expect(w.find('.day li svg').attributes('aria-label')).toBe('Tarefa concluída');

    await click('Memórias');
    expect(http.get).toHaveBeenLastCalledWith('/chronicles/u1/timeline?kind=memory');
    expect(rows()).toEqual(['Memória do nível 5']);
  });

  it('os dias anteriores entram no fim, e o foco vai para o primeiro deles', async () => {
    serve((query) =>
      query.get('before')
        ? {
            timeline: [item('velha', { occurredAt: '2026-12-01T15:00:00.000Z' })],
            nextBefore: null,
          }
        : { timeline: [item('nova')], nextBefore: '2026-12-22T03:00:00.000Z' },
    );
    const w = await mountPage();
    await click('Ver dias anteriores');
    expect(w.findAll('.day strong').map((s) => s.text())).toEqual(['nova', 'velha']);
    expect(document.activeElement?.textContent).toContain('1 de dezembro');
    expect(button('Ver dias anteriores')).toBeUndefined();
  });

  it('uma falha oferece tentar de novo, no começo e nos dias anteriores', async () => {
    let broken = true;
    serve((query) => {
      if (broken) throw new ApiError('fetch failed', 0);
      return query.get('before')
        ? { timeline: [item('velha')], nextBefore: null }
        : { timeline: [item('nova')], nextBefore: '2026-12-22T03:00:00.000Z' };
    });
    const w = await mountPage();
    expect(w.find('[role="alert"]').text()).toContain('Não deu para abrir a linha do tempo.');
    broken = false;
    await click('Tentar de novo');
    expect(w.findAll('.day li')).toHaveLength(1);
    broken = true;
    await click('Ver dias anteriores');
    broken = false;
    await click('Não deu para buscar. Tentar de novo');
    expect(w.findAll('.day li')).toHaveLength(2);
  });

  it('trocar de filtro no meio de uma busca não mistura as listas', async () => {
    let answerAll!: (page: unknown) => void;
    serve((query) =>
      query.get('kind')
        ? { timeline: [item('lembrança', { kind: 'memory' })], nextBefore: null }
        : new Promise((resolve) => (answerAll = resolve)),
    );
    const w = await mountPage();
    await click('Memórias');
    answerAll({ timeline: [item('tarefa')], nextBefore: null });
    await flushPromises();
    expect(w.findAll('.day strong').map((s) => s.text())).toEqual(['lembrança']);
  });

  it('sem registros, cada filtro diz o que apareceria ali', async () => {
    serve(() => ({ timeline: [], nextBefore: null }));
    const w = await mountPage();
    expect(w.find('.flow').text()).toContain('O que você concluir aparece aqui');
    await click('Memórias');
    expect(w.find('.flow').text()).toContain('A cada 5 níveis');
  });
});

describe('o Bardo e o Mestre na sala', () => {
  beforeEach(() => {
    serve(() => ({ timeline: [], nextBefore: null }));
  });

  it('abrem a folha deles, uma de cada vez, e fechar devolve o foco', async () => {
    const w = await mountPage();
    expect(w.find('mentor-sheet-stub').exists()).toBe(false);
    await click('Falar com o Mestre');
    expect(w.find('mentor-sheet-stub').isVisible()).toBe(true);
    expect(document.activeElement?.textContent).toBe('Fechar');

    await click('Ouvir o Bardo');
    expect(w.find('.sheet--bard').exists()).toBe(true);
    // a conversa começada continua guardada
    expect(w.find('mentor-sheet-stub').isVisible()).toBe(false);

    await w.find('.room').trigger('keydown', { key: 'Escape' });
    expect(w.find('.sheet--bard').exists()).toBe(false);
    expect(document.activeElement?.textContent).toBe('Ouvir o Bardo');
  });

  it('com o jogo desligado, nenhum dos dois aparece, e o resto continua', async () => {
    effective.value = { gamificationEnabled: false };
    const w = await mountPage();
    expect(w.find('chronicles-life-stub').exists()).toBe(false);
    expect(w.text()).not.toMatch(/Bardo|Mestre/);
    await click('Memórias');
    expect(w.find('.flow').text()).toContain('O fim de cada projeto fica guardado aqui.');
  });
});

describe('Crônicas no celular', () => {
  beforeEach(() => {
    serve(() => ({ timeline: [item('t', { title: 'Canto' })], nextBefore: null }));
  });

  it('mostra uma folha de cada vez, e o recado do Bardo sai na aba dele', async () => {
    http.post.mockReset().mockRejectedValue(new ApiError('fetch failed', 0));
    const w = await mountPage(true);
    const tabs = w.findAll('.ph-tab');
    expect(tabs.map((t) => t.text())).toEqual(['Diário', 'Bardo', 'Mestre']);
    expect(w.find('.day').isVisible()).toBe(true);

    await tabs[1]!.trigger('click');
    expect(w.find('.day').isVisible()).toBe(false);
    await w.find('.bard .wax-seal').trigger('click');
    await flushPromises();
    expect(w.find('.bard-verse').text()).toBe(
      'O Bardo não conseguiu compor agora. Tente de novo mais tarde.',
    );
  });

  it('com o jogo desligado fica só o Diário, sem abas', async () => {
    effective.value = { gamificationEnabled: false };
    const w = await mountPage(true);
    expect(w.findAll('.ph-tab')).toHaveLength(0);
    expect(w.find('.day').isVisible()).toBe(true);
    expect(w.find('mentor-sheet-stub').exists()).toBe(false);
  });
});
